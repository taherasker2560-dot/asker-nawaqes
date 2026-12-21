// «أجزا» (2026-12-11): «ضريبة القيمة المضافة» على المبيعات زي فارما فلاي. الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة: مفيش
// PostgreSQL ولا أي طلب بره. بيجرب: عمود «Vat» ومربع «ضريبة القيمة المضافة» تحت الفاتورة، الإجمالي بالضريبة (فوق السعر) وبعده الخصم،
// النقدي جاهز بالإجمالي، اللي اتبعت للدفتر (نسبة كل سطر)، سطر الضريبة في الإيصال، الضريبة اللي اتغيّرت من ساعة ما الصنف نزل (الدفتر بيرفض
// والشاشة بتتحدّث)، «خيارات ← تطبيق الضريبة المضافة على الصنف»، و«تقرير ضريبة القيمة المضافة» من «الأصناف ← عمليات أخرى».
// AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={items:[
    {id:301,name_en:'DEMOTAX GEL',name_ar:'ديمو جل',pack_parts:1,price:100,vat:14,onhand:9,batches:[{batch_id:31,expiry:'2028-06-30',qty:9}]},
    {id:302,name_en:'DEMOPLAIN TAB',name_ar:'ديمو أقراص',pack_parts:1,price:50,vat:0,onhand:9,batches:[{batch_id:32,expiry:'2028-07-31',qty:9}]},
    {id:303,name_en:'DEMOLATE SYRUP',name_ar:null,pack_parts:1,price:20,vat:0,onhand:9,batches:[{batch_id:33,expiry:'2028-08-31',qty:9}]}],
    sales:[],vatOn:[],reps:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:true,after_credit:false,copies:1,order:'sale',max_discount:null,pay_methods:[],coupons:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/sale_expiry_task')return json(200,{written:false});
    // الصنف بنسبة ضريبة البيع (ph.pos_item = ph.pos_item_core + vat)
    if(p==='/rpc/pos_item'){const it=/^\d+$/.test(String(body.q).trim())&&item(body.q);
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:it.price,
        variable_price:false,pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,has_expiry:true,
        supplier:'مخزن تجربة',expired_units:0,sale_blocked:false,vat:it.vat}:null)}
    // الحفظ بقواعد الدفتر (ph.post_sale بالضريبة): ضريبة السطر = قيمته × النسبة مقرّبة لقرش، والإجمالي = السطور − الخصم + الضريبة،
    // والنسبة اللي الشاشة بعتتها لازم تبقى نسبة الصنف دلوقتي
    if(p==='/rpc/post_sale'){const s=body.p;let sub=0,vat=0;
      for(const l of s.lines){const it=item(l.item_id),v=Math.round((l.packs||0)*Math.round(it.price*100));
        if(l.vat!=null&&Number(l.vat)!==it.vat)return json(400,{message:`الضريبة على ${it.name_en} اتغيّرت (${it.vat} ٪ دلوقتي): الإجمالي هيتعدّل`});
        sub+=v;vat+=Math.round(v*it.vat/100)}
      const total=sub-Math.round((s.discount||0)*100)+vat,paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      if(paid>total)return json(400,{message:`المدفوع (${paid/100}) أكتر من الإجمالي (${total/100}): سجّل اللي اتاخد بس`});
      if(total>paid)return json(400,{message:`فاضل ${(total-paid)/100} ومفيش عميل: اختار العميل أو كمّل الدفع`});
      db.sales.push(s);
      return json(200,{sale_id:db.sales.length,no:'S-'+db.sales.length,total:total/100,paid:paid/100,on_credit:0,vat:vat/100,repeat:false})}
    // «متأكد من تطبيق الضريبة المضافة على هذا الصنف؟» (ph.item_vat_on): أول نوع شغال وعلى المبيعات
    if(p==='/rpc/item_vat_on'){const it=item(body.p_item);db.vatOn.push(it.id);const already=it.vat>0;it.vat=14;
      return json(200,{item_id:it.id,vat_id:1,name:'ضريبة بيع تجربة',pct:14,active:true,on_sales:true,already,vat:14})}
    // «تقرير ضريبة القيمة المضافة» (ph.report_vat)
    if(p==='/rpc/report_vat'){db.reps.push(body.p);const all=!!body.p.all;
      const rows=[{no:'S-2031-000001',day:'2031-01-15',time:'10:00',code:301,name:'DEMOTAX GEL',packs:2,units:0,price:100,total:200,pct:14,purchase_vat:16.8,sales_vat:28,diff:11.2},
        {no:'SR-2031-000001',day:'2031-01-15',time:'11:00',code:301,name:'DEMOTAX GEL',packs:-1,units:0,price:100,total:-100,pct:14,purchase_vat:-8.4,sales_vat:-14,diff:-5.6}];
      if(all)rows.push({no:'S-2031-000001',day:'2031-01-15',time:'10:00',code:302,name:'DEMOPLAIN TAB',packs:1,units:0,price:50,total:50,pct:0,purchase_vat:0,sales_vat:0,diff:0});
      return json(200,{from:body.p.from,to:body.p.to,all,rows})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const rows=()=>page.$$eval('.sa-rows tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const totalIs=t=>page.waitForFunction(t=>document.querySelector('.sa-total strong').textContent===t,t);
    const vatBox=()=>page.textContent('.sa-vat output');
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const code=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    const receipt=()=>page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // صنف عليه ضريبة 14%: عمود «Vat» = 14 على العلبة (100)، والإجمالي 114 (فوق السعر زي فارما فلاي)، والمربع اللي تحت بيتلوّن
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    assert.equal(await vatBox(),'0.00');assert.equal(await page.$('.sa-vat.on'),null,'من غير ضريبة: المربع عادي');
    await code('301');await nRows(1);
    let r=await rows();
    assert.deepEqual([r[0][1],r[0][8],r[0][9]],['301','14.000','100.000'],'عمود Vat = ضريبة السطر، والمجموع من غيرها');
    await totalIs('114.00');assert.equal(await vatBox(),'14.00');assert.ok(await page.$('.sa-vat.on'),'فيه ضريبة: المربع متلوّن');
    // صنف من غير ضريبة: الإجمالي بيزيد بقيمته بس
    await code('302');await nRows(2);
    r=await rows();assert.deepEqual([r[1][8],r[1][9]],['0','50.000']);
    await totalIs('164.00');assert.equal(await vatBox(),'14.00');
    // F2 خصم 4 جنيه: بينزل من الإجمالي اللي فيه الضريبة (والضريبة زي ما هي، على السطور قبل خصم الفاتورة زي الدفتر)
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.press('Enter');
    await page.keyboard.type('4');await page.keyboard.press('Enter');await noPop();
    await totalIs('160.00');assert.match(await page.textContent('.sa-sub'),/خصم\s*4\.00\s*من\s*164\.00/);assert.equal(await vatBox(),'14.00');
    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'agza-sale-vat-1366.png')})}
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: من غير سكرول بالعرض');
    assert.equal(await page.isVisible('.sa-vat'),true,'412: مربع الضريبة باين');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sale-vat-412.png')});
    await page.setViewportSize({width:1366,height:768});

    // C نقدي: المدفوع جاهز بالإجمالي اللي فيه الضريبة، واللي اتبعت = نسبة كل سطر
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.inputValue('[data-paid]'),'160.00');
    await page.keyboard.press('Enter');await noPop();
    await msgHas(/اتحفظت: فاتورة رقم S-1/);await nRows(0);
    const s1=db.sales[0];
    assert.deepEqual(s1.lines,[{item_id:301,packs:1,units:0,batch_id:31,vat:14,pp:100},{item_id:302,packs:1,units:0,batch_id:32,vat:0,pp:50}]);
    assert.equal(s1.discount,4);assert.deepEqual(s1.payments,[{method:'cash',amount:160}]);
    // الإيصال: «ضريبة القيمة المضافة» بين الخصم والمجموع
    await page.waitForSelector('iframe.ag-receipt',{state:'attached'});
    assert.match(await receipt(),/4\.00 الخصم 14\.00 ضريبة القيمة المضافة 160\.00 المجموع 160\.00 المدفوع/);

    // الضريبة اتطبّقت على صنف من ساعة ما نزل: الدفتر بيرفض، والشاشة بتجيب النسبة الجديدة وبتقول، والحفظ التاني بيعدّي
    await code('303');await nRows(1);await totalIs('20.00');
    db.items[2].vat=5;
    await page.keyboard.press('KeyC');await pop('cash');await page.keyboard.press('Enter');
    await msgHas(/ضريبة صنف اتغيّرت من ساعة ما نزل: الإجمالي اتعدّل/);
    await totalIs('21.00');r=await rows();assert.equal(r[0][8],'1.000');assert.equal(db.sales.length,1,'ماتحفظتش بالإجمالي القديم');
    await noPop();
    await page.keyboard.press('KeyC');await pop('cash');assert.equal(await page.inputValue('[data-paid]'),'21.00');
    await page.keyboard.press('Enter');await noPop();await msgHas(/اتحفظت: فاتورة رقم S-2/);
    assert.equal(db.sales[1].lines[0].vat,5);

    // «خيارات ← تطبيق الضريبة المضافة على الصنف»: سؤال فارما فلاي، والسطر بيتحسب بالضريبة على طول
    await code('302');await nRows(1);await totalIs('50.00');
    await page.click('[data-opts]');await pop('opts');
    await page.click('.sa-pop[data-name="opts"] [data-o]:has-text("تطبيق الضريبة المضافة على الصنف")');
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/متأكد من تطبيق الضريبة المضافة على هذا الصنف؟ DEMOPLAIN TAB/);
    await page.keyboard.press('KeyY');
    await msgHas(/اتطبّقت «ضريبة بيع تجربة» 14% على الصنف/);
    assert.deepEqual(db.vatOn,[302]);
    await totalIs('57.00');r=await rows();assert.equal(r[0][8],'7.000');assert.equal(await vatBox(),'7.00');
    await page.keyboard.press('Shift+KeyX');
    const cx=await page.$('.sa-pop[data-name="ask"]');if(cx)await page.keyboard.press('KeyY');
    await nRows(0);

    // «تقرير ضريبة القيمة المضافة» من «الأصناف ← عمليات أخرى»: أعمدة فارما فلاي، والمرتجع بالسالب، والاجمالى = الفرق اللي عليك
    await page.click('.ag-menu[data-menu="1"] .ag-menu-btn');
    await page.$eval('.ag-menu[data-menu="1"] .ag-item[data-path="1.7.4"]',b=>b.click());
    assert.match(await page.textContent('.ag-win-bar b'),/تقرير ضريبة القيمة المضافة/);
    assert.equal(await page.isChecked('#rpVatAll'),false,'من الأول: اللي عليه ضريبة بس');
    await page.click('[data-act="show"]');
    await page.waitForSelector('.rg-table tbody tr');
    const heads=await page.$$eval('.rg-table thead th',l=>l.map(x=>x.textContent.replace(/ [▲▼]$/,'')));
    assert.deepEqual(heads,['كود البيع','التاريخ','الوقت','كود الصنف','الصنف','الكمية','الوحدات','سعر البيع','المجموع','VAT%','ضريبة المشتريات','ضريبة المبيعات','فرق الضريبة']);
    assert.equal(await page.$$eval('.rg-table tbody tr',t=>t.length),2);
    assert.equal(db.reps[0].all,false);assert.ok(db.reps[0].from&&db.reps[0].from_time==='00:00','بالتاريخ والوقت');
    await page.click('.rg [data-g="total"]');
    assert.equal(await page.textContent('.rg-table tfoot td:nth-child(13)'),'5.60','اجمالى فرق الضريبة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-rep-vat-1366.png')});
    assert.deepEqual(errs,[]);
    console.log('agza-sale-vat: OK');
  }catch(e){console.error(e);process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
