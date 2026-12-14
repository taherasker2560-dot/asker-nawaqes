// «أجزا» (2026-12-08): «تقرير النواقص» Ctrl+F3 = نسخة من «مولد تقرير النواقص» في فارما فلاي. الدفتر (/rest/v1) مزيّف بأسامي وأرقام مصنوعة.
// بيجرب: الأربع اختيارات وفئة الصنف و F2، اختيار المورد بالاختصار والحقائب بعدد أصنافها، أعمدة فارما فلاي بترتيبها، الترتيب بـ «الموجود»،
// البحث، مربع «ط» وزراير التحويل (الى حقيبة مورد / الى النواقص العادية / أمر شراء)، «ن» بتتنفّذ لما التقرير يتقفل، ✕ للمالك بس،
// أمر الشراء (الكميات، الحفظ، الملاحظة، الطباعة والنسخ)، اكسل، طباعة، الصيدلي والكاشير، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const row=(code,name,need,price,have,avg,supplier,extra)=>Object.assign({code,name,need,price,have,avg,min:0,supplier,supplier_name:'مخزن '+supplier,note:null,general:false,postponed:false,last_supplier:supplier,last_discount:12.5,
  since:'2031-01-14T08:30:00+00:00',max:0,order_size:0,last_order:null,in_default:have},extra||{});
