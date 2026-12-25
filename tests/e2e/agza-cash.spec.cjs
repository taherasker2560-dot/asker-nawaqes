// «أجزا» المرحلة 4 (2026-12-08): قايمة «معاملات النقدية» و«حساب المكسب والخسارة» نسخة من شاشات فارما فلاي. الدفتر (/rest/v1) مزيّف بأرقام مصنوعة:
// مفيش PostgreSQL ولا طلب بره. بيجرب: «جرد خزينة النقدية» (Ctrl+D) و«شاشة عد النقدية» (من ٥ قروش) والتأكيد، الكاشير مابيشوفش المتوقع،
// «متابعة خزينة النقدية» (Ctrl+F) بأعمدة فارما فلاي والتفاصيل وتعديل القيمة، «صرف / استلام نقدية متنوعة» بـ«العملية» و«الحركة»،
// «تصفية مشتريات» و«تصفية مبيعات أجلة» بالجنب (القيمة، الخصم، بعد الخصم، المدفوع)، المجالات (دائن / مدين)، التحويل، «نتيجة الشيكات الشهرية»،
// «حسابات الأموال» (F2 / F3، الرصيد الأفتتاحي، «الحركة» = آخر N عملية)، المكسب والخسارة بكلام فارما فلاي وShift+Ctrl+F8،
// والعرض على 412 من غير سحب بالعرض. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[]};
  const ACCOUNTS=[{id:7,name:'درج تجربة',tab:'cash',kind:'drawer',active:true,balance:300,n:10,code:'1',drawer:true,safe:false},
    {id:8,name:'خزنة تجربة',tab:'cash',kind:'safe',active:true,balance:5000,n:4,code:'2',drawer:false,safe:true},
    {id:9,name:'بنك تجربة',tab:'bank',kind:'bank',active:true,balance:10000,n:2,code:'3',drawer:false,safe:false,opening:1000}];
  const SHIFTS=[{id:42,no:42,open:true,start:'2031-01-15T06:00:00Z',end:null,expected:300,counted:null,left:null,diff:null,user:'مالك تجربة',machine:'أجزا',safe:null},
    {id:41,no:41,open:false,start:'2031-01-14T18:00:00Z',end:'2031-01-15T06:00:00Z',expected:1234.5,counted:1200,left:20,diff:-34.5,user:'كاشير تجربة',machine:'أجزا',safe:'خزنة تجربة'}];
  const PNL=b=>({from:b.from||'2031-01-01',to:b.to||'2031-01-15',from_time:b.from_time||'00:00',to_time:'23:59',basis:b.basis||'law',off_pnl:1,
    sales:{rows:[{type:'cash',label:'نقدية',value:10000,discount:100,net:9900,disc_pct:1,share:82.5},{type:'delivery',label:'توصيل طلبات',value:1500,discount:0,net:1500,disc_pct:0,share:12.5},
      {type:'credit',label:'أجلة',value:600,discount:0,net:600,disc_pct:0,share:5}],total:{value:12100,discount:100,net:12000,disc_pct:0.83,share:100}},
    purchases:{unpaid:7000,paid:2000,extra_discount:0,total:9000},stock:{begin:50000,end:b.basis==='batch'?50500:51000,diff:b.basis==='batch'?500:1000},
    expenses:{rows:[{name:'كهربا تجربة',total:400}],total:400},revenues:{rows:[{name:'إيراد تجربة',total:50}],total:50},
    income:12000-9000+(b.basis==='batch'?500:1000)-400+50,owner:{in:1000,out:300,rows:[{day:'2031-01-05',time:'10:00',kind:'سحب من صاحب المنشأة',amount:300,account:'خزنة تجربة',note:'سحب تجربة'}]}});
  // hold(fn): رد الدالة دي بيستنى لحد ما open() (حساب بطيء)
  db.hold=fn=>{let open;const g={fn,gone:new Promise(ok=>{open=ok})};db.gate=g;return()=>{db.gate=null;open()}};
  async function handle(route){
    const gate=db.gate;if(gate&&route.request().url().includes(gate.fn)&&route.request().method()==='POST')await gate.gone;
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير تجربة',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    const owner=auth==='Bearer tok-owner';
    if(p.startsWith('/rpc/'))db.calls.push({fn:p.slice(5),body,who:auth.slice(11)});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    // «مفكرة الأحوال»: الأحدث الأول؛ واحدة في الوردية الشغالة (42)، وواحدة في 41، وواحدة قبلها
    if(p==='/rpc/note_list')return json(200,[{id:3,body:'مذكرة تجربة: الثلاجة اتصلحت',at:'2031-01-15T09:30:00+02:00'},{id:2,body:'مذكرة تجربة: العميل هيرجع بكرة',at:'2031-01-14T23:00:00+02:00'},{id:1,body:'مذكرة تجربة قديمة',at:'2031-01-10T10:00:00+02:00'}]);
    if(p==='/rpc/handover_info'&&db.slowInfo)await new Promise(r=>setTimeout(r,db.slowInfo));
    if(p==='/rpc/fiscal_period_now'&&db.slowPeriod)await new Promise(r=>setTimeout(r,db.slowPeriod));
    if(p==='/rpc/handover_info')return json(200,{drawer:'درج تجربة',drawer_id:7,safe:'خزنة تجربة',shift_no:42,since:'2031-01-15T06:00:00Z',sales:12,keep:50,expected:owner?1234.5:null});
    if(p==='/rpc/cash_handover'){const c=body.p.counted,l=body.p.left;return json(200,{shift_no:42,repeat:false,counted:c,left:l,safe:'خزنة تجربة',expected:owner?1234.5:null,diff:owner?Math.round((c-1234.5)*100)/100:null})}
    if(p==='/rpc/shift_list'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{drawer:'درج تجربة',rows:body.p.before_id?[]:SHIFTS})}
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','','','']});
    if(p==='/rpc/shift_receipt')return json(200,{shift_no:41,from:'2031-01-01T09:00:00+02:00',to:'2031-01-01T23:00:00+02:00',machine:'أجزا',user:'كاشير تجربة',
      kinds:{cash:{total:1300,paid:1300},delivery:{total:0,paid:0},credit:{total:80,paid:30}},customers:[{name:'عميل تجربة',total:80,paid:30}],total:1380,paid:1330,expenses:-20,after:1310,returns:12.5,counted:1200,left:20,diff:-34.5});
    if(p==='/rpc/shift_detail')return json(200,{shift:{no:41,start:SHIFTS[1].start,end:SHIFTS[1].end,open:false,opening:0,expected:1234.5,counted:1200,diff:-34.5},
      heads:[{head:'مبيعات نقدية',n:3,total:1300},{head:'مصروف: كهربا تجربة',n:1,total:-65.5}],total:1234.5,n:4,
      rows:[{day:'2031-01-14',time:'20:00',head:'مبيعات نقدية',note:'',in:500,out:0,by:'كاشير تجربة'},{day:'2031-01-14',time:'21:00',head:'مصروف: كهربا تجربة',note:'فاتورة',in:0,out:65.5,by:'مالك تجربة'}]});
    if(p==='/rpc/fix_shift_count'){const c=body.p.counted;return json(200,{shift_no:41,counted:c,diff:Math.round((c-1234.5)*100)/100,delta:c-1200})}
    if(p==='/rpc/cash_accounts_list'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,ACCOUNTS)}
    if(p==='/rpc/cash_categories_list'&&db.slowCats)await new Promise(r=>setTimeout(r,db.slowCats));
    if(p==='/rpc/cash_categories_list')return json(200,[{id:1,name:'كهربا تجربة',kind:'out',active:true,in_pnl:true},{id:2,name:'إيراد تجربة',kind:'in',active:true,in_pnl:false}]);
    if(p==='/rpc/fiscal_period_now'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{no:27,day:'2031-01-01',time:'00:09'})}
    if(p==='/rpc/save_misc_payment')return json(200,{no:'EX-2031-000001',repeat:false,balance:4934.5});
    if(p==='/rpc/save_misc_receipt')return json(200,{no:'MC-2031-000001',repeat:false,balance:6000});
    if(p==='/rpc/save_cash_category')return json(200,{id:3,name:body.p.name});
    if(p==='/rpc/save_cash_account')return json(200,{id:10,name:body.p.name});
    if(p==='/rpc/category_moves')return json(200,{from:body.p.from,to:body.p.to,total:400,n:1,rows:[{no:'EX-2031-000009',day:'2031-01-03',time:'11:00',amount:400,account:'خزنة تجربة',note:'',by:'مالك تجربة'}]});
    if(p==='/rpc/account_moves_last')return json(200,{name:'بنك تجربة',total:7,
      rows:[{day:'2031-01-03',time:'09:30:00',amount:-500,party:'مورد تجربة',op:'مدفوعات نقدية - سداد مشتريات',note:'إيصال تجربة',user:'مالك تجربة'},
        {day:'2031-01-02',time:'09:00:00',amount:1500,party:null,op:'تحويل نقدية بين الحسابات',note:null,user:'مالك تجربة'}]});
    if(p==='/rpc/post_cash_transfer'&&body.p.amount>5000&&!body.p.below)return json(400,{message:'في درج تجربة بس 5000.00 ج: مايكفيش لتحويل '+body.p.amount});
    if(p==='/rpc/post_cash_transfer')return json(200,'CT-2031-000001');
    if(p==='/v_customer_pick'&&decodeURIComponent(u.search).includes('تاني'))return json(200,[{id:6,name:'عميل تاني تجربة',phone:null,balance:80,legacy_id:'78',active:true}]);
    if(p==='/v_customer_pick')return json(200,[{id:5,name:'عميل تجربة',phone:'01000000000',balance:250,legacy_id:'77',active:true}]);
    if(p==='/rpc/customer_unsettled')return json(200,{balance:250,n:2,rows:[
      {doc_type:'sale',doc_id:21,no:'T-1',day:'2031-01-10',time:'10:00',value:200,discount:10,net:190,paid:40,rest:150,sub:'موظف تجربة · 501'},
      {doc_type:'sale',doc_id:22,no:'T-2',day:'2031-01-12',time:'11:30',value:100,discount:0,net:100,paid:0,rest:100}]});
    // «كشف حساب» (كل الفواتير، المسددة وغير المسددة) و«المبالغ المخصومة» و«متابعة المبيعات» لـ «فتح الفاتورة»
    if(p==='/rpc/customer_tickets'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{n:3,rows:[
      {doc_type:'sale',doc_id:20,no:'T-0',day:'2031-01-05',time:'09:00',value:80,discount:0,paid:0,rest:80,settled:true},
      {doc_type:'sale',doc_id:21,no:'T-1',day:'2031-01-10',time:'10:00',value:200,discount:10,paid:40,rest:150,settled:false},
      {doc_type:'sale_return',doc_id:3,no:'R-1',day:'2031-01-11',time:'12:00',value:-30,discount:0,paid:0,rest:-30,settled:false}]})}
    if(p==='/rpc/customer_discounts'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,[
      {day:'2031-01-06',time:'13:15',amount:5,customer:'عميل تجربة',by:'مالك تجربة',note:'خصم تصفية ST-2031-000001'}])}
    if(p==='/rpc/sales_follow')return json(200,{from:body.p.from,to:body.p.to,kind:'all',limit:2000,n:0,sales_n:0,sales_total:0,on_credit:0,returns_n:0,returns_total:0,rows:[]});
    if(p==='/rpc/collect_customer')return json(200,{no:'RC-2031-000002',repeat:false,settled:body.p.settle.length,settlement:'ST-2031-000002',
      balance:Math.max(0,250-body.p.amount-body.p.discount)});
    if(p==='/rpc/customer_statement'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{balance:250,opening:0,from:'2030-10-17',to:'2031-01-15',
      rows:[{day:'2031-01-05',type:'sale',no:'T-1',note:null,amount:190,after:190},{day:'2031-01-06',type:'payment',no:'RC-2031-000001',note:null,amount:-40,after:150}]})}
    if(p==='/suppliers')return json(200,decodeURIComponent(u.search).includes('تاني')?[{id:4,name:'مورد تاني تجربة',legacy_id:'10',active:true}]:[{id:3,name:'مورد تجربة',legacy_id:'9',active:true}]);
    if(p==='/rpc/supplier_payments')return json(200,{n:1,total:300,rows:[{at:'2031-01-11T10:00:00+02:00',amount:300,no:'PY-2031-000009',receipt_no:'R-9',note:'دفعة تجربة',account:'خزنة تجربة'}]});
    if(p==='/rpc/supplier_unsettled')return json(200,{balance:1500,rows:[{doc_type:'purchase',doc_id:11,no:'A-1',day:'2031-01-10',kind:'مشتريات',value:950,total:1000},
      {doc_type:'purchase_return',doc_id:4,no:'اشعار->R-1',day:'2031-01-12',kind:'مرتجعات',value:-190,total:-200}]});
    // «فتح الفاتورة» في «تصفية مشتريات»
    if(p==='/rpc/purchase_view'){const back=body.p_kind==='purchase_return';return json(200,{kind:body.p_kind,supplier:'مورد تجربة',day:back?'2031-01-12':'2031-01-10',our_no:back?'R-1':'P-11',settled:false,total:back?-200:1000,
      lines:[{code:'201',name:'EXAMPLOL 500 20TAB',packs:back?null:4,units:back?2:null,price:250,disc:5,cost:237.5,expiry:'2032-06',bonus:back?0:1,total:back?-200:1000,returned:false}]})}    // «لتغيير قيمة الفاتورة» في «تصفية مشتريات» (ph.change_purchase_total)
    if(p==='/rpc/change_purchase_total'){if(body.p.owed>5000)return json(400,{message:'غير مسموح لك بتعديل فواتير المشتريات'});return json(200,{doc_type:body.p.doc_type,doc_id:body.p.doc_id,total:body.p.owed,old_total:200,repeat:false})}
    if(p==='/rpc/pay_supplier')return json(200,{payment_id:2,no:'PY-2031-000001',repeat:false,settled:body.p.settle.length,settlement:'ST-2031-000001',balance:700});
    if(p==='/rpc/report_pnl'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,PNL(body.p))}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const last=fn=>db.calls.filter(c=>c.fn===fn).at(-1);
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=async(page,pathStr)=>{const m=pathStr.split('.')[0];await page.click(`.ag-menu[data-menu="${m}"] > .ag-menu-btn`);await page.click(`[data-path="${pathStr}"]`)};
    const kind=page=>page.getAttribute('.ag-win','data-kind');
    const title=page=>page.textContent('.ag-win-bar b');
    const focused=page=>page.evaluate(()=>document.activeElement.id);
    const msg=(page,re)=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('#csMsg')||{}).textContent||''),re.source);
    const noSideScroll=async(page,what)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),what+': مفيش سحب بالعرض');
    const heads=(page,sel)=>page.$$eval(sel+' thead th',t=>t.map(x=>x.textContent.trim()));

    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // القايمة مفرودة زي فارما فلاي
    await page.click('.ag-menu[data-menu="4"] > .ag-menu-btn');
    assert.deepEqual(await page.$$eval('.ag-menu[data-menu="4"] .ag-drop [data-path]',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim().replace(/\s*Ctrl\+[A-Z]$/,''))),
      ['تسليم خزينة النقدية','متابعة خزينة النقدية','مدفوعات نقدية - سداد مشتريات','مدفوعات نقدية - متنوعة','استلام نقدية - مبيعات أجلة','استلام نقدية - متنوعة',
        'تعريف مجالات المصروفات و المقبوضات','تحويل نقدية بين الحسابات','نتيجة الشيكات','الحسابات النقدية و البنوك']);
    await page.click('.ag-menu[data-menu="4"] > .ag-menu-btn');

    // ---------------------------------------------------------------- «جرد خزينة النقدية» (Ctrl+D)
    await page.keyboard.press('Control+KeyD');
    assert.match(await title(page),/جرد خزينة النقدية/);
    await page.waitForFunction(()=>document.querySelector('#chDrawer').textContent==='درج تجربة');
    assert.equal(await page.textContent('#chSafe'),'خزنة تجربة');assert.equal(await page.textContent('#chShift'),'42');
    assert.match(await page.textContent('.cs-left'),/المبلغ الذى سيبقى بالخزينة/);assert.match(await page.textContent('.cs-big'),/قيمة المبيعات/);
    assert.match(await page.textContent('.cs-star'),/اضغط \* لاظهار شاشة عد النقدية/);
    assert.equal(await page.inputValue('#chLeft'),'50.00','«المبلغ الذى سيبقى بالخزينة» من «اعدادات فلاى»');
    assert.equal(await page.$eval('#chLeft',e=>e.readOnly),true,'رقم ثابت زي فارما فلاي، مش خانة بتتكتب');
    assert.equal(await focused(page),'chCounted','المؤشر في «قيمة المبيعات»');
    // «مذكرات الوردية»: «مفكرة الأحوال» من بداية الوردية بس
    await page.waitForSelector('#chNotes .cs-notes');
    assert.match(await page.textContent('#chNotes'),/مذكرات الوردية[\s\S]*الثلاجة اتصلحت/);
    assert.doesNotMatch(await page.textContent('#chNotes'),/هيرجع بكرة|قديمة/);
    await page.keyboard.press('NumpadMultiply');
    await page.waitForSelector('.sa-pop[data-name="denoms"]');
    assert.equal(await page.inputValue('#chCounted'),'','«*» مابيتكتبش في الخانة');
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'شاشة عد النقدية');
    const denoms=await page.$$eval('.sa-pop .cs-den tbody td:nth-child(2)',t=>t.map(x=>x.textContent));
    assert.equal(denoms.length,13);assert.equal(denoms[0],'× ( ٥ ) قرشا');assert.equal(denoms[5],'× ( ١ ) جنيه');assert.equal(denoms[12],'× ( ٥٠٠ ) جنيه');
    assert.equal(await focused(page),'','المؤشر في أول فئة');
    await page.waitForTimeout(80);   // الخانة بتتعلّم كلها بعد الفوكس (setTimeout): الكتابة بعدها
    await page.keyboard.type('4');                                         // 4 × ٥ قروش = 0.20
    assert.equal(await page.textContent('.sa-pop [data-v="0"]'),'0.20');
    await page.fill('.sa-pop input[data-d="11"]','6');await page.fill('.sa-pop input[data-d="9"]','1');   // 6×200 + 1×50
    assert.equal(await page.textContent('.sa-pop [data-total]'),'1,250.20');
    await page.click('.sa-pop [data-take]');
    assert.equal(await page.inputValue('#chCounted'),'1250.2');
    assert.equal(await focused(page),'chCounted');
    assert.match(await page.textContent('#chLine'),/هيتسلم لـ «خزنة تجربة»: 1,200\.20 · المتوقع 1,234\.50 · زيادة 15\.70/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-handover-1366.png')});
    // «فتح درج النقدية» بعد الجرد (اعدادات فلاى، للجهاز ده) زي فارما فلاي: الدرج على منفذ مش موجود = الجرد محفوظ والرسالة بتقول
    const drawerOpens=[];
    await page.route('http://127.0.0.1:8092/drawer/**',r=>{drawerOpens.push(JSON.parse(r.request().postData()||'null'));
      r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:false,error:'المنفذ COM3 مش موجود على الجهاز ده (الموجود: مفيش)'})});});
    await page.evaluate(()=>localStorage.setItem('agza.device.drawer',JSON.stringify({on:true,port:'com3',printer:''})));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    // نص فارما فلاي، والعجز / الزيادة للمالك والمدير
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من اتمام عملية الجرد؟\nالمبلغ الذى تم عده: 1,250.20\nالمبلغ الذى سيبقى بالخزينة: 50.00\nالزيادة بخزينة النقدية: ( 15.70 )\n«خزنة تجربة» تستلم 1,200.20');
    assert.equal(await page.$eval('.sa-qtext',e=>getComputedStyle(e).whiteSpace),'pre-line','كل جملة في سطر');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'«نعم» عليها المؤشر (طلبه 2026-12-14: «يجي متحفز اوتوماتيك على نعم»)');
    await page.keyboard.press('KeyY');
    await msg(page,/اتقفلت الوردية 42/);
    const h=last('cash_handover').body.p;
    assert.equal(h.counted,1250.2);assert.equal(h.left,50);assert.match(h.client_uuid,/^[0-9a-f-]{36}$/);
    assert.match(await page.textContent('#csMsg'),/استلمت 1,200\.20، وفضل بالخزينة 50\.00 · المتوقع 1,234\.50 · زيادة 15\.70/);
    assert.equal(await page.inputValue('#chCounted'),'','الخانة فضيت للوردية الجاية');assert.equal(await page.inputValue('#chLeft'),'50.00');
    await msg(page,/استلمت 1,200\.20.* · يوجد مشكلة فى فتح درج النقدية: المنفذ COM3 مش موجود على الجهاز ده/);
    assert.deepEqual(drawerOpens,[{port:'com3',printer:''}],'الدرج اتطلب يتفتح بعد الجرد');
    // اللي اتعد أقل من اللي بيفضل في الدرج: مايتقفلش
    await page.fill('#chCounted','20');await page.keyboard.press('Enter');
    await msg(page,/المبلغ اللي اتعد أقل من «المبلغ الذى سيبقى بالخزينة» 50\.00/);
    assert.equal(await page.$('.sa-pop[data-name="ask"]'),null);
    await page.fill('#chCounted','');
    // Escape بيقفل الشباك الصغير بس
    await page.keyboard.press('NumpadMultiply');await page.waitForSelector('.sa-pop[data-name="denoms"]');
    assert.match(await page.textContent('.sa-pop .cs-denhint'),/اضغط \( \* \) لمسح كل المحتويات/);
    await page.keyboard.press('Escape');
    assert.equal(await page.$('.sa-pop'),null);assert.equal(await kind(page),'cash-handover');
    // زي فارما فلاي: «*» جوه شاشة العد بيمسح كل الخانات، والخروج بعد العد بيسأل
    await page.keyboard.press('NumpadMultiply');await page.waitForSelector('.sa-pop[data-name="denoms"]');
    await page.fill('.sa-pop input[data-d="11"]','3');await page.fill('.sa-pop input[data-d="9"]','2');
    assert.equal(await page.textContent('.sa-pop [data-total]'),'700.00');
    await page.focus('.sa-pop input[data-d="9"]');await page.keyboard.press('NumpadMultiply');
    assert.equal(await page.textContent('.sa-pop [data-total]'),'0.00','«*» مسح كل الخانات');
    assert.equal(await page.inputValue('.sa-pop input[data-d="11"]'),'');
    await page.fill('.sa-pop input[data-d="11"]','1');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من الخروج؟ سيتم الغاء نتيجة العد');
    await page.keyboard.press('KeyN');
    assert.equal(await page.$('.sa-pop[data-name="denoms"]')!==null,true,'«لا» = العد فاضل');
    await page.keyboard.press('Escape');await page.keyboard.press('KeyY');
    assert.equal(await page.$('.sa-pop'),null);assert.equal(await page.inputValue('#chCounted'),'','الخروج مابياخدش العد');

    // بيانات الدرج لسه ماوصلتش: Enter بيستناها، واللي بيفضل في الخزينة بيتحسب (كان ممكن يتحسب صفر) (2026-12-25)
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#chCounted'));db.slowInfo=500;
    await page.keyboard.press('Control+KeyD');await page.waitForSelector('#chCounted');await page.fill('#chCounted','1000');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/المبلغ الذى سيبقى بالخزينة: 50\.00[\s\S]*تستلم 950\.00/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));db.slowInfo=0;await page.fill('#chCounted','');

    // ---------------------------------------------------------------- «متابعة خزينة النقدية» (Ctrl+F)
    await page.keyboard.press('Control+KeyF');
    // زي فارما فلاي: «ادخل عدد العمليات المراد اظهارها» الأول (الرقم متعلّم عليه، تكتب فوقه)
    await page.waitForSelector('.sa-pop[data-name="count"] [data-n]');
    assert.match(await page.textContent('.sa-pop[data-name="count"]'),/ادخل عدد العمليات المراد اظهارها/);
    assert.equal(await page.inputValue('.sa-pop [data-n]'),'100');
    await page.keyboard.type('0');await page.keyboard.press('Enter');
    assert.match(await page.textContent('.sa-pop .sa-err'),/من 1 لـ 2000/);
    await page.keyboard.press('Control+A');await page.keyboard.type('50');await page.keyboard.press('Enter');
    await page.waitForSelector('#cfRows tr[data-i="1"]');
    assert.deepEqual(last('shift_list').body,{p:{limit:50}});
    assert.equal(await kind(page),'cash-follow');
    assert.deepEqual(await heads(page,'.cs-grid'),['مسلسل','تاريخ البداية','وقت البداية','تاريخ الإنتهاء','وقت الإنتهاء','المبلغ المتوقع','العد الفعلى','الفارق','المستخدم','الماكينة']);
    assert.match(await page.textContent('#cfRows tr[data-i="0"]'),/42\s*شغالة/);
    assert.deepEqual(await page.$$eval('#cfRows tr[data-i="1"] td',t=>t.map(x=>x.textContent.trim())),
      ['41','14/01/2031','20:00','15/01/2031','08:00','1,234.50','1,200.00','-34.50','كاشير تجربة','أجزا']);
    assert.equal(await page.getAttribute('#cfRows tr[data-i="1"] td:nth-child(8) b','class'),'cs-neg');
    assert.deepEqual(await page.$$eval('.cd-side .it-btn',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim())),
      ['فتح خزينة النقدية','تعديل القيمة','تفاصيل الوردية Enter','طباعة كشف','جرد الخزينة Ctrl+D','ورديات أقدم','خروج']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-follow-1366.png')});
    await page.click('[data-act="drawer"]');
    // الدرج بإعداد الجهاز (متعلّم فوق على COM3 اللي مش موجود): الطلب بيروح لبرنامج الدرج، والرسالة بتقول السبب
    await msg(page,/المنفذ COM3 مش موجود على الجهاز ده/);
    await page.click('[data-act="fix"]');
    await msg(page,/^هذه الوردية لم تجرد بعد\. لجرد الخزينة اضغط الزرار المسئول عن ذلك بأسفل/);
    // «طباعة كشف» زي فارما فلاي: الوردية الشغالة لأ
    await page.click('[data-act="print"]');await msg(page,/^يجب اقفال هذه الوردية قبل طباعتها$/);
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.getAttribute('#cfRows tr.sel','data-i'),'1');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="detail"] .cs-heads');
    assert.deepEqual(last('shift_detail').body,{p_shift:41});
    assert.match(await page.textContent('.sa-pop .cs-heads'),/مبيعات نقدية\s*3\s*1,300\.00/);
    assert.match(await page.textContent('.sa-pop .cs-facts'),/فضل بالخزينة\s*20\.00/);
    assert.equal(await page.$$eval('.sa-pop .cd-rtable tbody tr',r=>r.length),2);
    // الوردية 41 المقفولة: مذكراتها بين بدايتها وآخرها بس
    assert.match(await page.textContent('.sa-pop .cs-notes'),/العميل هيرجع بكرة/);
    assert.doesNotMatch(await page.textContent('.sa-pop .cs-notes'),/الثلاجة|قديمة/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-shift-notes-1366.png')});
    // «إيصال التقفيل» 80 مم (قالب فارما فلاي ShiftCloseReceipt)
    await page.click('.sa-pop [data-receipt]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),b=f&&f.contentDocument&&f.contentDocument.body;return b&&/تقفيل الوردية/.test(b.innerText)});
    const z=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    assert.match(z,/كود الوردية 41/);assert.match(z,/اجمالى المبيعات الآجلة 80\.00 30\.00 عميل تجربة 80\.00 30\.00 الاجمالى 1380\.00 1330\.00/);
    assert.match(z,/المصروفات\/الايرادات -20\.00 الاجمالى بعد المصروفات 1310\.00 المبلغ الذى تم عده 1200\.00 المتبقى بالخزينة 20\.00 الفارق -34\.50 اجمالى المرتجعات 12\.50/);
    assert.deepEqual(last('shift_receipt').body,{p_shift:41});
    await page.keyboard.press('Escape');
    assert.equal(await kind(page),'cash-follow');
    // والمقفولة: «طباعة كشف» بتطبع إيصال الوردية المختارة (تفاصيلها)
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.querySelector('.cd-print .cs-heads')?1:0)});
    await page.click('[data-act="print"]');await page.waitForFunction(()=>window.__printed.length===1);
    assert.deepEqual(await page.evaluate(()=>window.__printed),[1]);
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop',{state:'detached'});
    await page.click('[data-act="fix"]');
    await page.waitForSelector('.sa-pop[data-name="fix"] [data-new]');
    await page.fill('.sa-pop [data-new]','1234.5');await page.press('.sa-pop [data-new]','Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/من 1,200\.00 لـ 1,234\.50/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتعدلت الوردية 41: العد الفعلى 1,234\.50 · مظبوط/);
    assert.deepEqual(last('fix_shift_count').body,{p:{shift_id:41,counted:1234.5}});

    // ---------------------------------------------------------------- «صرف نقدية متنوعة»
    await menu(page,'4.3');
    await page.waitForFunction(()=>document.querySelectorAll('#cmOp tr').length===2);
    assert.equal(await kind(page),'cash-pay');assert.match(await title(page),/صرف نقدية متنوعة/);
    assert.deepEqual(await page.$$eval('#cmOp tr',o=>o.map(x=>x.textContent)),['سحب من صاحب المنشأة','كهربا تجربة']);
    assert.equal(await page.$eval('#cmAcc',b=>b.value),'8','«تخصم من حساب» = الخزنة اللي بتستلم');
    assert.equal(await page.textContent('#cmAccName'),'خزنة تجربة');
    assert.match(await page.textContent('.cs-fields'),/تخصم من حساب[\s\S]*بيان الحركة/);
    assert.match(await page.textContent('#cmHint'),/مابيدخلش في المكسب والخسارة/);
    // «العملية» جدول بالأسهم زي فارما فلاي، والمؤشر عليه
    assert.equal(await focused(page),'cmOp');assert.equal(await page.textContent('#cmOp tr.sel'),'سحب من صاحب المنشأة');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.textContent('#cmOp tr.sel'),'كهربا تجربة');
    assert.equal(await page.textContent('#cmHint'),'');
    // نصوص فارما فلاي للمبلغ الغلط
    // سهم اتداس قبل ما البنود توصل: بيتحسب أول ما توصل (كان بيضيع والعملية تفضل «سحب من صاحب المنشأة»)
    {const w=page.locator('.ag-win[data-kind="cash-pay"]');await page.keyboard.press('Escape');await w.waitFor({state:'detached'});db.slowCats=500;await menu(page,'4.3');await page.focus('#cmOp');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
      assert.equal(await focused(page),'cmAmount');await page.waitForFunction(()=>/كهربا تجربة/.test((document.querySelector('#cmOp tr.sel')||{}).textContent||''));db.slowCats=0}
    await page.fill('#cmAmount','abc');await page.click('[data-act="save"]');
    await msg(page,/يجب ادخال قيمة رقمية فى خانة المبلغ/);
    await page.fill('#cmAmount','0');await page.click('[data-act="save"]');
    await msg(page,/يجب ادخال قيمة لا تساو صفر فى خانة المبلغ/);
    assert.equal(await page.$('.sa-pop'),null,'مفيش سؤال على مبلغ غلط');
    // «بيان الحركة» لحد 300 حرف، وقرب الآخر بيقول فاضل كام (فارما فلاي 200)
    await page.fill('#cmNote','س'.repeat(250));assert.equal(await page.textContent('#cmNote + .cm-left'),'فاضل 50 حرف');
    await page.fill('#cmNote','س'.repeat(400));assert.equal((await page.inputValue('#cmNote')).length,300,'مايعدّيش 300');
    assert.equal(await page.textContent('#cmNote + .cm-left'),'البيان وصل لآخره (300 حرف)');
    if(process.env.AGZA_SHOTS)await page.screenshot({path:require('path').join(process.env.AGZA_SHOTS,'agza-cash-note-left-1366.png')});
    await page.fill('#cmNote','');assert.equal(await page.textContent('#cmNote + .cm-left'),'','البيان القصير مالوش عدّاد');
    await page.fill('#cmAmount','65.5');await page.fill('#cmNote','فاتورة تجربة');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/كهربا تجربة: 65\.50 من «خزنة تجربة»/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل EX-2031-000001 · رصيد «خزنة تجربة» دلوقتي 4,934\.50/);
    // زي فارما فلاي: بعد الحفظ «تمت العملية هل تريد اجراء مدفوعات لمبلغ آخر؟» و«نعم» عليها المؤشر
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'تمت العملية هل تريد اجراء مدفوعات لمبلغ آخر؟');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'«نعم» عليها المؤشر');
    await page.keyboard.press('Enter');
    assert.equal(await page.$('.sa-pop'),null);assert.equal(await focused(page),'cmAmount','«نعم» = مبلغ تاني');
    assert.equal(await page.inputValue('#cmNote'),'');assert.equal(await page.textContent('#cmNote + .cm-left'),'');
    const mp=last('save_misc_payment').body.p;
    assert.equal(mp.kind,'expense');assert.equal(mp.category_id,1);assert.equal(mp.amount,65.5);assert.equal(mp.account_id,8);assert.equal(mp.note,'فاتورة تجربة');
    assert.match(await page.textContent('#cmDone'),/EX-2031-000001\s*كهربا تجربة\s*65\.50/);
    await page.click('[data-act="moves"]');
    await page.waitForSelector('.sa-pop[data-name="cmoves"] .cd-rtable');
    assert.equal(last('category_moves').body.p.category_id,1);
    // «الحركة» شباك من غير خانة: اللي يتكتب وهو مفتوح مابينزلش في خانة المبلغ اللي وراه (2026-12-23)، والمؤشر بيرجع بعده
    await page.waitForFunction(()=>!!document.activeElement.closest('.sa-pop[data-name="cmoves"]'));
    await page.keyboard.type('99');assert.equal(await page.inputValue('#cmAmount'),'');
    for(let i=0;i<5;i++){await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>!!document.activeElement.closest('.sa-pop')),'Tab فضل جوه الشباك')}
    await page.keyboard.press('Escape');
    // الأرقام ورا الاسم على طول: أول رقم كان بيتبلع (1000 بقت 000)، و«1,5» = 1.5، وEsc على السؤال = «لا» والمؤشر يفضل في الشاشة
    await page.focus('#cmOp');await page.keyboard.press('Enter');await page.keyboard.type('1000');assert.equal(await page.inputValue('#cmAmount'),'1000');
    await page.fill('#cmAmount','1,5');await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');assert.match(await page.textContent('.sa-qtext'),/: 1\.50 من/);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.activeElement!==document.body);
    // مبلغ أكبر من رصيد الحساب: السؤال بيقول إن رصيده هيبقى بالسالب
    await page.fill('#cmAmount','9000');await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');assert.match(await page.textContent('.sa-qtext'),/ورصيده هيبقى بالسالب \([\d,]+\.\d\d\)/);await page.keyboard.press('KeyN');
    // الخروج وفيه مبلغ مكتوب: بيسأل، و«لا» = الشاشة والمبلغ زي ما هم
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');assert.equal(await page.textContent('.sa-qtext'),'متأكد من الخروج وعدم الحفظ؟');await page.keyboard.press('KeyN');
    assert.equal(await kind(page),'cash-pay');assert.equal(await page.inputValue('#cmAmount'),'9000');await page.fill('#cmAmount','');
    await page.click('#cmOp tr[data-v="owner"]');assert.equal(await page.textContent('#cmOp tr.sel'),'سحب من صاحب المنشأة');
    await page.fill('#cmAmount','300');await page.click('[data-act="save"]');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.querySelectorAll('#cmDone tr').length===2);
    await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');
    assert.equal(last('save_misc_payment').body.p.kind,'owner');assert.equal(last('save_misc_payment').body.p.category_id,undefined);
    await page.click('[data-act="moves"]');
    await page.waitForSelector('.sa-pop[data-name="cmoves"] .cd-rtable');
    assert.equal(last('category_moves').body.p.owner,'out','«الحركة» على السحب');
    assert.match(await page.textContent('.sa-pop .sa-popbar b'),/الحركة: سحب من صاحب المنشأة/);
    await page.keyboard.press('Escape');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-misc-1366.png')});

    // ---------------------------------------------------------------- «استلام نقدية متنوعة»
    await menu(page,'4.5');
    await page.waitForFunction(()=>document.querySelectorAll('#cmOp tr').length===2);
    assert.deepEqual(await page.$$eval('#cmOp tr',o=>o.map(x=>x.textContent)),['تمويل من صاحب المنشأة','إيراد تجربة'],'بنود المقبوضات بس');
    assert.match(await page.textContent('.cs-fields'),/تضاف الى حساب/);
    await page.click('#cmOp tr[data-v="2"]');
    await page.fill('#cmAmount','50');await page.press('#cmAmount','Enter');
    assert.equal(await focused(page),'cmAcc','Enter بيودّي للخانة اللي بعدها («..» الحساب)');
    // «..» = «اختيار الحساب» زي فارما فلاي: [F2] النقدية / [F4] البنوك، والمؤشر على الحساب المختار
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="acc"]');
    const accRows=()=>page.$$eval('.sa-pop[data-name="acc"] tbody tr',r=>r.map(x=>Array.from(x.children).filter(c=>getComputedStyle(c).display!=='none').map(c=>c.textContent).join('|')));   // «تحت الصرف» بيبان في البنوك (agza-cheques)
    assert.deepEqual(await accRows(),['1|درج تجربة|300.00','2|خزنة تجربة|5,000.00']);
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] tr.sel td:nth-child(2)'),'خزنة تجربة');
    await page.keyboard.press('F4');
    assert.deepEqual(await accRows(),['3|بنك تجربة|10,000.00|']);
    assert.equal(await page.$('.ag-calc, .calc-win, .ag-win[data-kind="calc"]'),null,'F4 / F2 جوه الشباك مش للآلة الحاسبة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-account-1366.png')});
    await page.keyboard.press('F2');assert.equal(await page.textContent('.sa-pop[data-name="acc"] tr.sel td:nth-child(2)'),'درج تجربة');
    await page.keyboard.press('ArrowDown');assert.equal(await page.textContent('.sa-pop[data-name="acc"] tr.sel td:nth-child(2)'),'خزنة تجربة');
    await page.keyboard.press('F4');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});
    assert.equal(await page.textContent('#cmAccName'),'بنك تجربة');
    assert.equal(await focused(page),'cmNote','Enter في الشباك = الحساب، وبعده «بيان الحركة»');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/إيراد تجربة: 50\.00 في «بنك تجربة»/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل MC-2031-000001/);
    assert.equal(last('save_misc_receipt').body.p.account_id,9);
    assert.equal(last('save_misc_receipt').body.p.kind,'revenue');assert.equal(last('save_misc_receipt').body.p.category_id,2);
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'تمت العملية هل تريد استلام مبلغ آخر؟');
    await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>!document.querySelector('.ag-win[data-kind="cash-receive"]'));   // «لا» بتقفل الشاشة زي فارما فلاي

    // ---------------------------------------------------------------- «تصفية مشتريات»
    await menu(page,'4.2');
    await page.waitForSelector('#cpQ');
    assert.match(await title(page),/تصفية مشتريات/);
    assert.deepEqual(await heads(page,'.cs-inv'),['م','رقم الفاتورة','تاريخها','قيمة المنشأة للفاتورة','القيمة الآجلة للفاتورة','سدد']);
    await page.fill('#cpQ','مورد');
    await page.waitForSelector('#cpHits:not(.hidden) button');
    await page.press('#cpQ','Enter');
    await page.waitForSelector('#cpRows tr[data-k]');
    assert.deepEqual(last('supplier_unsettled').body,{p_supplier:3});
    assert.match(await page.textContent('#cpWho'),/مورد تجربة · المديونية 1,500\.00 · فواتير لسه: 2/);
    // ترتيب فارما فلاي: الإشعار الأول وبعده الفواتير
    assert.deepEqual(await page.$$eval('#cpRows tr[data-k="purchase_return:4"] td',t=>t.slice(0,5).map(x=>x.textContent)),['1','اشعار->R-1','12/01/2031','-190.00','-200.00']);
    assert.equal(await page.textContent('#cpOpen'),'800.00','القيمة الغير المسددة');
    assert.equal(await focused(page),'cpDisc','بعد المورد: الخصم');
    // «فتح الفاتورة» من غير ما يدوس على فاتورة
    await page.click('[data-act="inv"]');await msg(page,/دوس على الفاتورة الأول/);
    assert.equal(await page.$('.sa-pop'),null);
    await page.click('#cpRows tr[data-k="purchase:11"]');
    assert.equal(await page.textContent('#cpVal'),'1,000.00');assert.equal(await page.inputValue('#cpPaid'),'1000');
    await page.click('#cpRows tr[data-k="purchase_return:4"]');
    assert.equal(await page.textContent('#cpVal'),'800.00','المرتجع بيتخصم من المختار');
    // «فتح الفاتورة»: آخر فاتورة اتضغط عليها (هنا الإشعار) بسطوره، و«خروج»
    await page.click('[data-act="inv"]');await page.waitForSelector('.sa-pop[data-name="pinv"] .cd-rtable tbody tr');
    assert.deepEqual(last('purchase_view').body,{p_kind:'purchase_return',p_id:4});
    assert.match(await page.textContent('.sa-pop[data-name="pinv"] .sa-popbar'),/اشعار مرتجع مشتريات رقم اشعار->R-1/);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="pinv"] .cd-rtable tbody tr td',t=>t.map(x=>x.textContent)),['1','201','EXAMPLOL 500 20TAB','06/2032','2','250.00','5','-200.00']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-supplier-inv-1366.png')});
    await page.click('.sa-pop[data-name="pinv"] [data-close]');await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.textContent('#cpN'),'2','الاختيار زي ما هو');
    // «لتغيير قيمة الفاتورة»: الإشعار الحالي، «ادخل قيمة الفاتورة الآجلة» ← «متأكد من تغيير قيمة الفاتورة»، والغلط بيفضل في الشباك
    await page.click('[data-act="val"]');await page.waitForSelector('.sa-pop[data-name="pval"] [data-val]');
    assert.match(await page.textContent('.sa-pop[data-name="pval"] .cs-sub'),/اشعار مرتجع رقم اشعار->R-1 · القيمة الآجلة دلوقتي 200\.00/);
    assert.equal(await page.inputValue('.sa-pop[data-name="pval"] [data-val]'),'200.00');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-val')),true,'المؤشر في الخانة');
    await page.keyboard.type('9000');await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من تغيير قيمة الفاتورة');
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>/غير مسموح لك بتعديل فواتير المشتريات/.test(document.querySelector('.sa-pop[data-name="pval"] .sa-err').textContent));
    await page.fill('.sa-pop[data-name="pval"] [data-val]','190');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-supplier-val-1366.png')});
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');
    await msg(page,/اتغيرت قيمة الاشعار اشعار->R-1: 190\.00 بدل 200\.00/);
    assert.deepEqual(last('change_purchase_total').body.p.doc_type,'purchase_return');
    {const cv=last('change_purchase_total').body.p;assert.equal(cv.doc_id,4);assert.equal(cv.owed,190);assert.ok(cv.client_uuid,'client_uuid')}
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    await page.waitForFunction(()=>document.querySelector('#cpN').textContent==='2');   // الفواتير من الدفتر تاني، والاختيار زي ما هو
    assert.equal(await page.$$eval('#cpRows tr.cur',t=>t.map(x=>x.getAttribute('data-k')).join()),'purchase_return:4');    await page.fill('#cpDisc','50');
    assert.equal(await page.textContent('#cpNet'),'750.00');assert.equal(await page.inputValue('#cpPaid'),'750');
    // «نسبة الخصم %» جنب قيمته زي فارما فلاي: الاتنين بيحسبوا بعض
    assert.equal(await page.inputValue('#cpPct'),'6.25');
    await page.fill('#cpPct','10');
    assert.equal(await page.inputValue('#cpDisc'),'80');assert.equal(await page.textContent('#cpNet'),'720.00');
    await page.fill('#cpDisc','50');
    assert.equal(await page.inputValue('#cpPct'),'6.25');assert.equal(await page.textContent('#cpNet'),'750.00');
    assert.equal(await page.textContent('#cpBal'),'5,000.00','رصيد «خزنة تجربة»');
    assert.equal(await page.textContent('#cpN'),'2');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-supplier-1366.png')});
    // زي فارما فلاي: الفواتير المختارة لازم المدفوع يغطيها
    await page.fill('#cpPaid','100');await page.click('[data-act="save"]');
    await msg(page,/المبلغ المدفوع يجب ان يغطى مديونية الفواتير التى تم اختيارها \(800\.00\)/);
    assert.equal(await page.$('.sa-pop'),null);
    await page.fill('#cpPaid','750');
    // الخروج وفيه تصفية لسه: «متأكد من الخروج وعدم الحفظ؟» («لا» = تفضل)
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من الخروج وعدم الحفظ؟');
    await page.keyboard.press('KeyN');
    assert.equal(await kind(page),'cash-supplier');
    await page.fill('#cpReceipt','R-55');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/تصفية «مورد تجربة»: مدفوع 750\.00 من «خزنة تجربة»، وخصم 50\.00، و2 فاتورة تتعلّم مسددة/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل PY-2031-000001: اتدفع 750\.00 لـ «مورد تجربة» · خصم 50\.00 · 2 فاتورة اتعلّمت مسددة · المديونية دلوقتي 700\.00/);
    const ps=last('pay_supplier').body.p;
    assert.equal(ps.supplier_id,3);assert.equal(ps.amount,750);assert.equal(ps.discount,50);assert.equal(ps.account_id,8);assert.equal(ps.receipt_no,'R-55');
    assert.deepEqual(ps.settle,[{doc_type:'purchase_return',doc_id:4},{doc_type:'purchase',doc_id:11}]);
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'هل تريد سداد مشتريات اخرى؟');
    await page.keyboard.press('KeyY');
    assert.equal(await focused(page),'cpQ','«نعم» = مورد تاني');
    await page.waitForFunction(()=>document.querySelector('#cpN').textContent==='0');
    await page.click('#cpAll');
    assert.equal(await page.textContent('#cpN'),'2','«الكل»');
    // «Refresh»: فواتير المورد من الدفتر تاني (والاختيار بيتمسح)
    const nUns=db.calls.filter(c=>c.fn==='supplier_unsettled').length;
    await page.click('[data-act="refresh"]');
    await page.waitForFunction(()=>document.querySelector('#cpN').textContent==='0');
    assert.equal(db.calls.filter(c=>c.fn==='supplier_unsettled').length,nUns+1);
    // «متابعة المدفوعات لهذا المورد»
    await page.click('[data-act="sups"]');await page.waitForSelector('.sa-pop[data-name="pays"] .cd-rtable tbody tr');
    assert.deepEqual(last('supplier_payments').body,{p_id:3});
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="pays"] tbody tr:first-child td',t=>t.map(x=>x.textContent)),['11/01/2031','PY-2031-000009','R-9','300.00','خزنة تجربة','دفعة تجربة']);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    // مورد تاني والأول مختار: «هل تريد تغيير هذا المورد» («لا» = يفضل الأول)
    await page.fill('#cpQ','تاني');await page.waitForSelector('#cpHits:not(.hidden) button');await page.press('#cpQ','Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');assert.equal(await page.textContent('.sa-qtext'),'هل تريد تغيير هذا المورد');
    await page.keyboard.press('KeyN');assert.equal(await page.inputValue('#cpQ'),'مورد تجربة');
    // حساب المورد بطيء: المؤشر في «الخصم» في ساعتها، واللي اتكتب في «المدفوع» بيفضل فيه، والحفظ بيستنى (2026-12-24: كان بينزل خصم)
    let open=db.hold('supplier_unsettled');
    await page.fill('#cpQ','تاني');await page.waitForSelector('#cpHits:not(.hidden) button');await page.press('#cpQ','Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.activeElement.id==='cpDisc');
    assert.equal(await page.$$eval('#cpRows tr[data-k]',r=>r.length),0,'فواتير المورد الأول مابتفضلش');
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');assert.equal(await focused(page),'cpPaid');
    await page.keyboard.type('150');
    const nPay=db.calls.filter(c=>c.fn==='pay_supplier').length;
    await page.click('[data-act="save"]');await msg(page,/بجيب حساب المورد/);assert.equal(await page.$('.sa-pop'),null);
    await page.focus('#cpPaid');open();await page.waitForSelector('#cpRows tr[data-k]');
    assert.deepEqual([await focused(page),await page.inputValue('#cpPaid'),await page.inputValue('#cpDisc')],['cpPaid','150','0']);
    assert.equal(await page.textContent('#cpAfter'),'1,350.00');
    // اسم اتكتب من غير ما يتختار: مايدفعش للي قبله
    await page.fill('#cpQ','مورد حد تاني');await page.click('[data-act="save"]');await msg(page,/الاسم المكتوب مش «مورد تاني تجربة»/);
    assert.equal(db.calls.filter(c=>c.fn==='pay_supplier').length,nPay);
    await page.fill('#cpPaid','');

    // ---------------------------------------------------------------- «تصفية مبيعات أجلة» (المالك: بخصم ولأي حساب)
    await menu(page,'4.4');
    await page.waitForSelector('#ccQ');
    assert.match(await title(page),/تصفية مبيعات أجلة/);
    assert.deepEqual((await heads(page,'.cs-inv')).slice(0,9),['كود البيع','مبيعات/مرتجعات','التاريخ','الوقت','قيمة البيع','الخصم','بعد الخصم','المدفوع','الباقي']);
    await page.fill('#ccQ','عميل');await page.waitForSelector('#ccHits:not(.hidden) button');
    await page.press('#ccQ','Enter');
    await page.waitForSelector('#ccRows tr[data-k]');
    assert.deepEqual(last('customer_unsettled').body,{p_customer:5});
    // «اسم المشترك» (موظف الشركة على الفاتورة، «عملاء تابعون»)
    assert.equal((await heads(page,'.cs-inv'))[9],'اسم المشترك');
    assert.equal(await page.textContent('#ccRows tr[data-k="sale:21"] td:nth-child(10)'),'موظف تجربة · 501');
    assert.equal(await page.textContent('#ccRows tr[data-k="sale:22"] td:nth-child(10)'),'');
    assert.match(await page.textContent('#ccWho'),/عميل تجربة\s*كود 77[\s\S]*المديونية 250\.00 · فواتير لسه: 2/);
    assert.equal(await page.textContent('#ccOpen'),'250.00');
    assert.equal(await focused(page),'ccDisc');
    await page.waitForFunction(()=>document.querySelector('#ccAcc').value==='7');
    await page.click('#ccAll');
    assert.equal(await page.textContent('#ccVal'),'250.00');assert.equal(await page.inputValue('#ccPaid'),'250');
    await page.fill('#ccDisc','10');
    assert.equal(await page.textContent('#ccNet'),'240.00');assert.equal(await page.inputValue('#ccPaid'),'240');
    assert.equal(await page.textContent('#ccBal'),'300.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-collect-1366.png')});
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/^متأكد من أنهاء هذه العملية؟ تصفية «عميل تجربة»: مدفوع 240\.00 في «درج تجربة»، وخصم 10\.00، و2 فاتورة تتعلّم متحصّلة/);
    await page.keyboard.press('KeyY');
    await msg(page,/^تمت الاضافة بنجاح · اتسجل RC-2031-000002: اتحصّل 240\.00 من «عميل تجربة» · خصم 10\.00 · 2 فاتورة اتعلّمت متحصّلة · المديونية دلوقتي 0\.00/);
    const cc=last('collect_customer').body.p;
    assert.deepEqual({c:cc.customer_id,a:cc.amount,d:cc.discount,acc:cc.account_id,n:cc.settle.length},{c:5,a:240,d:10,acc:7,n:2});
    // زرار فارما فلاي: «كشف حساب لـ …» (كل الفواتير من الأقدم، ومسددة ولا لأ) و«خروج» بيرجع للعميل نفسه
    await page.click('[data-act="stmt"]');
    await page.waitForSelector('.rg-table tbody td');
    assert.match(await title(page),/كشف حساب لـ عميل تجربة/);
    assert.deepEqual(await heads(page,'.rg-table'),['كود البيع','التاريخ','الوقت','مبيعات/مرتجعات','مسددة','قيمة البيع','الخصم','المدفوع','الباقى']);
    assert.deepEqual(await page.$$eval('.rg-table tbody tr',t=>t.map(r=>[r.cells[0].textContent.trim(),r.cells[3].textContent.trim(),r.cells[4].textContent.trim()])),
      [['T-0','مبيعات','مسددة'],['T-1','مبيعات','غير مسددة'],['R-1','مرتجعات','غير مسددة']]);
    assert.deepEqual(last('customer_tickets').body,{p_customer:5});
    await page.click('[data-g="back"]');
    await page.waitForSelector('#ccRows tr[data-k]');
    assert.match(await page.textContent('#ccWho'),/عميل تجربة/,'رجع على نفس العميل');
    await page.click('[data-act="discs"]');
    await page.waitForSelector('.rg-table tbody td');
    assert.match(await title(page),/تقرير المبالغ المخصومة من عميل تجربة/);
    assert.deepEqual(await heads(page,'.rg-table'),['التاريخ','الوقت','المبلغ','اسم العميل','المستخدم','البيان']);
    assert.match(await page.textContent('.rg-table tbody'),/13:15\s*5\.00\s*عميل تجربة\s*مالك تجربة\s*خصم تصفية ST-2031-000001/);
    await page.click('[data-g="back"]');
    await page.waitForSelector('#ccRows tr[data-k]');
    // «فتح الفاتورة» من غير ما يدوس على فاتورة: رسالة؛ بعد ما يدوس: «متابعة المبيعات» على رقمها ويومها
    await page.click('[data-act="inv"]');await msg(page,/دوس على الفاتورة الأول/);
    const n0=db.calls.filter(c=>c.fn==='customer_unsettled').length;
    await page.click('[data-act="refresh"]');
    for(let i=0;i<50&&db.calls.filter(c=>c.fn==='customer_unsettled').length===n0;i++)await page.waitForTimeout(50);
    await page.waitForFunction(()=>document.querySelectorAll('#ccRows tr[data-k]').length===2);
    assert.equal(db.calls.filter(c=>c.fn==='customer_unsettled').length,n0+1,'Refresh بيجيب الفواتير تاني');
    await page.click('[data-act="change"]');
    assert.equal(await page.inputValue('#ccQ'),'');assert.equal(await page.$$eval('#ccRows tr',r=>r.length),0,'تغيير العميل بيفضّي الشاشة');
    assert.equal(await focused(page),'ccQ');
    await page.fill('#ccQ','عميل');await page.waitForSelector('#ccHits:not(.hidden) button');await page.press('#ccQ','Enter');
    await page.waitForSelector('#ccRows tr[data-k]');
    await page.click('[data-act="pays"]');
    await page.waitForSelector('.sa-pop[data-name="pays"] .cd-rtable');
    assert.equal(await page.$$eval('.sa-pop[data-name="pays"] tbody tr',r=>r.length),1,'المدفوعات بس');
    assert.match(await page.textContent('.sa-pop[data-name="pays"] tbody'),/تحصيل\s*40\.00\s*150\.00/);
    await page.keyboard.press('Escape');
    await page.click('[data-act="sales"]');
    await page.waitForFunction(()=>document.querySelector('.ag-win').getAttribute('data-kind')==='salesfollow');
    assert.equal(await page.inputValue('#sfCust'),'عميل تجربة','«متابعة المبيعات» على العميل');
    await menu(page,'4.4');await page.fill('#ccQ','عميل');await page.waitForSelector('#ccHits:not(.hidden) button');await page.press('#ccQ','Enter');
    await page.waitForSelector('#ccRows tr[data-k]');
    // حساب العميل بطيء، زي المورد: عميل تاني، والمبلغ اتكتب قبل ما فواتيره توصل
    await page.fill('#ccPaid','70');
    open=db.hold('customer_unsettled');
    await page.fill('#ccQ','تاني');await page.waitForSelector('#ccHits:not(.hidden) button');await page.press('#ccQ','Enter');
    assert.equal(await focused(page),'ccDisc');assert.equal(await page.inputValue('#ccPaid'),'','مبلغ العميل الأول مابيفضلش');
    await page.keyboard.press('Enter');assert.equal(await focused(page),'ccPaid');await page.keyboard.type('30');
    await page.click('[data-act="save"]');await msg(page,/بجيب حساب العميل/);assert.equal(await page.$('.sa-pop'),null);
    await page.focus('#ccPaid');open();await page.waitForSelector('#ccRows tr[data-k]');
    assert.deepEqual([await focused(page),await page.inputValue('#ccPaid'),await page.inputValue('#ccDisc')],['ccPaid','30','0']);
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/تصفية «عميل تاني تجربة»: مدفوع 30\.00/);
    await page.keyboard.press('KeyY');await msg(page,/اتحصّل 30\.00 من «عميل تاني تجربة»/);
    const c2=last('collect_customer').body.p;assert.deepEqual([c2.customer_id,c2.amount,c2.discount],[6,30,0]);
    assert.equal(await focused(page),'ccQ','العميل اللي بعده على طول');
    // والبحث نفسه بطيء: Enter قبل النتيجة، والمبلغ اتكتب بالماوس في «المدفوع»
    open=db.hold('customer_unsettled');
    await page.fill('#ccQ','عميل');await page.press('#ccQ','Enter');await page.focus('#ccPaid');await page.keyboard.type('45');
    await page.waitForFunction(()=>/عميل تجربة/.test(document.querySelector('#ccWho').textContent));open();
    await page.waitForFunction(()=>/المديونية/.test(document.querySelector('#ccWho').textContent)&&/عميل تجربة/.test(document.querySelector('#ccWho').textContent));
    assert.deepEqual([await focused(page),await page.inputValue('#ccPaid'),await page.inputValue('#ccDisc')],['ccPaid','45','0']);
    await page.fill('#ccPaid','');
    await page.click('#ccRows tr[data-k="sale:21"]');
    await page.waitForSelector('#ccRows tr.cur[data-k="sale:21"]');
    await page.click('[data-act="inv"]');
    await page.waitForFunction(()=>document.querySelector('.ag-win').getAttribute('data-kind')==='salesfollow');
    assert.equal(await page.inputValue('#sfNo'),'T-1','«فتح الفاتورة» على رقمها');
    const sf=last('sales_follow').body.p;
    assert.deepEqual({q:sf.q,from:sf.from,to:sf.to,c:sf.customer_id},{q:'T-1',from:'2031-01-09',to:'2031-01-10',c:5},'يومها واليوم اللي قبله');

    // ---------------------------------------------------------------- «تعريف مجالات المصروفات و المقبوضات»
    await menu(page,'4.6');
    await page.waitForSelector('#ckRows tr[data-i="1"]');
    assert.deepEqual(await heads(page,'.cs-grid'),['اسم الحساب','النوع','حساب ربح وخسارة']);
    assert.deepEqual(await page.$$eval('#ckRows td:nth-child(2)',t=>t.map(x=>x.textContent)),['حساب دائن (مدفوعات)','حساب مدين (مقبوضات)']);
    assert.deepEqual(await page.$$eval('#ckRows td:nth-child(3)',t=>t.map(x=>x.textContent)),['✓',''],'«حساب ربح وخسارة» على كل بند');
    // زي فارما فلاي: «اسم الحساب» والنوع و«حساب ربح وخسارة» تحت الجدول في نفس الشاشة (من غير شباك)
    assert.equal(await page.textContent('#ckMode'),'بند جديد');assert.equal(await page.isChecked('#ckPnl'),true);
    assert.equal(await page.isVisible('#ckActiveRow'),false,'«شغال» للتعديل بس');
    await page.keyboard.press('Insert');assert.equal(await focused(page),'ckName');
    await page.keyboard.type('نت تجربة');await page.keyboard.press('Enter');
    await msg(page,/اتحفظ «نت تجربة»/);
    assert.deepEqual(last('save_cash_category').body,{p:{name:'نت تجربة',kind:'out',in_pnl:true}},'الجديد عليه «حساب ربح وخسارة»');
    assert.equal(await page.inputValue('#ckName'),'','بعد الحفظ الخانات بتفضى لبند جديد');assert.equal(await page.$('.sa-pop'),null);
    await page.click('#ckRows tr[data-i="0"]');await page.keyboard.press('Enter');
    assert.equal(await focused(page),'ckName');assert.equal(await page.inputValue('#ckName'),'كهربا تجربة');
    assert.equal(await page.textContent('#ckMode'),'تعديل: كهربا تجربة');
    assert.equal(await page.isChecked('.ck-kinds input[value="out"]'),true);
    assert.equal(await page.isChecked('#ckPnl'),true);assert.equal(await page.isChecked('#ckActive'),true);
    await page.uncheck('#ckPnl');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-cats-pnl-1366.png')});
    await page.click('[data-act="save"]');
    await msg(page,/اتحفظ «كهربا تجربة»/);
    assert.deepEqual(last('save_cash_category').body,{p:{name:'كهربا تجربة',kind:'out',in_pnl:false,id:1,active:true}},'شيل العلامة');
    await page.click('[data-act="moves"]');
    await page.waitForSelector('.sa-pop[data-name="cmoves"] .cd-rtable');
    assert.match(await page.textContent('.sa-pop .cs-out'),/1 حركة · الإجمالي 400\.00/);
    await page.keyboard.press('Escape');

    // ---------------------------------------------------------------- «تحويل نقدية بين الحسابات»: تخصم من · القيمة · تضاف الى
    await menu(page,'4.7');
    await page.waitForFunction(()=>document.querySelector('#ctTo').value==='8');
    assert.equal(await page.$eval('#ctFrom',b=>b.value),'7');assert.equal(await page.textContent('#ctFromName'),'درج تجربة');
    assert.equal(await page.$('#ctNote'),null,'من غير ملاحظات زي فارما فلاي');
    assert.equal(await focused(page),'ctFrom');
    // Enter على «..» بيفتح «اختيار الحساب»، وEnter فيه بياخد الحساب ويروح للخانة اللي بعده
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="acc"]');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});
    assert.equal(await focused(page),'ctAmount');
    await page.waitForTimeout(80);await page.keyboard.type('100');await page.keyboard.press('Enter');assert.equal(await focused(page),'ctTo');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="acc"]');
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] tr.sel td:nth-child(2)'),'خزنة تجربة');
    await page.keyboard.press('Enter');   // زي فارما فلاي: بيتحفظ على طول، من غير سؤال قبل الحفظ
    await msg(page,/اتسجل CT-2031-000001/);
    assert.equal(last('post_cash_transfer').body.p.from_account,7);assert.equal(last('post_cash_transfer').body.p.to_account,8);
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'تمت العملية هل تريد اجراء تحويل لمبلغ آخر؟');
    // أكتر من رصيد الحساب: زي فارما فلاي بيتحوّل، بعد سؤال إن الرصيد هيبقى بالسالب. «لا» مابتحوّلش، ونفس الـuuid بيفضل
    await page.keyboard.press('KeyY');assert.equal(await focused(page),'ctAmount');await page.waitForTimeout(80);await page.keyboard.type('9000');
    const nT=db.calls.filter(x=>x.fn==='post_cash_transfer').length;await page.click('[data-act="save"]');
    await page.waitForFunction(()=>/بالسالب/.test((document.querySelector('.sa-pop[data-name="ask"] .sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyN');await page.waitForSelector('.sa-pop',{state:'detached'});assert.equal(await page.inputValue('#ctAmount'),'9000');
    assert.equal(db.calls.filter(x=>x.fn==='post_cash_transfer').length,nT+1);assert.equal(last('post_cash_transfer').body.p.below,false);const uT=last('post_cash_transfer').body.p.client_uuid;
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    // أرقام بسرعة الاسكانر وEnter على السؤال: باركود، مابيتحوّلش. نفس الأرقام وبعدها دوسة ماوس: إيد، و«نعم» بتمشي (وقع في فحص GitHub 2026-12-25)
    const fast=mouse=>page.evaluate(m=>{const k=(key,code)=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true}));for(const d of '9000')k(d,'Digit'+d);if(m)document.activeElement.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return k('Enter','Enter')},mouse);   // true = Enter وصلت للسؤال
    const nF=db.calls.filter(x=>x.fn==='post_cash_transfer').length;assert.equal(await fast(false),false);
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/ده باركود/);assert.equal(db.calls.filter(x=>x.fn==='post_cash_transfer').length,nF);assert.equal(await fast(true),true);await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/تمت العملية/.test((document.querySelector('.sa-pop[data-name="ask"] .sa-qtext')||{}).textContent||''));
    assert.equal(last('post_cash_transfer').body.p.below,true);assert.equal(last('post_cash_transfer').body.p.client_uuid,uT,'نفس العملية');
    await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>!document.querySelector('.ag-win[data-kind="cash-transfer"]'));

    // ---------------------------------------------------------------- «نتيجة الشيكات الشهرية»
    await menu(page,'4.8');
    assert.equal(await kind(page),'cash-checks');assert.match(await title(page),/نتيجة الشيكات الشهرية/);
    assert.deepEqual(await page.$$eval('.cs-calh',t=>t.map(x=>x.textContent)),['السبت','الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة']);
    const y=new Date().getFullYear();
    await page.selectOption('#chkM','2');                                   // مارس السنة دي
    const lead=(new Date(y,2,1).getDay()+1)%7;
    assert.equal(await page.$$eval('.cs-day.off',d=>d.length),lead,'الأيام الفاضية قبل أول الشهر (السبت أول الأسبوع)');
    assert.equal(await page.$$eval('.cs-day:not(.off)',d=>d.length),31);
    assert.equal(await page.textContent('#chkSum'),'0.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-checks-1366.png')});

    // ---------------------------------------------------------------- «حسابات الأموال»
    await menu(page,'4.9');
    await page.waitForSelector('#caRows tr[data-i="1"]');
    assert.match(await title(page),/حسابات الأموال/);
    assert.deepEqual(await heads(page,'.cs-grid'),['اسم الحساب','الرصيد']);
    assert.deepEqual(await page.$$eval('.cd-tabs [data-tab]',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['الكاش داخل المنشأة F2','البنوك F3']);
    assert.match(await page.textContent('#caRows tr[data-i="0"]'),/درج الكاش/);
    assert.equal(await page.textContent('#caSum'),'5,300.00');
    await page.keyboard.press('F3');
    assert.equal(await page.$$eval('#caRows tr[data-i]',r=>r.length),1);
    await page.keyboard.press('F2');
    assert.equal(await page.$$eval('#caRows tr[data-i]',r=>r.length),2);
    await page.keyboard.press('F3');
    await page.focus('.cd-tabs [data-tab="cash"]');   // المؤشر على زرار التبويب (ده اللي كان بيحصل): Enter لازم يفتح «الحركة» برضه
    await page.keyboard.press('Enter');   // حتى لو المؤشر على زرار التبويب: Enter = «الحركة» (2026-12-15)
    await page.waitForSelector('.sa-pop[data-name="askn"]');
    assert.match(await page.textContent('.sa-pop'),/ادخل عدد العمليات المراد متابعتها/);
    assert.equal(await page.inputValue('.sa-pop [data-n]'),'1000');
    await page.waitForTimeout(80);await page.keyboard.type('50');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="amoves"] .cd-rtable tbody tr');
    assert.deepEqual(last('account_moves_last').body,{p:{account_id:9,n:50}});
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'حركة العمليات على حساب بنك تجربة');
    assert.match(await page.textContent('.sa-pop .sa-in'),/Showing 2 out of 7/);
    assert.deepEqual(await heads(page,'.sa-pop .cs-moves'),['التاريخ','الوقت','القيمة','العميل / المورد','العملية','بيان الحركة','المستخدم']);
    assert.deepEqual(await page.$$eval('.sa-pop .cs-moves tbody tr:first-child td',t=>t.map(x=>x.textContent)),
      ['03/01/2031','09:30:00','-500.00','مورد تجربة','مدفوعات نقدية - سداد مشتريات','إيصال تجربة','مالك تجربة'],'الأحدث الأول');
    assert.equal(await page.textContent('.sa-pop .cs-moves tbody tr:nth-child(2) td:nth-child(5)'),'تحويل نقدية بين الحسابات - ايداع','اسم التحويل زي فارما فلاي');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-accounts-1366.png')});
    await page.keyboard.press('Escape');
    await page.keyboard.press('Insert');
    await page.waitForSelector('.sa-pop[data-name="acc"] [data-open]');
    assert.equal(await page.isChecked('.sa-pop input[name="caKind"][value="bank"]'),true,'النوع من التاب اللي مفتوح');
    await page.keyboard.type('بنك جديد');await page.fill('.sa-pop [data-open]','');
    await page.click('.sa-pop [data-ok]');
    assert.equal(await page.textContent('.sa-pop .sa-err'),'يجب ادخال الرصيد الأفتتاحى للحساب');
    await page.fill('.sa-pop [data-open]','250');
    await page.click('.sa-pop [data-ok]');
    await msg(page,/اتحفظ الحساب «بنك جديد»/);
    assert.deepEqual(last('save_cash_account').body,{p:{name:'بنك جديد',tab:'bank',opening:250}});
    // «تعديل الحساب» بيغيّر الرصيد الأفتتاحي كمان (زي فارما فلاي): الفرق بيتأكد الأول، ومن غير تغيير مابيتبعتش
    await page.click('[data-act="edit"]');
    await page.waitForSelector('.sa-pop[data-name="acc"] [data-open]');
    assert.equal(await page.inputValue('.sa-pop [data-open]'),'1000.00');
    assert.match(await page.textContent('.sa-pop .ca-openhint'),/بيتسجل في «الحركة» باسمك/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-account-opening-1366.png')});
    await page.fill('.sa-pop [data-open]','1500');
    await page.click('.sa-pop [data-ok]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),'تعديل الرصيد الأفتتاحي لـ «بنك تجربة» من 1,000.00 لـ 1,500.00؟ رصيد الحساب هيتغيّر بزيادة 500.00');
    await page.keyboard.press('KeyY');
    await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});await msg(page,/اتحفظ الحساب «بنك تجربة»/);
    assert.deepEqual(last('save_cash_account').body,{p:{name:'بنك تجربة',tab:'bank',id:9,active:true,opening:1500}});
    await page.click('[data-act="edit"]');
    await page.waitForSelector('.sa-pop[data-name="acc"] [data-open]');
    await page.click('.sa-pop [data-ok]');
    await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});
    assert.deepEqual(last('save_cash_account').body,{p:{name:'بنك تجربة',tab:'bank',id:9,active:true}},'الأفتتاحي ماتغيّرش: مابيتبعتش');
    // درج الكاش: الخانة مقفولة
    await page.keyboard.press('F2');await page.click('#caRows tr[data-i="0"]');await page.click('[data-act="edit"]');
    await page.waitForSelector('.sa-pop[data-name="acc"] [data-open]');
    assert.equal(await page.isDisabled('.sa-pop [data-open]'),true);
    assert.match(await page.textContent('.sa-pop .ca-openhint'),/تسليم خزينة النقدية/);
    await page.keyboard.press('Escape');

    // ---------------------------------------------------------------- «حساب المكسب والخسارة» (Shift+Ctrl+F8)
    await page.keyboard.press('Control+Shift+F8');
    assert.equal(await kind(page),'pnl');
    // زي فارما فلاي: من أول الفترة المالية لحد دلوقتي، وبيحسب على طول من غير «احسب»
    await page.waitForSelector('.pl-result strong');
    assert.equal(await page.textContent('.pl-result strong'),'3,650.00');
    assert.equal(await page.inputValue('#plFrom'),'2031-01-01');assert.equal(await page.inputValue('#plFromT'),'00:09');
    assert.equal(await page.textContent('#plPeriod'),'من أول الفترة المالية 01/01/2031');
    assert.deepEqual([last('report_pnl').body.p.from,last('report_pnl').body.p.from_time],['2031-01-01','00:09']);
    assert.match(await page.textContent('.pl-title'),/تقرير الأرباح والخسائر من 01\/01\/2031 00:09 - \d\d\/\d\d\/\d{4} 23:59/);
    assert.match(await page.textContent('.pl-off'),/بنود مش داخلة في الحساب \(موقوفة أو من غير «حساب ربح وخسارة» في «تعريف المجالات»\): 1/);
    assert.match(await page.textContent('.pl-title'),/آخر فاتورة شرا \(قانون التكلفة\)/);
    assert.deepEqual(await heads(page,'.pl-sales'),['نوع البيع','القيمة','الخصم','الصافى','الخصم %','نوع البيع %']);
    assert.match(await page.textContent('.pl-sales'),/أجلة\s*600\.00[\s\S]*المجموع\s*12,100\.00/);
    const out=await page.textContent('#plOut');
    ['مشتريات غير مسددة','مشتريات مسددة نقدى او بشيك','خصم اضافى','قيمة المخزون عند بداية الفترة','قيمة المخزون عند نهاية الفترة','فرق المخزون',
      'مجموع المصروفات','مجموع الايرادات','الدخل','سحب او تمويل من صاحب المنشأة'].forEach(w=>assert.ok(out.includes(w),'في التقرير: '+w));
    assert.equal(await page.isHidden('.pl-ownrows'),true);
    await page.click('[data-act="owner"]');
    assert.match(await page.textContent('.pl-ownrows'),/سحب تجربة/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-pnl-1366.png'),fullPage:true});
    await page.check('input[name="plBasis"][value="batch"]');await page.click('[data-act="run"]');
    await page.waitForFunction(()=>document.querySelector('.pl-result strong').textContent==='3,150.00');
    assert.equal(last('report_pnl').body.p.basis,'batch');
    assert.match(await page.textContent('.pl-title'),/متوسط تكلفة التشغيلات/);

    // ---------------------------------------------------------------- الموبايل 412
    const ctxM=await newCtx(412,860),pm=front(await ctxM.newPage());pm.on('pageerror',e=>errs.push(e.message));
    await login(pm,'taher','test-pass-1');
    await pm.keyboard.press('Control+KeyD');await pm.waitForFunction(()=>document.querySelector('#chDrawer').textContent==='درج تجربة');
    await pm.fill('#chCounted','1250');
    await noSideScroll(pm,'الجرد');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-handover-412.png'),fullPage:true});
    // الموبايل شاشة واحدة: فتح شاشة تانية وفيه عدّ مكتوب بيسأل الأول، و«لا» = العد زي ما هو
    await pm.keyboard.press('Control+KeyF');await pm.waitForSelector('.sa-pop[data-name="ask"]');assert.equal(await pm.textContent('.sa-qtext'),'متأكد من الخروج وعدم الحفظ؟');
    await pm.keyboard.press('KeyN');await pm.waitForFunction(()=>!document.querySelector('.sa-pop'));assert.equal(await pm.inputValue('#chCounted'),'1250');
    await pm.keyboard.press('Control+KeyF');await pm.waitForSelector('.sa-pop[data-name="ask"]');await pm.keyboard.press('KeyY');await pm.waitForSelector('.sa-pop[data-name="count"] [data-n]');await pm.keyboard.press('Escape');await pm.waitForSelector('#cfRows tr[data-i="1"]');
    await noSideScroll(pm,'المتابعة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-follow-412.png'),fullPage:true});
    await menu(pm,'4.2');await pm.fill('#cpQ','مورد');await pm.waitForSelector('#cpHits:not(.hidden) button');await pm.press('#cpQ','Enter');
    await pm.waitForSelector('#cpRows tr[data-k]');await pm.click('#cpAll');
    await noSideScroll(pm,'تصفية مشتريات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-supplier-412.png'),fullPage:true});
    await pm.click('#cpRows tr[data-k="purchase:11"]');await pm.click('[data-act="val"]');await pm.waitForSelector('.sa-pop[data-name="pval"] [data-val]');
    assert.equal(await pm.inputValue('.sa-pop[data-name="pval"] [data-val]'),'1000.00');
    await noSideScroll(pm,'لتغيير قيمة الفاتورة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-supplier-val-412.png')});
    await pm.keyboard.press('Escape');await pm.waitForFunction(()=>!document.querySelector('.sa-pop'));
    // فيه فواتير متعلّمة لسه ماتحفظتش: القايمة بتسأل «متأكد من الخروج وعدم الحفظ؟» الأول (زي ×)، و«نعم» بيكمّل للشاشة التانية
    await menu(pm,'4.4');await pm.waitForSelector('.sa-pop[data-name="ask"]');assert.equal(await pm.textContent('.sa-qtext'),'متأكد من الخروج وعدم الحفظ؟');
    await pm.keyboard.press('KeyY');await pm.fill('#ccQ','عميل');await pm.waitForSelector('#ccHits:not(.hidden) button');await pm.press('#ccQ','Enter');
    await pm.waitForSelector('#ccRows tr[data-k]');await pm.click('#ccAll');
    await noSideScroll(pm,'تصفية مبيعات أجلة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-collect-412.png'),fullPage:true});
    // والتحصيل زيه (2026-12-21): فواتير متعلّمة لسه ماتحصّلتش = نفس السؤال
    await menu(pm,'4.8');await pm.waitForSelector('.sa-pop[data-name="ask"]');await pm.keyboard.press('KeyY');await noSideScroll(pm,'الشيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-checks-412.png'),fullPage:true});
    await menu(pm,'4.9');await pm.waitForSelector('#caRows tr[data-i="1"]');await noSideScroll(pm,'حسابات الأموال');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-accounts-412.png'),fullPage:true});
    await menu(pm,'6.6');await pm.click('[data-act="run"]');await pm.waitForSelector('.pl-result strong');
    await noSideScroll(pm,'المكسب والخسارة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-pnl-412.png'),fullPage:true});
    await ctxM.close();

    // ---------------------------------------------------------------- الكاشير: يجرد ويحصّل، مايشوفش المتوقع ولا الخصم ولا رصيد الدرج
    const ctxC=await newCtx(),pc=front(await ctxC.newPage());pc.on('pageerror',e=>errs.push(e.message));
    await login(pc,'cash','test-pass-2');
    await pc.keyboard.press('Control+KeyD');await pc.waitForFunction(()=>document.querySelector('#chDrawer').textContent==='درج تجربة');
    await pc.fill('#chCounted','1200');
    assert.doesNotMatch(await pc.textContent('#chLine'),/المتوقع|عجز|زيادة/,'الكاشير مابيشوفش المتوقع');
    await pc.press('#chCounted','Enter');
    await pc.waitForSelector('.sa-pop[data-name="ask"]');
    assert.doesNotMatch(await pc.textContent('.sa-qtext'),/المتوقع|عجز|زيادة/,'ولا في سؤال الجرد');
    await pc.keyboard.press('KeyY');
    await pc.waitForFunction(()=>/اتقفلت الوردية 42/.test(document.querySelector('#csMsg').textContent));
    assert.doesNotMatch(await pc.textContent('#csMsg'),/المتوقع|عجز|زيادة/,'ولا النتيجة بعد الجرد');
    await pc.keyboard.press('Control+KeyF');
    assert.match(await pc.textContent('.ag-soon-h'),/للمالك والمدير/);
    await menu(pc,'4.4');
    await pc.waitForFunction(()=>document.querySelector('#ccDrawer').textContent==='درج تجربة');
    assert.equal(await pc.isDisabled('#ccDisc'),true,'الخصم للمالك والمدير بس');
    assert.equal(await pc.isDisabled('[data-act="pays"]'),true);
    for(const a of ['stmt','inv','discs'])assert.equal(await pc.isDisabled('[data-act="'+a+'"]'),true,a+' مش للكاشير');
    assert.equal(await pc.isDisabled('[data-act="change"]'),false);
    await pc.fill('#ccQ','عميل');await pc.waitForSelector('#ccHits:not(.hidden) button');
    await pc.press('#ccQ','Enter');
    await pc.waitForSelector('#ccRows tr[data-k]');
    assert.equal(await pc.evaluate(()=>document.activeElement.id),'ccPaid');
    await pc.click('#ccRows tr[data-k="sale:21"]');
    assert.equal(await pc.textContent('#ccVal'),'150.00');assert.equal(await pc.inputValue('#ccPaid'),'150');
    assert.equal(await pc.textContent('#ccBal'),'—','رصيد الدرج مش للكاشير');
    await pc.focus('#ccPaid');await pc.keyboard.press('Enter');await pc.keyboard.press('Enter');await pc.keyboard.press('Enter');
    await pc.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await pc.textContent('.sa-qtext'),/تصفية «عميل تجربة»: مدفوع 150\.00، و1 فاتورة تتعلّم متحصّلة؟/);
    await pc.keyboard.press('KeyY');
    await pc.waitForFunction(()=>/اتسجل RC-2031-000002/.test(document.querySelector('#csMsg').textContent));
    const cp=last('collect_customer');
    assert.equal(cp.who,'cash');
    assert.deepEqual({a:cp.body.p.amount,d:cp.body.p.discount,acc:cp.body.p.account_id,s:cp.body.p.settle},{a:150,d:0,acc:7,s:[{doc_type:'sale',doc_id:21}]});
    await menu(pc,'6.6');
    assert.match(await pc.textContent('.ag-soon-h'),/للمالك والمدير/);
    await ctxC.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('agza-cash OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
