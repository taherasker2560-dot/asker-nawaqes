// «أجزا» الدفعة 132 (2026-12-12): «بحث عن مستند» زي فارما فلاي (TicketFinderForm) من «خيارات ← 9» في البيع والمرتجع: كود البيع أو التاريخ
// و«فيها صنف»، «نتيجة البحث عن مستند» (تحميل / بحث تاني / خروج)، والفاتورة بأصنافها واللي رجع منها: مرتجع مربوط بيها (نصيبه من خصمها،
// ومايعديش اللي فاضل)، آجل لو الفاتورة على عميل، «المتبقي كله»، طباعة، «بيع نفس الأصناف»، ورقم التعريف. الكاشير لأ.
// الدفتر (/rest/v1) مزيّف في الذاكرة بداتا مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const ITEMS={201:{id:201,name_en:'DEMOFLU 20 TAB',name_ar:null,pack_parts:3,price:30,onhand:16,batches:[{batch_id:12,expiry:'2028-01-31',qty:16}]},
    203:{id:203,name_en:'DEMOSYRUP 100ML',name_ar:null,pack_parts:1,price:10,onhand:40,batches:[{batch_id:31,expiry:'2027-09-30',qty:40}]}};
  // فاتورة 41: علبة و2 شريط (50) + 7 شراب (70) = 120، خصم 12 (10%)، ورجع منها شريط قبل كده. وتذكرة فارما فلاي 778 آجل على عميل
  const docs={
    41:{id:41,no:'S-2031-000041',pf:false,status:'posted',day:'2026-11-15',time:'10:05',customer_id:null,customer:null,by:'م. طاهر',note:null,
      subtotal:120,discount:12,vat:0,fee:0,total:108,paid:108,on_credit:0,refund:'cash',factor:0.9,back_net:108,back_wf:1,back_total:108,
      lines:[{line_id:401,item_id:201,name:'DEMOFLU 20 TAB',parts:3,unit:'شريط',sell_by_unit:true,variable:false,qty_units:5,unit_price:10.05,pack_price:30,line_total:50,expiry:'2028-01',vat_pct:0,returned:1,returned_value:9,returned_vat:0},
        {line_id:402,item_id:203,name:'DEMOSYRUP 100ML',parts:1,unit:null,sell_by_unit:false,variable:false,qty_units:7,unit_price:10,line_total:70,expiry:null,vat_pct:0,returned:0,returned_value:0,returned_vat:0}],
      returns:[{no:'SR-2031-000003',day:'2026-11-16',time:'09:00',total:9}]},
    42:{id:42,no:'778',pf:true,status:'posted',day:'2026-11-15',time:'18:40',customer_id:7,customer:'عميل تجربة',by:null,note:null,
      subtotal:20,discount:0,vat:0,fee:0,total:20,paid:0,on_credit:20,refund:'credit',factor:1,back_net:20,back_wf:1,back_total:20,
      lines:[{line_id:421,item_id:203,name:'DEMOSYRUP 100ML',parts:1,unit:null,sell_by_unit:false,variable:false,qty_units:2,unit_price:10,line_total:20,expiry:null,vat_pct:0,returned:0,returned_value:0,returned_vat:0}],returns:[]}};
  const db={docs,finds:[],returns:[],retPaths:[],pin:false,calls:[]};
  const row=d=>({id:d.id,no:d.no,pf:d.pf,day:d.day,time:d.time,customer:d.customer,by:d.by,total:d.total,credit:d.on_credit>0,lines:d.lines.length,
    items:d.lines.map(l=>l.name).join(' · '),returned:d.returns.reduce((s,r)=>s+r.total,0)});
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),m=req.method();
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(m+' '+p);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='demo.cashier'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'كاشير تجربة',role:'cashier',perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-2'].includes(auth))return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','شكرا لزيارتكم','',''],
      after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:10,pay_methods:[],coupons:false,pin_in_sales:db.pin});
    if(p==='/rpc/sale_pin_check')return body.p_pin==='4321'?json(200,{id:1,name:'موظف تجربة'}):json(400,{message:'رقم التعريف غير صحيح'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=ITEMS[Number(String(body.q).trim())];
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:it.price,variable_price:false,pass_through:false,
        track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
    if(p==='/item_barcodes'){const b={'6220000000203':203,'100203':203}[String(u.searchParams.get('barcode')).slice(3)];return json(200,b?[{item_id:b}]:[])}
    if(p==='/rpc/find_sale_doc'){const q=body.p;db.finds.push(q);
      if(auth==='Bearer tok-2')return json(403,{message:'مش مسموح: دورك (cashier) مايقدرش يعمل كده'});
      if(!q.q&&!q.day)return json(400,{message:'اكتب كود البيع أو اختار التاريخ'});
      let list=Object.values(docs);
      if(q.q)list=list.filter(d=>d.no===q.q||d.no.replace(/^S-\d+-0*/,'')===q.q);else list=list.filter(d=>d.day===q.day);
      if(q.item)list=list.filter(d=>d.lines.some(l=>String(l.item_id)===q.item||l.name.toLowerCase().startsWith(q.item.toLowerCase())));
      return json(200,list.sort((a,b)=>b.time.localeCompare(a.time)).map(row))}
    if(p==='/rpc/sale_doc'){const d=docs[body.p_id];return d?json(200,JSON.parse(JSON.stringify(d))):json(400,{message:'Sales Ticket not found: الفاتورة مش موجودة'})}
    // المرتجع المربوط بالفاتورة زي ph.post_sale_return: مايعديش اللي فاضل، والقيمة بنصيبها من خصم الفاتورة
    if(p==='/rpc/post_sale_return'||p==='/rpc/post_sale_return_pin'){const s=body.p,d=docs[s.sale_id];
      if(p==='/rpc/post_sale_return_pin'&&s.pin!=='4321')return json(400,{message:'رقم التعريف غير صحيح'});
      if(!d)return json(400,{message:'الفاتورة مش موجودة'});
      let tot=0;
      for(const x of s.lines){const l=d.lines.find(y=>y.line_id===x.sale_line_id);
        if(!(x.qty_units>0)||l.returned+x.qty_units>l.qty_units)return json(400,{message:`مايتنفعش ترجّع ${x.qty_units} (اتباع ${l.qty_units} ورجع قبل كده ${l.returned})`});
        tot+=Math.round(l.line_total*x.qty_units/l.qty_units*d.factor*100)}
      s.lines.forEach(x=>{const l=d.lines.find(y=>y.line_id===x.sale_line_id);l.returned+=x.qty_units;l.returned_value+=Math.round(l.line_total*x.qty_units/l.qty_units*d.factor*100)/100});
      db.returns.push(s);db.retPaths.push(p);
      const no='SR-2031-0000'+(9+db.returns.length);d.returns.push({no,day:'2026-11-20',time:'12:00',total:tot/100});
      return json(200,{return_id:db.returns.length,no,total:tot/100,vat:0,discount:0,repeat:false,employee:p==='/rpc/post_sale_return_pin'?'موظف تجربة':undefined})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const route=ctx=>ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    let page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const gone=name=>page.waitForFunction(n=>!document.querySelector(`.sa-pop[data-name="${n}"]`),name);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const errHas=(name,re)=>page.waitForFunction(([n,s])=>new RegExp(s).test(document.querySelector(`.sa-pop[data-name="${n}"] .sa-err`).textContent),[name,re.source]);
    const cells=sel=>page.$$eval(sel,t=>t.map(r=>[...r.children].map(c=>c.textContent.trim()).join(' | ').trim()));
    const D='.sa-pop[data-name="doc"]';
    const sumIs=t=>page.waitForFunction(([s,t])=>document.querySelector(s+' [data-sum]').textContent===t,[D,t]);
    const find=async()=>{await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit9');await pop('find')};
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');

    // «خيارات ← 9 بحث عن مستند»: كود البيع والتاريخ (النهارده) و«فيها صنف»، والمؤشر في الكود
    await page.click('[data-opts]');await pop('opts');
    assert.match(await page.textContent('.sa-pop[data-name="opts"]'),/بحث عن مستند\s*9/);
    await page.keyboard.press('Digit9');await pop('find');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-fq')),true,'المؤشر في كود البيع');
    assert.match(await page.inputValue('.sa-pop[data-name="find"] [data-fd]'),/^\d{4}-\d{2}-\d{2}$/,'التاريخ النهارده');
    await page.fill('.sa-pop[data-name="find"] [data-fd]','');await page.keyboard.press('Enter');
    await errHas('find',/اكتب كود البيع أو اختار التاريخ/);
    // اليوم + «فيها صنف»: فاتورتين، الأحدث فوق
    await page.fill('.sa-pop[data-name="find"] [data-fd]','2026-11-15');await page.fill('.sa-pop[data-name="find"] [data-fi]','demosy');
    await page.focus('.sa-pop[data-name="find"] [data-fi]');await page.keyboard.press('Enter');
    await pop('found');
    assert.deepEqual(db.finds.at(-1),{q:'',day:'2026-11-15',item:'demosy'});
    assert.match(await page.textContent('.sa-fwhat'),/فاتورة · يوم 2026-11-15 · فيها «demosy»/);
    assert.deepEqual(await cells('.sa-found tbody tr'),['778فارما فلاي | 2026-11-15 | 18:40 | عميل تجربة | 1DEMOSYRUP 100ML | 20.00 |',
      'S-2031-000041 | 2026-11-15 | 10:05 | نقدي | 2DEMOFLU 20 TAB · DEMOSYRUP 100ML | 108.00 | 9.00']);
    if(shots){await page.screenshot({path:path.join(shots,'agza-finddoc-found-1366.png')});}
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.$eval('.sa-found tbody tr.on',r=>r.getAttribute('data-k')),'1');
    await page.keyboard.press('Enter');await gone('found');await pop('doc');

    // الفاتورة: التفاصيل، واللي رجع قبل كده، والسطور (الأجزاء خانة لوحدها للصنف اللي بيتباع بيها)
    assert.match(await page.textContent(D+' .sa-popbar b'),/فاتورة مبيعات S-2031-000041/);
    const hd=await page.textContent(D+' .sa-dochd');
    for(const t of ['2026-11-15 10:05','نقدي','البائع: م. طاهر','الإجمالي 108.00 · خصم 12.00'])assert.ok(hd.includes(t),t);
    assert.match(await page.textContent(D+' .sa-docret'),/رجع منها قبل كده: SR-2031-000003 \(2026-11-16\) بـ 9\.00/);
    assert.deepEqual(await cells(D+' tbody tr'),['201 | DEMOFLU 20 TAB | 1 و2 شريط | 30.00 | 50.00 | 01/2028 | 1 شريط |','203 | DEMOSYRUP 100ML | 7 | 10.00 | 70.00 |  |  |']);
    assert.equal(await page.$$eval(D+' tbody tr:first-child input',x=>x.length),2,'علب وأجزاء');
    assert.equal(await page.$$eval(D+' tbody tr:last-child input',x=>x.length),1,'علب بس');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-bp')),'0','المؤشر في أول خانة مرتجع');
    assert.match(await page.textContent(D+' .sa-acts'),/مرتجع نقدي \(F10\)/);
    assert.equal(await page.$(D+' [data-rr]'),null,'مفيش آجل: الفاتورة من غير عميل');
    // علبة (3) + شريط = 4 من 201 (50 × 4/5 × 0.9 = 36)، و3 شراب (70 × 3/7 × 0.9 = 27)
    await page.keyboard.type('1');await sumIs('27.00');
    await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-bu')),'0');
    await page.keyboard.type('1');await sumIs('36.00');
    await page.keyboard.press('Enter');await page.keyboard.type('8');await sumIs('108.00');
    await page.keyboard.press('F10');await errHas('doc',/مايتنفعش ترجّع أكتر من 7 من DEMOSYRUP 100ML/);
    assert.equal(db.returns.length,0,'ماتبعتش');
    await page.fill(D+' [data-bp="1"]','3');await sumIs('63.00');
    if(shots){await page.screenshot({path:path.join(shots,'agza-finddoc-doc-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-finddoc-doc-412.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'مفيش سكرول بالعرض على 412');
      await page.setViewportSize({width:1366,height:768});}
    await page.keyboard.press('F10');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/حفظ مرتجع نقدي من الفاتورة S-2031-000041 بـ 63\.00؟/);
    await page.keyboard.press('KeyY');await gone('doc');
    assert.equal(db.returns.length,1);
    const r1=db.returns[0];
    assert.deepEqual({sale_id:r1.sale_id,refund:r1.refund,lines:r1.lines},{sale_id:41,refund:'cash',lines:[{sale_line_id:401,qty_units:4},{sale_line_id:402,qty_units:3}]});
    assert.match(r1.client_uuid,/^[0-9a-f-]{36}$/);
    await msgHas(/اتحفظ: مرتجع رقم SR-2031-000010 من الفاتورة S-2031-000041 · الإجمالي 63\.00/);

    // تاني بالكود (الرقم بس): الصنف اللي رجع كله «رجعت كلها»، و«المتبقي كله»، وطباعة، و«بيع نفس الأصناف»
    await find();
    assert.equal(await page.inputValue('.sa-pop[data-name="find"] [data-fi]'),'demosy','البحث اللي فات فاضل');
    // «فيها صنف» بباركود العلبة أو بملصقها: السؤال بيروح بكود الصنف، والكلام المكتوب زي ما هو
    for(const t of ['6220000000203','1002030729']){await page.fill('.sa-pop[data-name="find"] [data-fq]','');await page.fill('.sa-pop[data-name="find"] [data-fd]','2026-11-15');await page.fill('.sa-pop[data-name="find"] [data-fi]',t);
      await page.focus('.sa-pop[data-name="find"] [data-fi]');await page.keyboard.press('Enter');await pop('found');assert.deepEqual(db.finds.at(-1),{q:'',day:'2026-11-15',item:'203'},t);assert.match(await page.textContent('.sa-fwhat'),new RegExp('فيها «'+t+'»'));
      await page.keyboard.press('Escape');await gone('found');await find();assert.equal(await page.inputValue('.sa-pop[data-name="find"] [data-fi]'),t)}
    await page.fill('.sa-pop[data-name="find"] [data-fi]','');await page.fill('.sa-pop[data-name="find"] [data-fq]','41');await page.keyboard.press('Enter');
    await pop('found');assert.deepEqual(db.finds.at(-1),{q:'41',day:'',item:''});
    await page.keyboard.press('Enter');await pop('doc');
    assert.deepEqual(await cells(D+' tbody tr'),['201 | DEMOFLU 20 TAB | 1 و2 شريط | 30.00 | 50.00 | 01/2028 | 1 و2 شريط | رجعت كلها','203 | DEMOSYRUP 100ML | 7 | 10.00 | 70.00 |  | 3 |']);
    assert.equal(await page.$eval(D+' tbody tr:first-child',r=>r.className),'none');
    await page.click(D+' [data-all]');await sumIs('36.00');assert.equal(await page.inputValue(D+' [data-bp="1"]'),'4');
    await page.click(D+' [data-print]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/S-2031-000041/.test(f.contentDocument.body.innerText)&&/DEMOSYRUP 100ML/.test(f.contentDocument.body.innerText)});
    assert.ok(await page.$(D),'الطباعة مابتقفلش الفاتورة');
    await page.click(D+' [data-sell]');await gone('doc');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===2);
    await msgHas(/اتنقل 2 صنف من الفاتورة S-2031-000041/);
    assert.deepEqual(await page.$$eval('.sa-rows tr',t=>t.map(r=>[r.children[1].textContent.trim(),r.children[3].textContent.trim(),r.children[4].textContent.trim()])),[['201','1','2'],['203','7','0']]);

    // تذكرة فارما فلاي آجل على عميل: «مرتجع آجل» هو الأساسي (F10)، و«لا» في السؤال = مفيش مرتجع
    await find();await page.fill('.sa-pop[data-name="find"] [data-fq]','778');await page.keyboard.press('Enter');
    await pop('found');assert.match(await page.textContent('.sa-found tbody'),/فارما فلاي/);
    await page.keyboard.press('Enter');await pop('doc');
    assert.match(await page.textContent(D+' .sa-popbar b'),/تذكرة فارما فلاي 778/);
    assert.match(await page.textContent(D+' .sa-dochd'),/آجل: عميل تجربة/);
    assert.equal(await page.textContent(D+' .sa-acts .sa-ok'),'مرتجع آجل (F10)');
    await page.keyboard.type('1');await sumIs('10.00');
    await page.keyboard.press('F10');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/حفظ مرتجع آجل على حساب عميل تجربة من الفاتورة 778 بـ 10\.00؟/);
    await page.keyboard.press('KeyN');await gone('ask');assert.ok(await page.$(D),'«لا»: الفاتورة لسه مفتوحة');
    assert.equal(db.returns.length,1);
    await page.keyboard.press('Escape');await gone('doc');

    // مش موجود: «بحث تاني» بيرجع للبحث
    await find();await page.fill('.sa-pop[data-name="find"] [data-fq]','999');await page.keyboard.press('Enter');
    await pop('found');assert.match(await page.textContent('.sa-pop[data-name="found"]'),/مفيش فاتورة بيع: كود البيع 999/);
    await page.keyboard.press('Enter');await gone('found');await pop('find');
    await page.keyboard.press('Escape');await gone('find');

    // شاشة المرتجعات + «استخدام رقم التعريف فى المبيعات»: مفيش «بيع نفس الأصناف»، والمرتجع باسم الموظف
    db.pin=true;await ctx.close();
    const ctx3=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx3);
    page=await ctx3.newPage();page.on('pageerror',e=>errs.push(e.message));
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مرتجعات');
    await page.waitForTimeout(300);
    await find();await page.fill('.sa-pop[data-name="find"] [data-fq]','S-2031-000041');await page.keyboard.press('Enter');
    await pop('found');await page.keyboard.press('Enter');await pop('doc');
    assert.equal(await page.$(D+' [data-sell]'),null,'المرتجعات: مفيش بيع');
    await page.keyboard.type('2');await sumIs('18.00');
    await page.keyboard.press('F10');await pop('ask');await page.keyboard.press('KeyY');await pop('pin');
    await page.keyboard.type('4321');await page.keyboard.press('Enter');await gone('doc');
    assert.equal(db.retPaths.at(-1),'/rpc/post_sale_return_pin');assert.equal(db.returns.at(-1).pin,'4321');
    assert.deepEqual(db.returns.at(-1).lines,[{sale_line_id:402,qty_units:2}]);
    await msgHas(/اتحفظ: مرتجع رقم SR-2031-000011 من الفاتورة S-2031-000041 · الإجمالي 18\.00 · باسم موظف تجربة/);

    // الكاشير: مش مسموح
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const pg2=await ctx2.newPage();pg2.on('pageerror',e=>errs.push(e.message));
    await pg2.goto(base+'agza.html');await pg2.waitForSelector('#login:not(.hidden)');
    await pg2.fill('#loginUser','demo.cashier');await pg2.fill('#loginPass','test-pass-2');await pg2.click('#loginForm button[type=submit]');
    await pg2.waitForSelector('#app:not(.hidden)');await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    await pg2.click('[data-opts]');await pg2.waitForSelector('.sa-pop[data-name="opts"]');await pg2.keyboard.press('Digit9');
    await pg2.waitForFunction(()=>/غير مسموح لك البحث عن مستند/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await pg2.$('.sa-pop[data-name="find"]'),null);
    await ctx2.close();await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «بحث عن مستند» (خيارات ← 9): code / day / item, results, the sale with what came back, linked return (cash, credit, over-limit, PIN), all left, print, sell again, cashier denied, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