function fakeBooks(){
  const db={calls:[],
    all:[row(101,'DEMO TAB 500',3,30,0,6,'TST',{max:10,order_size:4,last_order:'2031-01-10T07:05:00+00:00'}),row(102,'SAMPLE SYRUP',1,45.5,2,3,'DEMO',{note:'طلب من DEMO يوم 10-01',late:true}),row(103,'EXAMPLE CREAM',2,20,-1,4,'TST',{last_supplier:null,last_discount:null})],
    bag:[row(104,'TEST DROPS',2,15,0,4,'TST'),row(105,'TRIAL GEL',1,60,1,2,'TST',{postponed:true})],
    general:[row(106,'RARE AMPOULE',1,120,0,0.4,'DEMO',{general:true})],
    opts:{sales_days:30,shelf_days:15,stock_days:15,late_on:true,late_days:3}};
  const role=auth=>auth==='Bearer tok-owner'?'owner':auth==='Bearer tok-phar'?'pharmacist':'cashier';
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/categories')return json(200,[{id:1,name_ar:'أقراص'},{id:2,name_ar:'شراب'}]);
    if(p==='/suppliers')return json(200,[{id:21,legacy_id:2101,short:'TST',name:'مخزن تجربة'},{id:22,legacy_id:2102,short:'DEMO',name:'مورد المثال'},{id:23,legacy_id:2103,short:'TSX',name:'شركة تجربة'}]);
    if(p==='/rpc/note_list')return json(200,body.p_kind==='reorder'?[{id:1,body:'اطلب قبل الخميس'}]:[]);
    const staff=role(auth)!=='cashier';
    if(p==='/rpc/shortage_lists')return json(200,staff?{all:3,general:1,bags:[{id:21,legacy_id:2101,name:'مخزن تجربة',short:'TST',n:2},{id:22,legacy_id:2102,name:'مورد المثال',short:'DEMO',n:1}]}:null);
    // «ارصدة صنف بكل المخازن»
    if(p==='/locations')return json(200,[{id:1,name:'المخزن الرئيسي',kind:'main',is_default_sale:true},{id:2,name:'مخزن الدور التاني',kind:'main',is_default_sale:false},{id:3,name:'هالك',kind:'damaged',is_default_sale:false}]);
    if(p==='/items')return json(200,[{pack_parts:2}]);
    if(p==='/v_stock')return json(200,u.searchParams.get('item_id')==='eq.101'?[{location_id:1,qty_units:3,expiry:'2031-06-28'},{location_id:2,qty_units:4,expiry:'2032-03-28'}]:[]);
    if(!p.startsWith('/rpc/shortage'))return json(404,{message:'not here: '+p});
    db.calls.push([p.slice(5),body]);
    if(!staff)return json(400,{message:'الشاشة دي للمالك والمدير والصيدلي'});
    const q=body.p||{};
    if(p==='/rpc/shortages'){
      if(q.only_default)return json(200,{day:'2031-01-15',list:q.list,only_default:true,rows:db.all.filter(r=>r.code===101).map(r=>({...r,have:0,other:2}))});
      // «لاخر»: يوم واحد مفيش، وأي مدة تانية الصنف 101 بس واتنين أقدم منها
      if(q.days)return json(200,{day:'2031-01-15',list:q.list,days:q.days,old:q.days===1?0:2,rows:q.days===1?[]:db.all.filter(r=>r.code===101)});
      const rows=q.list==='bag'?db.bag:q.list==='general'?db.general:q.list==='vendor'?db.all.filter(r=>q.id===21?r.supplier==='TST':r.supplier==='DEMO'):db.all;
      const rs=q.category_id===2?rows.filter(r=>/SYRUP/.test(r.name)):rows;
      return json(200,{day:'2031-01-15',list:q.list,late_on:db.opts.late_on,late_days:db.opts.late_days,late_n:rs.filter(r=>r.late).length,rows:rs});
    }
    // «خيارات تقرير النواقص» (ph.shortage_options / shortage_options_save): الحفظ للمالك والمدير
    if(p==='/rpc/shortage_options')return json(200,{...db.opts,can_save:role(auth)==='owner'});
    if(p==='/rpc/shortage_options_save'){if(role(auth)!=='owner')return json(400,{message:'مش مسموح'});db.opts={sales_days:q.sales_days,shelf_days:q.shelf_days,stock_days:q.stock_days,late_on:q.late_on,late_days:q.late_days};return json(200,{...db.opts,can_save:true})}
    if(p==='/rpc/shortage_move')return json(200,{n:q.ids.length,to:q.to,bag:q.to==='bag'?{21:'مخزن تجربة',22:'مورد المثال'}[q.bag_id]:null});
    if(p==='/rpc/shortage_general')return json(200,{on:q.on.length,off:q.off.length});
    if(p==='/rpc/shortage_old_to_general')return json(200,{n:2,days:q.days});
    if(p==='/rpc/shortage_remove'){if(role(auth)!=='owner')return json(400,{message:'شيل صنف من النواقص للمالك بس'});return json(200,{id:q.id})}
    if(p==='/rpc/shortage_po')return json(200,{id:7,no:'PO-2031-000007',n:q.lines.length,supplier:'مخزن تجربة',note:'طلب من TST يوم 15-01',
      text:'أمر شراء PO-2031-000007\n'+q.lines.map(l=>l.id+' × '+l.packs).join('\n')});
    return json(404,{message:'not here: '+p});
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
    const login=async(page,u,p)=>{await page.clock.setFixedTime(new Date('2031-01-15T12:00:00+02:00'));
      await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name)})};
    const kind=()=>page.$eval('.ag-win',w=>w.getAttribute('data-kind')).catch(()=>'');
    const gen=()=>page.waitForSelector('.ag-win[data-kind="shortgen"] .sh-gen');
    const rep=async n=>{await page.waitForSelector('.ag-win[data-kind="shortrep"]');await page.waitForFunction(x=>document.querySelectorAll('.sh-grid tbody tr[data-k]').length===x,n)};
    const codes=()=>page.$$eval('.sh-grid tbody tr[data-k]',r=>r.map(x=>x.cells[1].textContent));
    const msg=t=>page.waitForFunction(x=>((document.querySelector('#shMsg')||{}).textContent||'').includes(x),t);
    const last=name=>db.calls.filter(c=>c[0]===name).at(-1);
    const noPop=()=>page.waitForSelector('.sa-pop',{state:'detached'});
    await login(page,'taher','test-pass-1');

    // ---------------- المولد: Ctrl+F3، الأربع اختيارات و«لكل الشركات الموردة» متعلّم لوحده
    await page.keyboard.press('Control+F3');await gen();
    assert.equal(await page.textContent('.ag-win-bar b'),'مولد تقرير النواقص');
    assert.deepEqual(await page.$$eval('input[name="shList"]',l=>l.map(x=>x.value+':'+(x.checked?1:0)+':'+x.nextElementSibling.textContent)),
      ['all:1:لكل الشركات الموردة','vendor:0:لشركة معينة','bag:0:حقيبة شركة','general:0:النواقص العامة']);
    assert.equal(await page.isDisabled('#shCat'),true,'الفئة مقفولة لحد ما يتعلّم «مع اختيار فئة الصنف»');
    assert.deepEqual(await page.$$eval('.sh-gen [data-act]',b=>b.map(x=>x.textContent.trim())),['اظهار النواقص F2','خيارات تقرير النواقص','خروج']);
    await shot('agza-shortages-gen-1366.png');

    // ---------------- «خيارات تقرير النواقص» زي فارما فلاي: أيام دراسة المبيعات / الناقص / التغطية (30 / 15 / 15)
    await page.click('.sh-gen [data-act="opts"]');await page.waitForSelector('.sa-pop [data-o="sales_days"]');
    assert.deepEqual(await page.$$eval('.sa-pop [data-o]',l=>l.map(x=>x.value)),['30','15','15']);
    // «معاملة الاصناف اللتى طلبت ولم تصل» (chkOldReordered): مفتوح على 3 أيام، وقفله بيقفل الأيام
    assert.deepEqual([await page.isChecked('.sa-pop [data-late]'),await page.inputValue('.sa-pop [data-ld]'),await page.isDisabled('.sa-pop [data-ld]')],[true,'3',false]);
    assert.match(await page.textContent('.sa-pop .sh-late-on'),/معاملة الاصناف اللتى طلبت ولم تصل/);
    await page.uncheck('.sa-pop [data-late]');assert.equal(await page.isDisabled('.sa-pop [data-ld]'),true);await page.check('.sa-pop [data-late]');
    await page.fill('.sa-pop [data-ld]','70');await page.click('.sa-pop [data-ok]');
    await page.waitForFunction(()=>/من 1 لـ 60/.test(document.querySelector('.sa-pop .sa-err').textContent));
    assert.equal(last('shortage_options_save'),undefined,'أيام «طلبت ولم تصل» الغلط مابتتبعتش');
    await page.fill('.sa-pop [data-ld]','٥');
    assert.match(await page.textContent('.sa-pop'),/كم عدد أيام المبيعات التى يجب ان يدرسها هذا التقرير/);
    await page.fill('.sa-pop [data-o="shelf_days"]','400');await page.click('.sa-pop [data-ok]');
    await page.waitForFunction(()=>/من 1 لـ 365/.test(document.querySelector('.sa-pop .sa-err').textContent));
    assert.equal(last('shortage_options_save'),undefined,'الرقم الغلط مابيتبعتش');
    await page.fill('.sa-pop [data-o="shelf_days"]','20');
    await shot('agza-shortages-opts-1366.png');
    await page.keyboard.press('Enter');await noPop();await msg('اتحفظت خيارات تقرير النواقص');
    assert.deepEqual(last('shortage_options_save'),['shortage_options_save',{p:{sales_days:30,shelf_days:20,stock_days:15,late_on:true,late_days:5}}]);

    // ---------------- F2: «نواقص كل الشركات» بأعمدة فارما فلاي
    await page.keyboard.press('F2');await rep(3);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'all'}}]);
    assert.equal(await page.textContent('.ag-win-bar b'),'تقرير النواقص · نواقص كل الشركات');
    assert.deepEqual(await page.$$eval('.sh-grid thead th',l=>l.map(x=>x.textContent)),
      ['✕','الكود','الاسم','المطلوب','ط','السعر','الموجود','المتوسط','المورد','ملاحظات','ن','اخر شراء','نسبة خصم اخر شراء']);
    assert.deepEqual(await page.$$eval('.sh-grid tbody tr[data-k="1"] td',l=>l.map(x=>x.textContent.trim())),
      ['','102','SAMPLE SYRUP','1','','45.50','2','3','DEMO','طلبت ولم تصل طلب من DEMO يوم 10-01','','DEMO','12.5%']);
    const info=await page.textContent('.sh-info');
    assert.match(info,/3 صنف/);assert.match(info,/الداتا لحد 15\/01\/2031/);assert.match(info,/ملاحظات التقرير: اطلب قبل الخميس/);
    // «طلبت ولم تصل»: العلامة فى «ملاحظات» بلون التنبيه، والعدد فوق
    assert.match(info,/1 طلبت ولم تصل \(اتطلبت من اكتر من 5 ايام ومفيش فاتورة: فوق\)/);
    assert.equal(await page.$eval('.sh-grid tbody tr[data-k="1"] td.sh-note .sh-late',x=>getComputedStyle(x).color),await page.$eval('.sh-grid tbody tr[data-k="2"] td.sh-zero',x=>getComputedStyle(x).color),'بلون التنبيه زي الموجود صفر');
    assert.equal(await page.locator('.sh-grid .sh-name .ph').count(),3,'صورة الصنف جنب اسمه');
    assert.equal(await page.isVisible('.sh-ops'),false,'زراير التحويل مستخبية لحد ما يتعلّم «ط»');
    assert.equal(await page.locator('.sh-grid td.sh-zero').count(),2,'الموجود صفر أو أقل متعلّم');
    const out=await page.locator('.sh-acts [data-act="exit"]').boundingBox();
    assert.ok(out.y+out.height<=768,'«خروج» باين على 1366×768');

    // الترتيب بـ «الموجود»: أول مرة الأصفار فوق، والتانية الأكبر فوق
    await page.click('.sh-grid th[data-sort="have"]');assert.deepEqual(await codes(),['103','101','102']);
    await page.click('.sh-grid th[data-sort="have"]');assert.deepEqual(await codes(),['102','101','103']);
    // البحث في التقرير
    await page.fill('#shFind','syrup');assert.deepEqual(await codes(),['102']);
    await page.fill('#shFind','103');assert.deepEqual(await codes(),['103']);
    await page.fill('#shFind','');assert.equal((await codes()).length,3);

    // ---------------- «ط»: بالماوس وبالمسطرة (Space)، والزراير بتظهر
    await page.click('.sh-grid tr[data-k="0"] [data-mark]');
    assert.equal(await page.isVisible('.sh-ops'),true);
    assert.deepEqual(await page.$$eval('.sh-ops [data-act]',b=>b.map(x=>x.dataset.act)),['bag','po'],'«الى النواقص العادية» في تقرير الحقيبة بس');
    await page.click('.sh-grid tr[data-k="1"] .sh-name');await page.keyboard.press('Space');
    assert.equal(await page.textContent('.sh-count'),'2 معلّم');
    assert.equal(await page.locator('.sh-grid tr.mk').count(),2);
    await shot('agza-shortages-report-1366.png');

    // «الى حقيبة مورد»: اختيار المورد بالاختصار، والتقرير بيتقفل ويرجع للمولد
    await page.click('.sh-ops [data-act="bag"]');await page.waitForSelector('.sa-pop .sh-pick tbody tr[data-k]');
    assert.deepEqual(await page.$$eval('.sa-pop .sh-pick thead th',l=>l.map(x=>x.textContent)),['الاختصار','اسم المورد','الكود']);
    await page.keyboard.type('DEMO');
    assert.deepEqual(await page.$$eval('.sa-pop .sh-pick tbody tr',r=>r.map(x=>x.cells[0].textContent)),['DEMO']);
    await page.keyboard.press('Enter');await gen();
    assert.deepEqual(last('shortage_move'),['shortage_move',{p:{ids:[101,102],to:'bag',bag_id:22}}]);
    await msg('2 صنف اتحوّل لحقيبة مورد المثال');

    // ---------------- «حقيبة شركة»: الحقائب بعدد أصنافها، والاختيار بيفتح التقرير على طول
    await page.check('input[name="shList"][value="bag"]');await page.waitForSelector('.sa-pop .sh-pick tbody tr[data-k]');
    assert.deepEqual(await page.$$eval('.sa-pop .sh-pick tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join('|'))),['TST|مخزن تجربة|2101|2','DEMO|مورد المثال|2102|1']);
    await shot('agza-shortages-bags-1366.png');
    await page.keyboard.press('Enter');await rep(2);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'bag',id:21}}]);
    assert.equal(await page.textContent('.ag-win-bar b'),'تقرير النواقص · حقيبة مخزن تجربة');
    assert.match(await page.textContent('.sh-grid tr[data-k="1"] .sh-name'),/متأجل/);
    // «ن»: مابتتنفذش غير لما التقرير يتقفل
    await page.click('.sh-grid tr[data-k="0"] [data-gen]');
    await msg('هيروح النواقص العامة لما تقفل التقرير');
    assert.equal(last('shortage_general'),undefined);
    await page.keyboard.press('Escape');await gen();
    assert.deepEqual(last('shortage_general'),['shortage_general',{p:{on:[104],off:[]}}]);
    await msg('1 صنف راح «النواقص العامة»');
    assert.equal(await page.$eval('#shCat',s=>s.disabled),true);
    // نفس الحقيبة تاني (المولد فاكرها) و«الى النواقص العادية»
    assert.equal(await page.isChecked('input[name="shList"][value="bag"]'),true);
    assert.match(await page.textContent('.sh-chosen[data-for="bag"]'),/مخزن تجربة \(2\)/);
    await page.keyboard.press('F2');await rep(2);
    await page.click('.sh-grid tr[data-k="1"] [data-mark]');
    assert.deepEqual(await page.$$eval('.sh-ops [data-act]',b=>b.map(x=>x.dataset.act)),['bag','normal','po']);
    await page.click('.sh-ops [data-act="normal"]');await gen();
    assert.deepEqual(last('shortage_move'),['shortage_move',{p:{ids:[105],to:'normal',bag_id:null}}]);
    await msg('1 صنف اتحوّل للنواقص العادية');

    // ---------------- «النواقص العامة» و ✕ (بعد سؤال، و«No» هي الافتراضي)
    await page.check('input[name="shList"][value="general"]');await page.keyboard.press('F2');await rep(1);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'general'}}]);
    assert.equal(await page.isChecked('.sh-grid tr[data-k="0"] [data-gen]'),true,'«ن» متعلّم على النواقص العامة');
    await page.click('.sh-grid tr[data-k="0"] [data-del]');await page.waitForSelector('.sa-pop [data-yes]');
    assert.match(await page.textContent('.sa-pop .sa-qtext'),/RARE AMPOULE.*نهائي/);
    await page.keyboard.press('KeyN');await noPop();
    assert.equal(last('shortage_remove'),undefined,'«لا» (N) مابيشيلش');   // «نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N
    await page.click('.sh-grid tr[data-k="0"] [data-del]');await page.click('.sa-pop [data-yes]');
    await msg('اتشال من النواقص');
    assert.deepEqual(last('shortage_remove'),['shortage_remove',{p:{id:106}}]);
    assert.equal((await codes()).length,0);
    await page.click('.sh-acts [data-act="exit"]');await gen();

    // ---------------- «لشركة معينة» + فئة الصنف
    await page.check('input[name="shList"][value="vendor"]');await page.waitForSelector('.sa-pop .sh-pick tbody tr[data-k]');
    await page.keyboard.type('TS');
    assert.deepEqual(await page.$$eval('.sa-pop .sh-pick tbody tr',r=>r.map(x=>x.cells[0].textContent)),['TST','TSX'],'الاختصار الأول');
    await page.keyboard.press('Enter');await noPop();
    assert.equal(await page.textContent('.sh-chosen[data-for="vendor"]'),'مخزن تجربة');
    await page.keyboard.press('F2');await rep(2);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'vendor',id:21}}]);
    await page.click('.sh-acts [data-act="exit"]');await gen();
    await page.check('input[name="shList"][value="all"]');
    await page.check('#shCatOn');await page.waitForFunction(()=>document.querySelectorAll('#shCat option').length===3);
    await page.keyboard.press('F2');await msg('اختار فئة الصنف');
    await page.selectOption('#shCat','2');await page.keyboard.press('F2');await rep(1);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'all',category_id:2}}]);
    assert.match(await page.textContent('.sh-info'),/فئة شراب/);
    await page.click('.sh-acts [data-act="exit"]');await gen();
    await page.uncheck('#shCatOn');await page.keyboard.press('F2');await rep(3);

    // ---------------- «ارصدة صنف بكل المخازن»: الصنف اللي عليه المؤشر، رصيده في كل مخزن بالعلب وصلاحياته
    await page.click('.sh-grid tr[data-k="0"] .sh-name');await page.click('.sh-acts [data-act="stores"]');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop .sh-stores tbody tr').length===4);
    assert.match(await page.textContent('.sa-pop .sa-count'),/اسم الصنف: DEMO TAB 500/);
    assert.deepEqual(await page.$$eval('.sa-pop .sh-stores tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join('|'))),
      ['المخزن الرئيسي (الافتراضى)|1.5|06/2031 = 1.5','مخزن الدور التاني|2|03/2032 = 2','هالك (منتهى الصلاحية)|0|','الاجمالى|3.5|']);
    await shot('agza-shortages-stores-1366.png');
    await page.keyboard.press('Escape');await noPop();
    // ---------------- «تقرير نواقص المخزن الأفتراضى ولها رصيد فى مخازن اخرى»: عمود «فى مخازن اخرى» جنب «الموجود»
    await page.click('.sh-acts [data-act="exit"]');await gen();
    await page.check('#shOnlyDef');await page.keyboard.press('F2');await rep(1);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'all',only_default:true}}]);
    assert.equal(await page.textContent('.ag-win-bar b'),'تقرير النواقص · نواقص كل الشركات · المخزن الافتراضى');
    assert.deepEqual((await page.$$eval('.sh-grid thead th',l=>l.map(x=>x.textContent))).slice(6,9),['الموجود','فى مخازن اخرى','المتوسط']);
    assert.equal(await page.textContent('.sh-grid tbody tr[data-k="0"] td:nth-child(8)'),'2');
    assert.match(await page.textContent('.sh-info'),/الموجود = المخزن الافتراضى/);
    await shot('agza-shortages-default-1366.png');
    await page.click('.sh-acts [data-act="exit"]');await gen();
    assert.equal(await page.isChecked('#shOnlyDef'),true,'المولد فاكر الاختيار');
    await page.uncheck('#shOnlyDef');await page.keyboard.press('F2');await rep(3);

    // ---------------- «أعمدة أكتر» (من استعلام فارما فلاي، مش في إكسيله): ناقص من، الحد الأدنى والأقصى، حجم الطلب، آخر وقت طلب، المخزن الافتراضى
    assert.equal(await page.isChecked('#shMore'),false);
    await page.check('#shMore');
    assert.deepEqual((await page.$$eval('.sh-grid thead th',l=>l.map(x=>x.textContent))).slice(13),['ناقص من','الحد الأدنى','الحد الأقصى','حجم الطلب','آخر وقت طلب','فى المخزن الافتراضى']);
    assert.deepEqual(await page.$$eval('.sh-grid tbody tr[data-k="0"] td',l=>l.slice(13).map(x=>x.textContent)),['14/01/2031 10:30','','10','4','10/01/2031 09:05','0'],'الوقت بساعة الصيدلية، والحد اللي مش متحدد فاضي');
    await page.click('.sh-grid th[data-sort="since"]');assert.equal((await codes()).length,3,'الترتيب بالأعمدة الجديدة');
    await shot('agza-shortages-more-1366.png');
    await page.click('.sh-acts [data-act="exit"]');await gen();

    // ---------------- «لكل الشركات الموردة لاخر: …» زي فارما فلاي (ReorderDaysLimit)، و«تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة»
    assert.deepEqual(await page.$$eval('#shDays option',l=>l.map(x=>x.textContent)),['1 يوم','2 يوم','3 ايام','5 ايام','اسبوع','10 ايام','اسبوعين','21 يوم','شهر','غير محدد']);
    assert.equal(await page.inputValue('#shDays'),'','«غير محدد» من الأول');
    await page.check('input[name="shList"][value="general"]');assert.equal(await page.isDisabled('#shDays'),true,'المدة لـ «لكل الشركات الموردة» بس');
    await page.check('input[name="shList"][value="all"]');assert.equal(await page.isDisabled('#shDays'),false);
    await page.selectOption('#shDays','7');
    await shot('agza-shortages-days-1366.png');
    await page.keyboard.press('F2');await rep(1);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'all',days:7}}]);
    assert.equal(await page.textContent('.ag-win-bar b'),'تقرير النواقص · نواقص كل الشركات · لاخر اسبوع');
    assert.match(await page.textContent('.sh-info'),/لاخر اسبوع/);
    assert.equal(await page.isChecked('#shMore'),true,'«أعمدة أكتر» فاكرها');
    assert.equal(await page.textContent('.sh-acts [data-act="old"]'),'تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة (2)');
    await page.click('.sh-acts [data-act="old"]');await page.waitForSelector('.sa-pop [data-yes]');
    assert.equal(await page.textContent('.sa-pop .sa-qtext'),'متأكد من ارسال الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة؟');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'«نعم» عليها المؤشر (طلبه 2026-12-14)');
    await page.keyboard.press('KeyN');await noPop();
    assert.equal(last('shortage_old_to_general'),undefined,'«لا» (N) مابيحوّلش');
    await page.click('.sh-acts [data-act="old"]');await page.waitForSelector('.sa-pop [data-yes]');
    await shot('agza-shortages-old-1366.png');
    await page.click('.sa-pop [data-yes]');await msg('عدد الاصناف التى تم ارسالها الى النواقص العامة = 2');
    assert.deepEqual(last('shortage_old_to_general'),['shortage_old_to_general',{p:{days:7}}]);
    assert.equal(await page.textContent('.sh-acts [data-act="old"]'),'تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة');
    await page.click('.sh-acts [data-act="old"]');await msg('مفيش اصناف ناقصة من قبل «لاخر اسبوع»');
    await page.uncheck('#shMore');assert.equal(await page.locator('.sh-grid thead th').count(),13);
    await page.click('.sh-acts [data-act="exit"]');await gen();
    assert.equal(await page.inputValue('#shDays'),'7','المولد فاكر المدة');
    await page.selectOption('#shDays','1');await page.keyboard.press('F2');
    await page.waitForFunction(()=>/لا توجد نواقص للفترة المختارة/.test((document.querySelector('.sh-grid tbody')||{}).textContent||''));
    await page.click('.sh-acts [data-act="exit"]');await gen();
    await page.selectOption('#shDays','');await page.keyboard.press('F2');await rep(3);
    assert.deepEqual(last('shortages'),['shortages',{p:{list:'all'}}]);
    assert.equal(await page.$('.sh-acts [data-act="old"]')!==null,true);
    await page.click('.sh-acts [data-act="old"]');await msg('اختار المدة الأول من «لاخر» فى مولد التقرير');

    // ---------------- اكسل وطباعة
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.sh-acts [data-act="excel"]')]);
    assert.equal(dl.suggestedFilename(),'تقرير النواقص نواقص كل الشركات 2031-01-15.xlsx');
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push([document.body.classList.contains('cd-printing'),!!document.querySelector('.sh-rep.cd-print')])});
    await page.click('.sh-acts [data-act="print"]');
    assert.deepEqual(await page.evaluate(()=>window.__printed),[[true,true]]);

    // ---------------- «تحويل الى امر شراء»: المورد، الكميات (المطلوب، وتتعدّل)، الحفظ، والملاحظة على الأصناف
    await page.click('.sh-grid tr[data-k="0"] [data-mark]');await page.click('.sh-grid tr[data-k="2"] [data-mark]');
    await page.click('.sh-ops [data-act="po"]');await page.waitForSelector('.sa-pop .sh-pick tbody tr[data-k]');
    await page.keyboard.type('TST');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop .sh-po input[data-q]');
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'أمر شراء · مخزن تجربة');
    assert.deepEqual(await page.$$eval('.sh-po input[data-q]',l=>l.map(x=>x.value)),['3','2']);
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-q')),'0','المؤشر على أول كمية');
    // الخروج من غير حفظ: «متأكد من الخروج بدون حفظ للطلبية؟» («نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N = يفضل)
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>[...document.querySelectorAll('.sa-pop .sa-qtext')].some(x=>x.textContent==='متأكد من الخروج بدون حفظ للطلبية؟'));
    await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop .sa-qtext')&&!!document.querySelector('.sa-pop .sh-po'));
    await page.focus('.sh-po input[data-q="0"]');await page.keyboard.press('Control+A');
    await page.keyboard.type('5');
    await page.fill('.sh-po input[data-q="1"]','0');await page.press('.sh-po input[data-q="1"]','Enter');
    assert.match(await page.textContent('.sa-pop .sa-err'),/EXAMPLE CREAM/);
    assert.equal(last('shortage_po'),undefined);
    await page.fill('.sh-po input[data-q="1"]','٢');
    await shot('agza-shortages-po-1366.png');
    await page.press('.sh-po input[data-q="1"]','Enter');
    await page.waitForSelector('.sa-pop .sh-potext');
    assert.deepEqual(last('shortage_po'),['shortage_po',{p:{supplier_id:21,lines:[{id:101,packs:5},{id:103,packs:2}]}}]);
    assert.match(await page.textContent('.sa-pop .sa-qtext'),/PO-2031-000007.*مخزن تجربة: 2 صنف.*طلب من TST يوم 15-01/);
    assert.equal(await page.textContent('.sa-pop .sh-potext'),'أمر شراء PO-2031-000007\n101 × 5\n103 × 2');
    await page.evaluate(()=>{window.__copied=null;navigator.clipboard.writeText=t=>{window.__copied=t;return Promise.resolve()};window.__printed=[];window.print=()=>window.__printed.push(!!document.querySelector('.sa-pop.cd-print'))});
    await page.click('.sa-pop [data-copy]');await msg('النص اتنسخ');
    assert.equal(await page.evaluate(()=>window.__copied),'أمر شراء PO-2031-000007\n101 × 5\n103 × 2');
    await page.click('.sa-pop [data-print]');assert.deepEqual(await page.evaluate(()=>window.__printed),[true]);
    await shot('agza-shortages-po-done-1366.png');
    await page.click('.sa-pop [data-close]');await noPop();
    assert.deepEqual(await page.$$eval('.sh-grid td.sh-note',l=>l.map(x=>x.textContent)),['طلب من TST يوم 15-01','طلبت ولم تصل طلب من DEMO يوم 10-01','طلب من TST يوم 15-01']);
    assert.equal(await page.isVisible('.sh-ops'),false,'العلامات اتشالت بعد الحفظ');
    // القفل بالـ × فوق: «ن» تتنفّذ برضه
    await page.click('.sh-grid tr[data-k="2"] [data-gen]');
    await page.click('.ag-win-bar .ag-close');await page.waitForSelector('.ag-win',{state:'detached'});
    for(let i=0;i<40&&JSON.stringify(last('shortage_general'))!==JSON.stringify(['shortage_general',{p:{on:[103],off:[]}}]);i++)await page.waitForTimeout(50);
    assert.deepEqual(last('shortage_general'),['shortage_general',{p:{on:[103],off:[]}}]);
    await ctx.close();

    // ---------------- الصيدلي: التقرير والتحويل أيوه، ✕ لأ
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');await p2.keyboard.press('Control+F3');await p2.waitForSelector('.sh-gen');
    // الخيارات للصيدلي قراية بس
    await p2.click('.sh-gen [data-act="opts"]');await p2.waitForSelector('.sa-pop [data-o]');
    assert.equal(await p2.$$eval('.sa-pop [data-o]',l=>l.every(x=>x.disabled)),true);assert.equal(await p2.$('.sa-pop [data-ok]'),null);
    await p2.keyboard.press('Escape');await p2.waitForSelector('.sa-pop',{state:'detached'});
    await p2.keyboard.press('F2');await p2.waitForSelector('.sh-grid tbody tr[data-k]');
    assert.equal(await p2.$$eval('.sh-grid [data-del]',b=>b.every(x=>x.disabled)),true,'✕ للمالك بس');
    await c2.close();
    // الكاشير: الدفتر بيرفض
    const c3=await newCtx(),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'cash','test-pass-2');await p3.keyboard.press('Control+F3');await p3.waitForSelector('.sh-gen');
    await p3.keyboard.press('F2');
    await p3.waitForFunction(()=>/للمالك والمدير والصيدلي/.test((document.querySelector('#shMsg')||{}).textContent||''));
    await c3.close();

    // ---------------- الموبايل: من غير سحب بالعرض (الجدول بس اللي بيتسحب)
    const c4=await newCtx(412,860),p4=await c4.newPage();p4.on('pageerror',e=>errs.push(e.message));
    await login(p4,'taher','test-pass-1');await p4.keyboard.press('Control+F3');await p4.waitForSelector('.sh-gen');
    const fits=()=>p4.evaluate(()=>document.documentElement.scrollWidth<=412);
    assert.equal(await fits(),true,'المولد داخل العرض');
    if(shots)await p4.screenshot({path:path.join(shots,'agza-shortages-gen-412.png'),fullPage:true});
    await p4.keyboard.press('F2');await p4.waitForSelector('.sh-grid tbody tr[data-k]');
    const seen=async()=>{const c=await p4.locator('.sh-grid thead th:nth-child(2)').boundingBox();return c.x>=0&&c.x+c.width<=412};
    assert.equal(await seen(),true,'الكود باين من الأول');
    await p4.click('.sh-grid tr[data-k="0"] .sh-name');await p4.keyboard.press('Space');await p4.keyboard.press('ArrowDown');
    assert.equal(await p4.textContent('.sh-count'),'1 معلّم');
    assert.equal(await fits(),true,'التقرير داخل العرض');
    assert.equal(await seen(),true,'التعليم والأسهم مابيسحبوش الجدول بالعرض: الكود والاسم باينين');
    if(shots)await p4.screenshot({path:path.join(shots,'agza-shortages-report-412.png'),fullPage:true});
    await p4.click('.sh-ops [data-act="po"]');await p4.waitForSelector('.sa-pop .sh-pick tbody tr[data-k]');
    assert.equal(await fits(),true,'اختيار المورد داخل العرض');
    await c4.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html shortages report (PharmaFly generator): 4 lists, category, bags with counts, PF columns, sort, find, ط moves, ن on close, ✕ owner only, purchase order, excel, print, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
