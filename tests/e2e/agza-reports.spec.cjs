// «أجزا» (2026-12-07): قايمة «تقارير». الدفتر (/rest/v1) مزيّف بأرقام وأسامي مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: اختصارات فارما فلاي، الاختيارات اللي بتتبعت، شاشة النتيجة (فلتر، احتواء الخلية، حذف العمود، الاجمالى، تجميع، صفحات،
// بحث، اكسل، طباعة، «خروج» بيرجع لنفس الاختيارات)، المقارنة بالشهور، الصلاحيات، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const sale=(no,kind,type,customer,total,discount,paid,remaining)=>({no,kind,type,customer_code:customer?'7':null,customer,day:'2031-01-15',time:'10:0'+(no%10),total,discount,paid,remaining,by:'كاشير تجربة'});
function fakeBooks(){
  const db={calls:[]};
  async function handle(route){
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
    if(p==='/v_customer_pick')return json(200,[{id:7,name:'عميل تجربة',phone:null}]);
    if(p==='/suppliers'&&db.slow)await new Promise(r=>setTimeout(r,db.slow));
    if(p==='/suppliers')return json(200,[{id:3,name:'مورد تجربة'}]);
    if(p==='/rpc/cat_list')return json(200,[{id:11,no:1,name:'أقراص',active:true,items:4},{id:12,no:2,name:'قديمة',active:false,items:0}]);
    if(!p.startsWith('/rpc/report_'))return json(404,{message:'not here: '+p});
    db.calls.push([p.slice(12),body]);
    const q=body.p||body;
    const rows={
      sales:[sale(101,'مبيعات','نقدية',null,363,3,360,0),sale(102,'مبيعات','آجلة','عميل تجربة',49,0,0,49),sale(103,'مبيعات','نقدية',null,1200.5,0.5,1200,0),sale(104,'مرتجعات','نقدية',null,-20,0,-20,0)],
      purchases:[{no:'T-9',day:'2031-01-14',kind:'مشتريات',supplier:'مورد تجربة',total:500.25,settled:'غير مسددة',by:'مالك تجربة'}],
      expiry:[{code:5,name:'DEMO TAB',name_ar:null,price:30,expiry:'2031-02-28',packs:2,units:1,value:70,supplier:'مورد تجربة',category:'أقراص',store:'الرئيسى',alert_expiry:'2030-12-28'}],
      items:Array.from({length:1203},(_,i)=>[i+1,'DEMO ITEM '+(i+1),null,10,'مورد تجربة',5,1,false,'أدوية',i%3===2?null:i%3?'شراب':'أقراص',3,i?0:5,7.5,8,20,true,'6220000000017']),
      moves:[{code:5,name:'DEMO TAB',day:'2031-01-15',time:'09:00',packs:-1,units:0,price:30,total:-30,expiry:'2031-02-28',op:'تعديل المخزون - نقصان',balance_packs:4,balance_units:2,store_packs:3,store_units:0,party:null,seller:'صيدلي',store:'الرئيسى'}],
      stock:[{code:5,name:'DEMO TAB',price:30,packs:4,units:2,value:140,cost:90,profit:50,margin:35.71,supplier:'مورد تجربة',category:'أقراص',last_supplier:'مخزن تجربة',store:'الرئيسى'}],
      unsold:[{code:6,name:'DEMO SYRUP',price:50,packs:1,units:0,value:50,cost:40,avg_cost:38.5,last_supplier:'مخزن تجربة',supplier:'مورد تجربة',category:'شراب',main_category:'أدوية'}],
      profit:[{no:101,kind:'مبيعات',day:'2031-01-15',time:'10:01',total:360,cost:270,profit:90}],
      stock_print:Array.from({length:5},(_,i)=>['DEMO ITEM WITH A VERY LONG NAME '+(i+1),10+i]),
      stock_period:[{code:5,name:'DEMO TAB',price:30,open:4,purchases:2,sales:1.5,other:-0.5,close:4}],
      money:[{day:'2031-01-15',time:'10:01',head:'استلام من عميل',party:'عميل تجربة',note:null,in:360,out:0,account:'الدرج',by:null}]
    };
    const kind=p.slice(12);
    if(kind==='stock_at')return json(200,{day:q.day,time:q.time,rows:q.day==='2001-01-01'?[]:rows.stock});
    if(kind==='chart'){const days=q.mode==='month',n=days?15:q.mode==='24'?24:q.mode==='year'?1:12;
      return json(200,{mode:q.mode,year:Number(q.year)||2031,month:Number(q.month)||1,first_year:2029,points:Array.from({length:n},(_,i)=>({
        start:days?'2031-01-'+String(i+1).padStart(2,'0'):new Date(Date.UTC(2031,i-n+1,1)).toISOString().slice(0,10),total:(i+1)*3000,days:days?1:30,avg:days?(i+1)*3000:(i+1)*100}))})}
    if(kind==='ratio')return json(200,{year:q.p_year||2031,first_year:2029,months:Array.from({length:12},(_,i)=>({m:i+1,sales:i?0:1000,purchases:i?0:800}))});
    if(kind==='expiry')return json(200,{before:q.p_before,rows:rows.expiry});
    if(kind==='expiry_risk')return json(200,{year:q.year,all:q.all,today:'2031-01-15',days:90,rows:[{code:5,name:'DEMO TAB',price:30,balance:36,expiry:'2031-02-15',near:31,expected:3,to_sell:28,value:840},
      {code:6,name:'DEMO SYRUP',price:40,balance:4,expiry:'2031-03-16',near:4,expected:0,to_sell:4,value:160}].concat(q.all?[{code:7,name:'DEMO FAST',price:5,balance:32,expiry:'2031-02-14',near:32,expected:90,to_sell:0,value:0}]:[])});
    // المشتريات «بالأصناف» و«مجمعة للاصناف» زي فارما فلاي
    if(kind==='purchases'&&q.by==='item')return json(200,{from:q.from,to:q.to,rows:[{no:'T-9',day:'2031-01-14',kind:'مشتريات',supplier:'مورد تجربة',code:5,name:'DEMO TAB',
      packs:2,units:1,bonus:1,price:30,unit_cost:20,total:50,sale_value:90,profit:44.44,balance_packs:4,balance_units:2,expiry:'2031-02-28'}]});
    if(kind==='purchases'&&q.by==='item_sum')return json(200,{from:q.from,to:q.to,rows:[{code:5,name:'DEMO TAB',packs:2,units:1,bonus:1,total:50,sale_value:90,profit:44.44,
      balance_packs:4,balance_units:0,invoices:1}]});
    // «بالخصم الأساسى» في التجربة: صنف تكلفته أعلى من سعر بيعه، وصنف سليم
    if(kind==='stock'&&q.p_method==='card')return json(200,{store:'الرئيسى',rows:[rows.stock[0],Object.assign({},rows.stock[0],{code:6,name:'DEMO LOSS',cost:150})]});
    // F7 = المخزن الافتراضى بس (2026-12-12): الدفتر بيرجّع اسمه
    if(kind==='stock')return json(200,{store:'الرئيسى',rows:rows.stock});
    if(kind==='unsold')return json(200,{days:q.p_days,rows:rows.unsold});
    // أرباح المبيعات «بالأصناف» زي فارما فلاي: بند الفاتورة في السطر
    if(kind==='profit'&&q.by==='item')return json(200,{from:q.from,to:q.to,discount:3.5,rows:[{no:101,kind:'مبيعات',type:'آجلة',customer:'عميل تجربة',day:'2031-01-15',code:5,name:'DEMO TAB',
      price:30,unit_cost:20,packs:1,units:1,total:45,cost:30,profit:15,main_category:'أدوية',category:'أقراص',supplier:'مورد تجربة'}]});
    if(kind==='profit'&&q.by==='item_sum')return json(200,{from:q.from,to:q.to,discount:3.5,basis:q.basis,rows:[{code:5,name:'DEMO TAB',packs:1.5,total:45,cost:30,profit:15}]});
    return json(200,{from:q.from||'2031-01-15',to:q.to||'2031-01-15',discount:3.5,rows:rows[kind]});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo',acceptDownloads:true});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await page.clock.setFixedTime(new Date('2031-01-15T12:00:00+02:00'));
    const count=t=>page.waitForFunction(x=>(document.querySelector('#rgCount')||{}).textContent===x,t);
    const col=i=>page.$$eval(`.rg-table tbody td[data-col="${i}"]`,l=>l.map(x=>x.textContent));
    const heads=()=>page.$$eval('.rg-table thead th',l=>l.map(x=>x.textContent.replace(/ [▲▼]$/,'')));
    const act=a=>page.click(`.rg [data-g="${a}"]`);
    await login(page,'taher','test-pass-1');

    // تقرير المبيعات (Ctrl+F2): الاختيارات الافتراضية
    await page.keyboard.press('Control+F2');
    assert.match(await page.textContent('.ag-win-bar b'),/تقرير المبيعات/);
    assert.equal(await page.inputValue('#rpFrom'),'2031-01-15');
    await page.fill('#rpCust','عمي');await page.click('[data-cust="7"]');
    const go=await page.locator('[data-act="show"]').boundingBox();
    assert.ok(go.y+go.height<=768,'«عرض التقرير» باين على 1366×768');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-form-1366.png')});
    // نصوص فارما فلاي لما مفيش اختيار
    await page.uncheck('#rpSales');await page.uncheck('#rpReturns');await page.click('[data-act="show"]');
    await page.waitForFunction(()=>document.querySelector('#rpMsg').textContent==='لم يتم اختيار نوع التقرير اذا كان مبيعات او مرتجعات');
    await page.check('#rpSales');await page.check('#rpReturns');
    for(const c of ['#rpCash','#rpDeliv','#rpCredit','#rpOpen'])await page.uncheck(c);
    await page.click('[data-act="show"]');
    await page.waitForFunction(()=>document.querySelector('#rpMsg').textContent==='لم يتم اختيار نوع المبيعات');
    for(const c of ['#rpCash','#rpDeliv','#rpCredit','#rpOpen'])await page.check(c);
    assert.equal(db.calls.length,0,'مفيش طلب اتبعت');
    await page.focus('#rpCredit');await page.keyboard.press('Enter');   // Enter في الشاشة = «عرض التقرير»
    await count('Showing 4 out of 4');
    assert.deepEqual(db.calls[0],['sales',{p:{from:'2031-01-15',to:'2031-01-15',from_time:'00:00',to_time:'23:59',cash:true,delivery:true,credit:true,open:true,
      sales:true,returns:true,paid:true,unpaid:true,by:'ticket',customer_id:7}}]);
    assert.equal((await heads())[0],'كود البيع');
    // الجدول من الشمال: أول عمود على الشمال، والزراير على يمين الجدول
    const x=async s=>(await page.locator(s).first().boundingBox()).x;
    assert.ok(await x('.rg-table th[data-col="0"]')<await x('.rg-table th[data-col="1"]'));
    assert.ok(await x('.rg-side')>await x('.rg-table'));
    assert.deepEqual(await col(7),['363.00','49.00','1,200.50','-20.00']);
    assert.equal(await page.$eval('.rg-wrap',w=>w.scrollLeft),0);
    await act('total');
    assert.equal(await page.textContent('.rg-table tfoot td:nth-child(8)'),'1,592.50');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-grid-1366.png')});
    assert.equal(await page.$('.rg [data-g="cats"]'),null,'مفيش عمود تصنيف = مفيش «فئات الأصناف»');

    // احتواء الخلية / عدم احتوائها، والاجمالى بيتغير معاهم
    await act('include');assert.match(await page.textContent('#rpMsg'),/دوس على خلية/);
    await page.click('.rg-table tbody tr:nth-child(2) td[data-col="2"]');await act('include');
    await count('Showing 1 out of 4');assert.equal(await page.textContent('.rg-table tfoot td:nth-child(8)'),'49.00');
    await act('reset');await count('Showing 4 out of 4');assert.equal(await page.$$eval('.rg-table tfoot td',l=>l.length),0);
    await page.click('.rg-table tbody tr:nth-child(2) td[data-col="2"]');await act('exclude');await count('Showing 3 out of 4');
    await act('reset');
    // حذف العمود
    await page.click('.rg-table thead th[data-col="3"]');await act('hide');
    assert.equal((await heads()).includes('كود العميل'),false);
    await act('reset');assert.equal((await heads()).includes('كود العميل'),true);
    // ترتيب بالدوس على راس العمود
    await page.click('.rg-table thead th[data-col="7"]');
    assert.deepEqual(await col(7),['-20.00','49.00','363.00','1,200.50']);
    // فلتر متقدم، و Esc بيقفل الفلتر بس
    await act('filter');await page.keyboard.press('Escape');
    assert.equal(await page.$('.sa-pop'),null);assert.ok(await page.$('.rg'));
    await act('filter');
    assert.deepEqual(await page.$$eval('#rfOp option',o=>o.map(x=>x.textContent)),['يساوى','من … الى','أكبر من','أكبر من أو يساوى','أصغر من','أصغر من أو يساوى','يحتوى على'],'شروط فارما فلاي الست');
    await page.selectOption('#rfCol','total');await page.selectOption('#rfOp','gt');await page.fill('#rfVal','100');await page.keyboard.press('Enter');
    await count('Showing 2 out of 4');
    await act('reset');
    // أكبر من أو يساوى، ومن … الى (القيمتين لازم)، والقيمة لازم من نوع العمود
    await act('filter');await page.selectOption('#rfCol','total');await page.selectOption('#rfOp','ge');await page.fill('#rfVal','363');await page.keyboard.press('Enter');
    await count('Showing 2 out of 4');await act('reset');
    await act('filter');await page.selectOption('#rfCol','total');await page.selectOption('#rfOp','lt');await page.fill('#rfVal','كلام');await page.keyboard.press('Enter');
    assert.equal(await page.textContent('.rf-err'),'يجب ادخال قيمة من نفس نوع العمود المراد المقارنة به');
    await page.selectOption('#rfOp','between');assert.equal(await page.isVisible('#rfVal2'),true);
    await page.fill('#rfVal','0');await page.click('[data-g="filtergo"]');
    assert.equal(await page.textContent('.rf-err'),'Please supply 2 values');
    await page.fill('#rfVal2','400');await page.keyboard.press('Enter');
    await count('Showing 2 out of 4');await act('reset');
    // عمود تاريخ: بالتاريخ زي ما بيتكتب (يوم/شهر/سنة)
    await act('filter');await page.selectOption('#rfCol','day');await page.selectOption('#rfOp','le');await page.fill('#rfVal','14/01/2031');await page.keyboard.press('Enter');
    await count('Showing 0 out of 4');
    assert.equal(await page.textContent('.rg-none'),'لم يثمر البحث عن وجود نتائج');
    await act('reset');
    // تجميع المكرر على «نوعية البيع»
    await page.click('.rg-table tbody tr:nth-child(1) td[data-col="2"]');await act('group');
    await count('Showing 2 out of 2');
    assert.deepEqual(await heads(),['نوعية البيع','عدد السطور','المجموع','الخصم','الضريبة','المدفوع','الباقى']);
    assert.deepEqual(await col(2),['1,543.50','49.00']);
    await act('reset');await count('Showing 4 out of 4');
    // «رسم بيانى» زي فارما فلاي: العمود المختار (أرقام) على السطور، بالأعمدة أو بالخط المنكسر، وطباعة
    await page.click('.rg-table tbody tr:nth-child(1) td[data-col="2"]');await act('graph');
    assert.match(await page.textContent('#rpMsg'),/عمود فيه أرقام/);
    await page.click('.rg-table tbody tr:nth-child(1) td[data-col="7"]');await act('graph');
    await page.waitForSelector('.rg-graph .rc-bar');
    assert.equal(await page.$$eval('.rg-graph .rc-bar',l=>l.length),4,'عمود لكل سطر (والسالب تحت الصفر)');
    assert.equal(await page.$$eval('.rg-graph .rc-zero',l=>l.length),1,'خط الصفر');
    await page.hover('.rg-graph .rc-hit[data-i="2"]');
    await page.waitForFunction(()=>!document.querySelector('.rg-graph .rc-tip').hidden);
    assert.match(await page.textContent('.rg-graph .rc-tip'),/1,200\.50/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-graph-1366.png')});
    await page.check('input[name="rgShape"][value="line"]');
    await page.waitForSelector('.rg-graph .rc-line');
    assert.equal(await page.$$eval('.rg-graph .rc-dot',l=>l.length),4);
    await page.evaluate(()=>{window.__gp=[];window.print=()=>window.__gp.push(!!document.querySelector('.rg-graph.cd-print')&&document.body.classList.contains('cd-printing'))});
    await page.click('.rg-graph [data-g="gprint"]');
    assert.deepEqual(await page.evaluate(()=>window.__gp),[true]);
    await page.keyboard.press('Escape');assert.equal(await page.$('.rg-graph'),null);assert.ok(await page.$('.rg'));
    // بحث في النتيجة
    await page.fill('#rgFind','عميل');await count('Showing 1 out of 4');
    await page.fill('#rgFind','zzqqxx');await count('Showing 0 out of 4');
    assert.equal(await page.textContent('.rg-none'),'لم يثمر البحث عن وجود نتائج','نص فارما فلاي');
    await page.fill('#rgFind','');await count('Showing 4 out of 4');
    // اكسل: ملف .xlsx بينزل
    const [dl]=await Promise.all([page.waitForEvent('download'),act('excel')]);
    assert.match(dl.suggestedFilename(),/^تقرير المبيعات 2031-01-15\.xlsx$/);
    // طباعة
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push([document.body.classList.contains('cd-printing'),document.querySelectorAll('.rg-table tbody tr').length,
      document.body.matches(':has(.rg.cd-print)')])});
    await act('print');
    assert.deepEqual(await page.evaluate(()=>window.__printed),[[true,4,true]]);
    // جدول التقارير بيتطبع على صفحة «agza-report»: ترقيم فارما فلاي «[ Page N of M ]» تحت كل صفحة
    assert.ok(await page.evaluate(()=>[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>/@page agza-report/.test(r.cssText))}catch(e){return false}})));
    // تحذير فارما فلاي لو الجدول أعرض من الورقة، والطباعة بتكمل
    const wide=await page.evaluate(()=>document.querySelector('.rg-table').scrollWidth>1050);
    assert.equal(await page.textContent('#rpMsg'),wide?'عرض التقرير اكبر من عرض ورقة الطباعة':'');
    assert.equal(await page.evaluate(()=>document.body.classList.contains('cd-printing')),false);
    // «خروج»: نفس الاختيارات
    await act('back');await page.waitForSelector('#rpCust');
    assert.equal(await page.inputValue('#rpCust'),'عميل تجربة');
    await page.click('[data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});

    // تقرير الأصناف: من غير اختيارات، وصفحات
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير الأصناف');
    await count('Showing 1203 out of 1203');
    assert.equal(await page.textContent('#rgPage'),'1 of 3');
    assert.equal(await page.$$eval('.rg-table tbody tr',l=>l.length),500);
    // أعمدة فارما فلاي: الخصم والضريبة والتصنيفين والأجزاء والرصيد والتكلفة والباركود؛ «نسبة المكسب» بقانون التكلفة
    assert.deepEqual(await heads(),['كود','اسم الصنف','الاسم التفصيلى','سعر البيع','اسم المورد','الخصم','الخصم الإضافى','القيمة المضافة','التصنيف الرئيسى','التصنيف',
      'عدد الاجزاء','الرصيد','متوسط التكلفة','تكلفة آخر شرا','نسبة المكسب %','له تاريخ صلاحية','الباركود']);
    assert.deepEqual(await Promise.all([7,10,11,13,14,15].map(async i=>(await col(i))[0])),['لا','3','1 : 2','8.00','20.00','نعم']);
    assert.equal((await col(11))[1],'0');
    if(shots)await page.screenshot({path:path.join(shots,'reports-items-1366.png')});
    await act('next');assert.equal((await col(0))[0],'501');
    // «فئات الأصناف» (فارما فلاي CatsSelect): علامات صح قدام فئات النتيجة بعدد سطورها، و«أختيار الكل»؛ النتيجة والعنوان على المعلّم بس
    await act('cats');await page.waitForSelector('.rg-cats');
    assert.deepEqual(await page.$$eval('.rg-cats .rc-list label',l=>l.map(x=>x.textContent)),['أقراص401','شراب401','من غير تصنيف401']);
    assert.equal(await page.isChecked('#rcAll'),true,'الكل متعلّم من الأول');
    await page.uncheck('#rcAll');assert.equal(await page.$$eval('.rg-cats input[name="rcCat"]:checked',l=>l.length),0);
    await page.click('.rg-cats [data-g="catsgo"]');assert.equal(await page.textContent('.rc-err'),'اختار فئة واحدة على الأقل');
    await page.check('.rg-cats input[value="شراب"]');await page.check('.rg-cats input[value="من غير تصنيف"]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-cats-1366.png')});
    await page.keyboard.press('Enter');   // Enter = «موافق»
    await count('Showing 802 out of 1203');assert.equal(await page.textContent('#rgPage'),'1 of 2');
    assert.match(await page.textContent('.rg-sub'),/ · التصنيف: شراب، من غير تصنيف$/,'العنوان (والطباعة) بيقول الفئات');
    assert.deepEqual([(await col(9))[0],(await col(9))[1]],['شراب',''],'أقراص اتشالت');
    await act('cats');assert.equal(await page.isChecked('.rg-cats input[value="أقراص"]'),false,'المعلّم فاضل زي ما هو');assert.equal(await page.isChecked('#rcAll'),false);
    await page.check('#rcAll');await page.click('.rg-cats [data-g="catsgo"]');await count('Showing 1203 out of 1203');
    assert.doesNotMatch(await page.textContent('.rg-sub'),/التصنيف:/,'الكل = من غير فلتر');
    await act('back');await page.waitForSelector('.ag-win',{state:'detached'});

    // الصلاحية (Ctrl+F7)
    // زي فارما فلاي «قبل نهاية» الشهر: ديسمبر داخل، فالدفتر بياخد أول يناير اللي بعده
    await page.keyboard.press('Control+F7');await page.selectOption('#rpYear','2032');await page.selectOption('#rpMonth','12');await page.click('[data-act="show"]');
    await count('Showing 1 out of 1');
    assert.deepEqual(db.calls.at(-1),['expiry',{p_before:'2033-01-01'}]);
    assert.match(await page.textContent('.rg-sub'),/^تقرير انتهاء الصلاحية قبل نهاية \S+ 2032$/);
    assert.equal((await col(4))[0],'2031/02');
    // أعمدة فارما فلاي: التصنيف والمخزن والصلاحية الافتراضية
    assert.deepEqual((await heads()).slice(9),['التصنيف','المخزن','الصلاحية الافتراضية']);assert.deepEqual([(await col(10))[0],(await col(11))[0]],['الرئيسى','2030/12']);

    // لم تباع منذ (Ctrl+F9): الرقم متعلّم عليه عشان تكتب فوقه
    await page.keyboard.press('Control+F9');await page.click('#rpDays');await page.keyboard.type('45');await page.keyboard.press('Enter');
    await count('Showing 1 out of 1');
    assert.deepEqual(db.calls.at(-1),['unsold',{p_days:45}]);
    assert.deepEqual(await heads(),['ID','اسم الصنف','سعر البيع','العبوات','الوحدات','القيمة سعر البيع','القيمة سعر تكلفة','متوسط التكلفة','اخر شراء من','المورد الأساسى','التصنيف','التصنيف الرئيسى']);
    assert.deepEqual([(await col(7))[0],(await col(8))[0]],['38.50','مخزن تجربة']);

    // المخزون (F7)
    await page.keyboard.press('F7');
    // ترتيب اختيارات فارما فلاي: «اخر فواتير» الأول
    assert.deepEqual(await page.$$eval('input[name="rpHow"]',l=>l.map(x=>x.value)),['invoices','card','average']);
    assert.equal(await page.textContent('#rpStore'),'المخزن الافتراضى','F7 من القايمة على المخزن الافتراضى بس');
    // صنف تكلفته أعلى من سعر بيعه: سؤال فارما فلاي قبل النتيجة؛ «لا» = الشاشة زي ما هي
    await page.check('input[name="rpHow"][value="card"]');await page.click('[data-act="show"]');
    await page.waitForSelector('.rp-ask .sa-qtext');
    assert.equal(await page.textContent('.rp-ask .sa-qtext'),'بعض الأصناف سعر تكلفتها أعلى من سعر بيعها هل تود فى الأستمرار؟');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.ask),'yes');
    await page.keyboard.press('KeyN');
    await page.waitForSelector('.rp-ask',{state:'detached'});
    assert.equal(await page.textContent('.ag-win-bar b'),'تقرير المخزون');assert.equal(await page.isDisabled('[data-act="show"]'),false);
    // «نعم» (Enter) = النتيجة
    await page.click('[data-act="show"]');await page.waitForSelector('.rp-ask .sa-qtext');await page.keyboard.press('Enter');
    await count('Showing 2 out of 2');
    assert.match(await page.textContent('.rg-sub'),/^تقرير المخزون بالمنشأة بالخصم الاساسى - /);
    await act('back');await page.waitForSelector('input[name="rpHow"]');
    // «اعرضهم» (أجزا): الأصناف اللي تكلفتها أعلى من سعر بيعها بس، في نفس شاشة النتيجة؛ الشمال من «نعم» = اعرضهم، وS كمان
    await page.click('[data-act="show"]');await page.waitForSelector('.rp-ask [data-ask="list"]');
    assert.match(await page.textContent('.rp-ask [data-ask="list"]'),/^اعرضهم \(1\)/);
    if(process.env.AGZA_SHOTS){await page.screenshot({path:path.join(process.env.AGZA_SHOTS,'reports-stock-ask-1366.png')})}
    await page.keyboard.press('ArrowLeft');assert.equal(await page.evaluate(()=>document.activeElement.dataset.ask),'list');
    await page.keyboard.press('Enter');await count('Showing 1 out of 1');
    assert.deepEqual((await col(1)),['DEMO LOSS']);
    assert.match(await page.textContent('.rg-sub'),/ - الأصناف اللي سعر تكلفتها أعلى من سعر بيعها$/);
    if(process.env.AGZA_SHOTS){await page.screenshot({path:path.join(process.env.AGZA_SHOTS,'reports-stock-loss-1366.png')})}
    await act('back');await page.waitForSelector('input[name="rpHow"]');
    await page.click('[data-act="show"]');await page.waitForSelector('.rp-ask');await page.keyboard.press('KeyS');await count('Showing 1 out of 1');
    await act('back');await page.waitForSelector('input[name="rpHow"]');
    await page.check('input[name="rpHow"][value="invoices"]');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    // F7 من القايمة = المخزن الافتراضى (p_store فاضي)، والعنوان بيقول المخزن
    assert.deepEqual(db.calls.at(-1),['stock',{p_method:'invoices',p_store:null}]);
    assert.match(await page.textContent('.rg-sub'),/^تقرير المخزون بالمنشأة حسب اخر فواتير للمشتريات - \d{2}\/\d{2}\/\d{4} - المخزن: الرئيسى$/,'عنوان فارما فلاي + المخزن');
    assert.deepEqual(await heads(),['ID','اسم الصنف','سعر البيع','العبوات','الأجزاء','المورد الأساسى','التصنيف','القيمة سعر البيع','القيمة سعر تكلفة','الربح المتوقع','نسبة المكسب %','اخر مورد','المخزن']);
    assert.deepEqual([(await col(4))[0],(await col(9))[0],(await col(10))[0],(await col(11))[0],(await col(12))[0]],['2','50.00','35.71','مخزن تجربة','الرئيسى']);
    if(process.env.AGZA_SHOTS){await page.screenshot({path:path.join(process.env.AGZA_SHOTS,'reports-stock-1366.png')})}

    // أرباح المبيعات (Shift+F3) وحركة الأصناف (Shift+F4)
    await page.keyboard.press('Shift+F3');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.by,'ticket');assert.equal(db.calls.at(-1)[1].p.basis,'law','بيفتح على قانون التكلفة');assert.equal((await col(6))[0],'90.00');
    await act('back');await page.check('#rpByItem');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.by,'item');
    assert.deepEqual(await heads(),['كود البيع','مبيعات؟','نوع البيع','العميل','التاريخ','ID','اسم الصنف','السعر بعد الخصم','التكلفة','العبوات','الوحدات','البيع','اجمالي التكلفة','الربح',
      'التصنيف الاساسي','التصنيف الفرعي','المصنع / المورد']);
    assert.deepEqual([(await col(2))[0],(await col(3))[0],(await col(8))[0],(await col(13))[0],(await col(16))[0]],['آجلة','عميل تجربة','20.00','15.00','مورد تجربة']);
    assert.match(await page.textContent('.rg-sub'),/^تقرير ارباح المبيعات بالاصناف من 15\/01\/2031 الى 15\/01\/2031 · قبل خصم الفواتير 3\.50$/);
    await act('back');await page.check('#rpProfitSum');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.by,'item_sum');assert.deepEqual(await heads(),['ID','اسم الصنف','العبوات','المبيعات','التكلفة','الربح']);
    assert.doesNotMatch(await page.textContent('.rg-sub'),/حساب الارباح/);
    // «التكلفة حسب «حساب الارباح» في كارت الصنف» (2026-12-11): بالعلامة بس، والعنوان بيقول الأساس
    await act('back');assert.match(await page.textContent('.rp-note'),/قانون التكلفة/);await page.check('#rpProfitWay');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.basis,'item');assert.match(await page.textContent('.rg-sub'),/ · التكلفة: حساب الارباح في كارت الصنف$/);
    await page.keyboard.press('Shift+F4');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.deepEqual(db.calls.at(-1)[1].p.kinds,['counts','adjust','waste','transfers']);
    assert.equal((await col(10))[0],'4 : 2');
    // «الرصيد الجديد للمخزن» و«اسم البائع»، و«حركة التبادل» نوع لوحده
    assert.deepEqual((await heads()).slice(10),['الرصيد الكلى الجديد','العميل او المورد','الرصيد الجديد للمخزن','اسم البائع','المخزن']);
    assert.deepEqual([(await col(12))[0],(await col(13))[0]],['3','صيدلي']);
    await act('back');await page.check('#rpK_exchange');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.deepEqual(db.calls.at(-1)[1].p.kinds,['counts','adjust','waste','transfers','exchange']);

    // المشتريات: مورد معين
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقارير المشتريات');
    await page.waitForFunction(()=>document.querySelectorAll('#rpSup option').length>1);
    await page.selectOption('#rpSup','3');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.deepEqual(db.calls.at(-1)[1].p,{from:'2031-01-15',to:'2031-01-15',unpaid:true,paid:false,by:'invoice',supplier_id:3});
    assert.equal(await page.textContent('.rg-sub'),'تقرير مشتريات من 15/01/2031 الى 15/01/2031 - الغير مسددة - المورد: مورد تجربة');
    // «بالأصناف»: العبوات والوحدات، تكلفة القطعة، التكلفة، القيمة البيعية، الربحية، الرصيد الحالى
    const ths=()=>page.$$eval('.rg-table thead th',t=>t.map(x=>x.textContent.trim().replace(/[▲▼]/g,'').trim()));
    await act('back');await page.waitForSelector('#rpItemSum');
    await page.check('#rpByItem');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.by,'item');
    const hi=await ths();
    for(const h of ['العبوات','الوحدات','تكلفة القطعة','التكلفة','القيمة البيعية','الربحية %','الرصيد الحالى'])assert.ok(hi.includes(h),h+' '+JSON.stringify(hi));
    assert.equal((await col(hi.indexOf('الرصيد الحالى')))[0],'4 : 2');
    // قايمة الموردين اتأخرت: اللي اتغيّر بإيده وهو مستنيها مابيرجعش للقديم، و«عرض التقرير» بيستناها (كان بيقول «اختار المورد») (2026-12-25)
    db.slow=700;await act('back');await page.waitForSelector('#rpItemSum');await page.uncheck('#rpByItem');await page.check('#rpPaid');
    {const n=db.calls.length;await page.click('[data-act="show"]');await count('Showing 1 out of 1');
      assert.equal(db.calls.length,n+1);const q=db.calls.at(-1)[1].p;assert.deepEqual([q.by,q.paid,q.unpaid,q.supplier_id],['invoice',true,true,3])}
    db.slow=0;await act('back');await page.waitForFunction(()=>document.querySelectorAll('#rpSup option').length>1);await page.uncheck('#rpPaid');await page.check('#rpByItem');
    await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    // «مجمعة للاصناف»: سطر لكل صنف وعدد فواتيره
    await act('back');await page.waitForSelector('#rpItemSum');
    await page.check('#rpItemSum');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(db.calls.at(-1)[1].p.by,'item_sum');
    const hs=await ths();
    assert.ok(hs.includes('عدد الفواتير')&&hs.includes('اجمالى القيمة البيعية')&&!hs.includes('رقم الفاتورة'),JSON.stringify(hs));
    assert.equal((await col(hs.indexOf('الرصيد الحالى')))[0],'4');
    assert.match(await page.textContent('.rg-sub'),/ - مجمعة للأصناف$/);

    // المبيعات زي فارما فلاي: «مجمع للعملاء»، و«بالأصناف» + «مجمعة»
    await page.keyboard.press('Control+F2');await page.waitForSelector('#rpByCust');
    await page.fill('#rpCust','');
    await page.check('#rpByCust');await page.click('[data-act="show"]');await count('Showing 4 out of 4');
    assert.equal(db.calls.at(-1)[1].p.by,'customer');
    assert.match(await page.textContent('.rg-sub'),/ - مجمع للعملاء$/);
    assert.deepEqual((await ths()).slice(0,3),['النوع','كود العميل','العميل']);
    await act('back');await page.waitForSelector('#rpAccum');
    await page.uncheck('#rpByCust');await page.check('#rpByItem');await page.check('#rpAccum');await page.click('[data-act="show"]');await count('Showing 4 out of 4');
    assert.equal(db.calls.at(-1)[1].p.by,'item_sum');
    assert.match(await page.textContent('.rg-sub'),/ - بالأصناف - مجمعة$/);
    assert.ok((await ths()).includes('الرصيد الحالى'));

    // الإيرادات والمصروفات: من أول الشهر
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير المصروفات والإيرادات');
    assert.equal(await page.inputValue('#rpFrom'),'2031-01-01');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    // زي فارما فلاي: «طرف العملية» عمود لوحده و«حساب النقدية او البنك»
    assert.deepEqual(await heads(),['التاريخ','الوقت','البند','طرف العملية','البيان','وارد','منصرف','حساب النقدية او البنك','بواسطة']);
    assert.equal((await col(3))[0],'عميل تجربة');

    // المشتريات بالنسبة للمبيعات
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=المشتريات بالنسبة للمبيعات');
    await page.waitForSelector('.rp-months tbody tr');
    assert.equal(await page.$$eval('.rp-months tbody tr',l=>l.length),12);
    assert.equal(await page.textContent('.rp-months tfoot tr'),'المجموع1,00080080%');
    assert.deepEqual(await page.$$eval('#rpYear option',l=>l.map(x=>x.textContent)),['2031','2030','2029']);
    const exit=await page.locator('[data-act="exit"]').boundingBox();
    assert.ok(exit.y+exit.height<=768,'«خروج» باين على 1366×768');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-ratio-1366.png')});
    await page.selectOption('#rpYear','2030');
    await page.waitForFunction(()=>document.querySelector('#rpYear').value==='2030'&&!document.querySelector('#rpMsg').textContent);
    assert.deepEqual(db.calls.at(-1),['ratio',{p_year:2030}]);
    // المخزون فى وقت سابق
    await page.click('[data-act="exit"]');
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير المخزون في وقت قديم');
    assert.equal(await page.inputValue('#rpDay'),'2031-01-15');
    // زي فارما فلاي: مفيش نتيجة = «لا توجد نتائج بهذا التقرير» والشاشة فاضلة
    await page.fill('#rpDay','2001-01-01');await page.click('[data-act="show"]');
    await page.waitForFunction(()=>document.querySelector('#rpMsg').textContent==='لا توجد نتائج بهذا التقرير');
    assert.equal(await page.$('.rg'),null);assert.equal(await page.isDisabled('[data-act="show"]'),false);
    await page.fill('#rpDay','2030-12-31');await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.equal(await page.textContent('.rg-sub'),'تقرير المخزون في 31/12/2030 الساعة 23:59');
    assert.ok((await heads()).includes('القيمة سعر جمهور'),'اسم عمود فارما فلاي');
    assert.deepEqual(db.calls.at(-1),['stock_at',{p:{day:'2030-12-31',time:'23:59'}}]);
    await act('back');await page.click('[data-act="exit"]');
    // طباعة محتويات المخزون زي فارما فلاي: الاختيارات، والورقة صنفين في السطر على الطابعة على طول
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=طباعة محتويات المخزون');
    await page.waitForSelector('#rpCats input');
    assert.deepEqual(await page.$$eval('#rpCats .rp-check',l=>l.map(x=>x.textContent)),['أقراص'],'الفئة الواقفة من غير أصناف مش في القايمة');
    assert.equal(await page.textContent('[data-act="show"]'),'طباعة Enter');
    await page.check('#rpForSups');await page.click('[data-act="show"]');
    await page.waitForFunction(()=>document.querySelector('#rpMsg').textContent==='اختار مورد واحد على الأقل');
    await page.check('#rpSups input[value="3"]');assert.ok(await page.isChecked('#rpForSups'));
    await page.check('#rpOnlyStock');
    await page.evaluate(()=>{window.__pp=[];window.print=()=>{const s=document.querySelector('.rp-sheet.cd-print');
      window.__pp.push([document.body.classList.contains('cd-printing'),s.querySelector('h3').textContent,s.querySelectorAll('tbody tr').length,
        [...s.querySelectorAll('tbody tr:first-child td')].map(x=>x.textContent)])}});
    await page.click('[data-act="show"]');
    await page.waitForFunction(()=>document.querySelector('#rpMsg').textContent==='اتبعت للطباعة: 5 صنف');
    assert.deepEqual(db.calls.at(-1),['stock_print',{p:{only_stock:true,suppliers:[3]}}]);
    assert.deepEqual(await page.evaluate(()=>window.__pp),[[true,'محتويات المخزون - مورد تجربة',3,['DEMO ITEM WITH A VERY LO','10.00','DEMO ITEM WITH A VERY LO','11.00']]]);
    assert.equal(await page.$('.rp-sheet'),null,'الورقة بتتشال بعد الطباعة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-stockprint-1366.png')});
    await page.click('[data-act="exit"]');
    // حركة المخزون فى فترة زي فارما فلاي: من أول الشهر بالوقت، اول المدة / مشتريات / مبيعات / عمليات اخرى / اخر المدة
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير حركة المخزون فى فترة');
    assert.equal(await page.inputValue('#rpFrom'),'2031-01-01');assert.equal(await page.inputValue('#rpToT'),'23:59');
    await page.click('[data-act="show"]');await count('Showing 1 out of 1');
    assert.deepEqual(await heads(),['ID','اسم الصنف','سعر البيع','المخزون اول المدة','مشتريات','مبيعات','عمليات اخرى','المخزون اخر المدة']);
    assert.deepEqual(db.calls.at(-1),['stock_period',{p:{from:'2031-01-01',to:'2031-01-15',from_time:'00:00',to_time:'23:59'}}]);
    assert.equal(await page.textContent('.rg-sub'),'تقرير حركة المخزون فى فترة من 01/01/2031 الى 15/01/2031');
    assert.deepEqual((await col(5)).concat(await col(6)),['1.5','-0.5']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-stockperiod-1366.png')});
    await act('back');await page.click('[data-act="exit"]');

    // «تقرير اصناف احتمال إنتهاء صلاحيتها»: «ادخل السنة؟»، كل الأصناف، أعمدة فارما فلاي + رصيد أقرب صلاحية وقيمة المطلوب تصريفه
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير اصناف احتمال إنتهاء صلاحيتها');await page.waitForSelector('#rpYear');
    assert.match(await page.textContent('.ag-win-body'),/ادخل السنة؟/);
    assert.deepEqual(await page.$$eval('#rpYear option',l=>l.map(x=>x.value)),['2031','2032','2033','2034']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-expiryrisk-form-1366.png')});
    await page.selectOption('#rpYear','2032');await page.check('#rpRiskAll');await page.click('[data-act="show"]');await count('Showing 3 out of 3');
    assert.deepEqual(db.calls[db.calls.length-1],['expiry_risk',{p:{year:2032,all:true}}]);
    assert.deepEqual(await heads(),['ID','اسم الصنف','سعر البيع','الرصيد','اقرب تاريخ صلاحية','رصيد اقرب صلاحية','المتوقع بيعه','المطلوب تصريفه','قيمة المطلوب تصريفه']);
    assert.equal(await page.textContent('.rg-sub'),'تقرير اصناف احتمال إنتهاء صلاحيتها لحد نهاية 2032 - كل الأصناف');
    assert.deepEqual(await col(4),['2031/02','2031/03','2031/02']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-expiryrisk-1366.png')});
    await act('back');await page.uncheck('#rpRiskAll');await page.click('[data-act="show"]');await count('Showing 2 out of 2');
    assert.deepEqual(db.calls[db.calls.length-1],['expiry_risk',{p:{year:2032,all:false}}]);
    await act('back');await page.click('[data-act="exit"]');

    // رسومات بيانية (قايمة فارما فلاي «رسومات بيانية توضيحية»: أربع بنود): أعمدة، القيمة على الأعلى، الوقوف على عمود، الجدول، وتغيير النوع
    const charts=async(pg,t)=>{await pg.click('.ag-menu-btn >> text=تقارير');await pg.click('.ag-has-sub >> text=رسومات بيانية توضيحية');await pg.click('.ag-item >> text='+t)};
    await charts(page,'بيان المبيعات لآخر 12 شهر');
    await page.waitForSelector('.rc-svg .rc-bar');
    assert.equal(await page.$$eval('.rc-bar',l=>l.length),12);
    assert.equal(await page.textContent('.rc-title'),'متوسط البيع فى اليوم');
    assert.deepEqual(await page.$$eval('.rc-val',l=>l.map(x=>x.textContent)),['1,200']);
    assert.equal(await page.$$eval('.rc-table tbody tr',l=>l.length),12);
    await page.hover('.rc-hit[data-i="0"]');
    assert.match(await page.textContent('.rc-tip'),/متوسط اليوم 100.*3,000.*30 يوم/);
    const out=await page.locator('.rp-chart [data-act="exit"]').boundingBox();
    assert.ok(out.y+out.height<=768,'«خروج» باين على 1366×768');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-chart-1366.png')});
    await page.check('input[name="rpMode"][value="month"]');
    await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===15);
    assert.equal(await page.textContent('.rc-title'),'مبيعات كل يوم');
    assert.ok(await page.isVisible('#rpMonth')&&await page.isVisible('#rpYear'));
    await page.check('input[name="rpMode"][value="24"]');
    await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===24);
    assert.ok(!(await page.isVisible('#rpYear')));
    // «تمثيل بالخط المنكسر» زي فارما فلاي: خط ونقطة على كل شهر، والوقوف على النقطة؛ والرجوع أعمدة
    await page.check('#rpLine');await page.waitForSelector('.rc-line');
    assert.equal(await page.$$eval('.rc-dot',l=>l.length),24);assert.equal(await page.$$eval('.rc-bar',l=>l.length),0);
    await page.hover('.rc-hit[data-i="23"]');assert.equal((await page.$$eval('.rc-dot.on',l=>l.map(x=>x.dataset.i))).join(),'23');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reports-chart-line-1366.png')});
    // «طباعة»: الرسم والجدول، والفترة تحت العنوان
    await page.evaluate(()=>{window.__pr=[];window.print=()=>window.__pr.push([document.body.classList.contains('cd-printing'),!!document.querySelector('.rp-chart.cd-print'),document.querySelector('.rc-sub').textContent])});
    await page.click('.rp-chart [data-act="print"]');
    assert.deepEqual(await page.evaluate(()=>window.__pr),[[true,true,'اخر 24 شهر']]);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('cd-printing')),false);
    await page.uncheck('#rpLine');await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===24&&!document.querySelector('.rc-line'));
    // كل بند من الأربعة بيفتح على نوعه
    await page.click('.rp-chart [data-act="exit"]');
    await charts(page,'المبيعات اليومية لشهر');await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===15);
    assert.equal(await page.isChecked('input[name="rpMode"][value="month"]'),true);await page.click('.rp-chart [data-act="exit"]');
    await charts(page,'متوسطات المبيعات الشهرية لمدة 24 شهر');await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===24);
    assert.equal(await page.isChecked('input[name="rpMode"][value="24"]'),true);await page.click('.rp-chart [data-act="exit"]');
    await charts(page,'المبيعات الشهرية لسنة');await page.waitForFunction(()=>document.querySelectorAll('.rc-bar').length===1);
    assert.equal(await page.isChecked('input[name="rpMode"][value="year"]'),true);
    await ctx.close();

    // الصيدلي: المبيعات أيوه، الأرباح لأ
    const c2=await newCtx(),p2=front(await c2.newPage());p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');
    await p2.keyboard.press('Shift+F3');
    assert.match(await p2.textContent('.ag-win-body'),/للمالك والمدير/);
    await p2.keyboard.press('Control+F2');assert.ok(await p2.$('#rpFrom'));
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=front(await c3.newPage());p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await p3.keyboard.press('Control+F2');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'الاختيارات من غير سحب بالعرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-form-412.png'),fullPage:true});
    await p3.click('[data-act="show"]');await p3.waitForSelector('.rg-table tbody tr');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'والنتيجة: الجدول بس اللي بيتسحب');
    const first=await p3.locator('.rg-table th[data-col="0"]').boundingBox();
    assert.ok(first.x>=0&&first.x+first.width<=412,'أول عمود باين من غير سحب');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-grid-412.png'),fullPage:true});
    await p3.click('.rg [data-g="back"]');await p3.click('[data-act="exit"]');
    // تحذير تقرير المخزون بزراره التلاتة جوه الشاشة
    await p3.keyboard.press('F7');await p3.check('input[name="rpHow"][value="card"]');await p3.click('[data-act="show"]');await p3.waitForSelector('.rp-ask [data-ask="list"]');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412&&[...document.querySelectorAll('.rp-ask [data-ask]')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=412})),'زراير التحذير جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-stock-ask-412.png'),fullPage:true});
    await p3.click('.rp-ask [data-ask="list"]');await p3.waitForSelector('.rg-table tbody tr');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-stock-loss-412.png'),fullPage:true});
    await p3.click('.rg [data-g="back"]');await p3.click('[data-act="exit"]');
    await p3.click('.ag-menu-btn >> text=تقارير');await p3.click('.ag-item >> text=تقرير حركة المخزون فى فترة');await p3.waitForSelector('#rpToT');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'حركة المخزون فى فترة: الاختيارات من غير سحب');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-stockperiod-412.png'),fullPage:true});
    await p3.click('[data-act="exit"]');
    await p3.click('.ag-menu-btn >> text=تقارير');await p3.click('.ag-item >> text=طباعة محتويات المخزون');await p3.waitForSelector('#rpCats input');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'طباعة محتويات المخزون: الاختيارات من غير سحب');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-stockprint-412.png'),fullPage:true});
    await p3.click('[data-act="exit"]');
    await charts(p3,'بيان المبيعات لآخر 12 شهر');await p3.waitForSelector('.rc-bar');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412&&document.querySelector('.rc-svg').getBoundingClientRect().right<=412),'الرسم جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reports-chart-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html reports: forms, result grid (filter/cells/hide/total/group/pages/search/excel/print), ratio, old stock, stock print, stock in a period, expiry risk, charts (4 menu items), roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
