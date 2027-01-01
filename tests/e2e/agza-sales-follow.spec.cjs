// «أجزا» المرحلة 3 (2026-12-07): شاشة «متابعة المبيعات» (Ctrl+M) في agza.html. الدفتر (/rest/v1) مزيّف في الذاكرة بفواتير وعملاء وأصناف
// مصنوعين: مفيش PostgreSQL ولا أي طلب بره. بيجرب: فتح الشاشة على يوم الصيدلية وإجماليه، سطور الفاتورة بالأسهم، فلتر النوع، العميل بالاسم
// (قايمة اختيار) وبالكود، الصنف، رقم الفاتورة، الفترة، «النهارده»، الكاشير مايفتحهاش، وعرض 412. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: يوم الصيدلية 2026-12-06، وفاتورتين بيع (نقدي وآجل) ومرتجع في اليوم ده، وفاتورة قبله بيوم
function fakeBooks(){
  const items=[{id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:3},{id:202,name_en:'DEMOGEL 50G',name_ar:null,pack_parts:1}];
  const custs=[{id:7,name:'عميل تجربة',phone:'201000000007'},{id:9,name:'عميل تاني',phone:'201000000009'},{id:11,name:'مدام سعاد',phone:'201000000011'},{id:13,name:'زبون القياس (500)جنيه',phone:'201000000013'}];
  // السعر على السطر بعد العرض (زي الدفتر)، والنسبة جنبه
  const L=(id,units,price,total,exp,off)=>{const it=items.find(i=>i.id===id);return {item_id:id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,unit_name:'شريط',qty_units:units,unit_price:price,line_total:total,expiry:exp,content_of:null,offer_pct:off==null?null:off}};
  const docs=[
    {kind:'sale',id:1,no:'S-2026-000001',legacy_no:'4001',at:'2026-12-06T08:00:00Z',day:'2026-12-06',customer_id:null,total:27.5,paid:27.5,on_credit:0,discount:0,subtotal:27.5,
      by:'كاشير تجربة',lines:[L(201,2,3.3333,20,'2027-03-31'),L(202,1,7.5,7.5,null,10)],payments:[{method:'كاش',amount:27.5}]},
    {kind:'sale',id:2,no:'S-2026-000002',legacy_no:'4002',at:'2026-12-06T09:00:00Z',day:'2026-12-06',customer_id:7,total:30,paid:0,on_credit:30,discount:2,subtotal:32,
      by:'كاشير تجربة',emp:'موظف تجربة',lines:[L(201,3,10,30,'2028-01-31')],payments:[],note:'يدفع آخر الشهر'},   // اتحفظت برقم التعريف
    {kind:'return',id:1,no:'SR-2026-000001',legacy_no:null,at:'2026-12-06T10:00:00Z',day:'2026-12-06',customer_id:null,total:30,paid:0,on_credit:0,discount:0,refund:'cash',
      by:'صيدلي تجربة',lines:[{item_id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:3,unit_name:'شريط',qty_units:3,unit_price:null,line_total:30,expiry:'2028-01-31',content_of:null}]},
    {kind:'sale',id:3,no:'S-2026-000003',legacy_no:'4003',at:'2026-12-05T07:00:00Z',day:'2026-12-05',customer_id:11,total:12.5,paid:12.5,on_credit:0,discount:0,subtotal:12.5,
      by:'كاشير تجربة',lines:[L(202,1,12.5,12.5,null)],payments:[{method:'كاش',amount:12.5}]}];
  // يوم زحمة (2026-12-04) للقياس بس: 40 فاتورة آجل بأرقام كبيرة واسم طويل
  for(let i=0;i<40;i++)docs.push({kind:'sale',id:100+i,no:'S-2026-000'+(100+i),legacy_no:null,at:'2026-12-04T'+String(7+(i%12)).padStart(2,'0')+':'+String(i).padStart(2,'0')+':00Z',day:'2026-12-04',
    customer_id:null,customer_name:'عميل تجربة(اسمملزوقطويلجداللقياسبس)1500جنيه',total:12345.67,paid:2345.67,on_credit:10000,discount:0,subtotal:12345.67,by:'كاشير تجربة',lines:[L(202,1,12345.67,12345.67,null)],payments:[{method:'كاش',amount:2345.67}]});
  const db={docs,follows:[],calls:[]};
  const cname=id=>(custs.find(c=>c.id===id)||{}).name||null;
  function follow(p){
    let from=p.from||'2026-12-06',to=p.to||from;if(to<from)[from,to]=[to,from];
    let m=docs.filter(d=>d.day>=from&&d.day<=to);
    if(p.kind==='return')m=m.filter(d=>d.kind==='return');else if(p.kind==='cash')m=m.filter(d=>d.kind==='sale'&&!d.on_credit);else if(p.kind==='credit')m=m.filter(d=>d.kind==='sale'&&d.on_credit>0);
    if(p.customer_id)m=m.filter(d=>d.customer_id===p.customer_id);
    if(p.item_id)m=m.filter(d=>d.lines.some(l=>l.item_id===p.item_id));
    if(p.q)m=m.filter(d=>d.no.toUpperCase().includes(String(p.q).toUpperCase())||d.legacy_no===p.q);
    // زي الدفتر: آخر «الحد» من اللي طابق، من الأقدم للأحدث
    m=m.slice().sort((a,b)=>b.at.localeCompare(a.at));const shown=m.slice(0,p.limit).reverse();
    const itemsDisc=d=>d.kind!=='sale'?0:Math.round(d.lines.reduce((x,l)=>x+(l.offer_pct?Math.round(l.line_total/(1-l.offer_pct/100)*100)/100-l.line_total:0),0)*100)/100;
    const sales=m.filter(d=>d.kind==='sale'),rets=m.filter(d=>d.kind==='return'),sum=a=>a.reduce((x,d)=>x+d.total,0);
    return {from,to,kind:p.kind||'all',limit:p.limit,n:m.length,sales_n:sales.length,sales_total:sum(sales),on_credit:sales.reduce((x,d)=>x+d.on_credit,0),returns_n:rets.length,returns_total:sum(rets),
      rows:shown.map(d=>({kind:d.kind,id:d.id,no:d.no,legacy_no:d.legacy_no,at:d.at,day:d.day,customer_id:d.customer_id,customer:d.customer_name||cname(d.customer_id),subtotal:d.kind==='sale'?d.subtotal:d.total,total:d.total,paid:d.paid,on_credit:d.on_credit,discount:d.discount,items_discount:itemsDisc(d),refund:d.refund||null,note:d.note||null,by_name:d.by,emp:d.emp||null}))};
  }
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(req.method()+' '+p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'م. طاهر',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','شكرا لزيارتكم','',''],after_cash:false,after_credit:false,copies:1,order:'sale'});
    if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة',name_en:'Test Pharmacy',address:'شارع تجربة',city:'المركز',tel:'0100000000',tel2:null,logo:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'});
    if(p==='/rpc/sales_follow'&&db.slow)await new Promise(r=>setTimeout(r,db.slow));
    if(p==='/rpc/sales_follow'){
      if(auth!=='Bearer tok-owner')return json(403,{message:'مش مسموح: دورك (cashier) مايقدرش يعمل كده'});
      db.follows.push(body.p);return json(200,follow(body.p));
    }
    if(p==='/rpc/sales_follow_items'){
      db.itemCalls=(db.itemCalls||[]).concat([body.p]);
      return json(200,{from:'2026-12-06',to:'2026-12-06',n:2,rows:[
        {kind:'sale',no:'S-2026-000001',day:'2026-12-06',time:'09:00',name:'DEMOGEL 50G',price:10,packs:2,units:0,parts:1,offer:25,after:7.5,doc_pct:0,value:15,total:15},
        {kind:'return',no:'SR-2026-000001',day:'2026-12-06',time:'11:00',name:'DEMOFLU 20 TAB',price:20,packs:0,units:-1,parts:2,offer:0,after:20,doc_pct:0,value:-10,total:-10}]});
    }
    if(p==='/rpc/sale_follow_detail'){
      const d=docs.find(x=>x.kind===body.p_kind&&x.id===body.p_id);if(!d)return json(200,null);
      return json(200,{kind:d.kind,id:d.id,no:d.no,legacy_no:d.legacy_no,at:d.at,day:d.day,customer_id:d.customer_id,customer:cname(d.customer_id),by:d.by,
        subtotal:d.subtotal,discount:d.discount,total:d.total,paid:d.paid,on_credit:d.on_credit,note:d.note||null,refund:d.refund||null,sale_no:null,
        payments:d.payments||[],lines:d.lines});
    }
    if(p==='/v_customer_pick'){
      const or=sp.get('or'),and=sp.get('and')||'';let rows=custs;
      if(or){const t=/legacy_id\.eq\.(\d+)/.exec(or)[1];rows=rows.filter(c=>c.legacy_id===t||c.id===Number(t))}
      else{const ts=[...and.matchAll(/name\.ilike\.\*(.*?)\*/g)].map(x=>x[1]);rows=rows.filter(c=>ts.every(t=>c.name.includes(t)||c.phone.includes(t)))}
      return json(200,rows);
    }
    if(p==='/v_item_list'){
      const id=sp.get('id'),and=sp.get('and')||'';let rows=items;
      if(id&&id.startsWith('eq.'))rows=rows.filter(i=>i.id===Number(id.slice(3)));
      else if(id&&id.startsWith('in.('))rows=rows.filter(i=>id.slice(4,-1).split(',').includes(String(i.id)));
      else{const ts=[...and.matchAll(/name_en\.ilike\.\*(.*?)\*/g)].map(x=>x[1].toLowerCase());rows=rows.filter(i=>ts.every(t=>i.name_en.toLowerCase().includes(t)||(i.name_ar||'').includes(t)))}
      return json(200,rows);
    }
    if(p==='/item_barcodes')return json(200,['eq.100201','eq.6220000000201'].includes(sp.get('barcode'))?[{item_id:201}]:[]);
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
    const rowNos=()=>page.$$eval('#sfRows tr',t=>t.map(r=>r.children[1].textContent.trim()));
    const rowsAre=nos=>page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('#sfRows tr')].map(r=>r.children[1].textContent.trim()))===JSON.stringify(n),nos);
    const detailHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#sfDetail h4')?document.querySelector('#sfDetail h4').textContent:''),re.source);
    const sumHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#sfSum').textContent),re.source);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#sfMsg').textContent),re.source);
    const last=()=>db.follows[db.follows.length-1];
    await login(page,'taher','test-pass-1');

    // Ctrl+M: «متابعة المبيعات»، على يوم الصيدلية: فاتورتين ومرتجع، من الأقدم للأحدث زي فارما فلاي، وإجماليهم
    await page.keyboard.press('Control+KeyM');
    await page.waitForSelector('#sfRows tr');
    assert.match(await page.textContent('.ag-win-bar b'),/متابعة المبيعات/);
    await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);
    await sumHas(/عدد الفواتير 2 · المبيعات 57\.50 · منها آجل 30\.00 · المرتجعات 1 بقيمة 30\.00 · الصافي 27\.50/);
    assert.equal(await page.inputValue('#sfFrom'),'2026-12-06');assert.equal(await page.inputValue('#sfTo'),'2026-12-06');
    assert.deepEqual(await page.$$eval('.sf-grid thead th',h=>h.map(x=>x.textContent)),['النوع','الرقم','الوقت','العميل','الإجمالي','المدفوع','الآجل',
      'خصم الفاتورة','نسبة الخصم','خصم الأصناف','النسبة الكلية','البائع','المذكرة']);
    assert.deepEqual(await page.$$eval('#sfRows tr',t=>t.map(r=>[r.children[0].textContent,r.children[3].textContent,r.children[4].textContent])),
      [['نقدي','—','27.50'],['آجل','عميل تجربة','30.00'],['مرتجع','—','−30.00']]);
    // خصم الفاتورة ونسبته من قبل الخصم، خصم الأصناف (العرض 10٪ على سطر 7.50 = 0.83)، النسبة الكلية، البائع والمذكرة
    assert.deepEqual(await page.$$eval('#sfRows tr',t=>t.map(r=>[...r.children].slice(7).map(c=>c.textContent))),
      [['0.00','0.00%','0.83','2.93%','كاشير تجربة',''],['2.00','6.25%','0.00','6.25%','موظف تجربة كاشير تجربة','يدفع آخر الشهر'],['—','—','—','—','صيدلي تجربة','']]);
    assert.equal(await page.$eval('#sfRows tr:nth-child(1) td:nth-child(3)',e=>e.textContent),'10:00','يوم واحد: الساعة بس، بتوقيت القاهرة');
    assert.equal(await page.$eval('#sfRows tr:nth-child(2) td:nth-child(12) small',e=>e.title),'المستخدم','رقم التعريف: الموظف، وتحته المستخدم اللي كان فاتح');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'sfCust','المؤشر في خانة العميل');
    assert.equal(db.follows[0].from,null,'أول فتحة من غير تاريخ: الدفتر يختار يوم الصيدلية');
    assert.equal(db.follows[0].limit,2000,'لحد 2000 فاتورة بدل أحدث 200');

    // آخر صف (أحدث فاتورة) معلّم وسطوره ظاهرة (المرتجع)، والأسهم بتنقل لفاتورة ورا فاتورة
    await detailHas(/مرتجع SR-2026-000001/);
    assert.match(await page.textContent('#sfDetail'),/رجّعت كاش/);
    await page.keyboard.press('ArrowUp');await detailHas(/فاتورة بيع S-2026-000002 رقمها في فارما فلاي 4002/);
    let d=await page.textContent('#sfDetail');
    assert.match(d,/العميل عميل تجربة/);assert.match(d,/الكاشير كاشير تجربة/);assert.match(d,/آجل على العميل30\.00/);assert.match(d,/مذكرة: يدفع آخر الشهر/);
    // راس الجدولين بمقاس شاشات الأصناف (كان 48 و63 بكسل، 2026-12-23)
    for(const t of ['.sf-grid','.sf-lines'])assert.ok(await page.$eval(t+' thead',h=>Math.round(h.getBoundingClientRect().height))<=42,'راس '+t+' سم ونص');
    assert.deepEqual(await page.$$eval('.sf-lines thead th',h=>h.map(x=>x.textContent)),['م','الكود','اسم الصنف','علب : وحدات','سعر العلبة','خصم الصنف','السعر بعد الخصم','الصلاحية','المجموع']);
    assert.deepEqual(await page.$$eval('.sf-lines tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim().replace(/\s+/g,' ')))),
      [['1','201','DEMOFLU 20 TABديموفلو','1 : 0','30.00','0.00%','30.00','01/2028','30.00']],'سطر الفاتورة: «علب : وحدات» وسعر العلبة وصلاحيتها');
    await page.keyboard.press('ArrowUp');await detailHas(/S-2026-000001/);
    assert.deepEqual(await page.$$eval('.sf-lines tbody tr',t=>t.map(r=>[...r.children].slice(3).map(c=>c.textContent))),
      [['0 : 2','10.00','0.00%','10.00','03/2027','20.00'],['1','8.33','10.00%','7.50','—','7.50']],'أقل من علبة «0 : 2»، والعرض: سعر العلبة قبله ونسبته والسعر بعده');
    assert.match(await page.textContent('#sfDetail'),/مدفوع كاش27\.50/);
    // السطور بتبدأ من الشمال: «م» والكود والاسم باينين (الزيادة بتتسحب يمين)
    assert.ok(await page.evaluate(()=>document.querySelector('.sf-lines th').getBoundingClientRect().left>=document.querySelector('.sf-linewrap').getBoundingClientRect().left-1),'أول عمود في السطور باين');
    await page.keyboard.press('ArrowUp');       // أول صف: مابيتعداش
    assert.equal(await page.$$eval('#sfRows tr.sel',t=>t.length),1);
    assert.equal(await page.$eval('#sfRows tr.sel td:nth-child(2)',e=>e.textContent),'S-2026-000001');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-follow-1366.png')});

    // الطباعة زي فارما فلاي: «طباعة فاتورة» = الفاتورة المعلّمة، «طباعة تقرير مبيعات فترة» = القايمة بعنوانها، «طباعة ايصال» = إيصال البيع
    await page.evaluate(()=>{window.__pr=[];window.print=()=>{const el=document.querySelector('.cd-print');window.__pr.push([el.id||el.className.replace(' cd-print',''),el.innerText.replace(/\s+/g,' ')])}});
    await page.click('[data-act="pinv"]');
    // فاتورة من غير عميل: «لطباعة اسم على الفاتورة؟» (فارما فلاي)، والاسم اللي بيتكتب بيتطبع عليها
    await page.waitForSelector('.sf-ask [data-name]');assert.match(await page.textContent('.sf-ask'),/لطباعة اسم على الفاتورة؟/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-follow-askname.png')});
    await page.keyboard.type('اسم تجربة');await page.keyboard.press('Enter');
    assert.equal(await page.$('.sf-ask'),null);
    // الفاتورة الكبيرة: رأس المنشأة واللوجو، نوع البيع، السطور والإجمالي بالحروف
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/فاتورة مبيعات نقدية/.test(f.contentDocument.body.innerText)});
    const big=await page.$eval('iframe.ag-receipt',f=>({t:f.contentDocument.body.innerText.replace(/\s+/g,' '),logo:!!f.contentDocument.querySelector('.fh img'),page:f.contentDocument.querySelector('style').textContent.slice(0,30)}));
    assert.match(big.t,/صيدلية تجربة Test Pharmacy/);assert.match(big.t,/S-2026-000001/);assert.match(big.t,/2 DEMOGEL 50G 7\.50 1 7\.50/);assert.match(big.t,/فقط سبعة وعشرون جنيه وخمسون قرش لا غير/);assert.match(big.t,/اسم العميل: اسم تجربة/);
    assert.equal(big.logo,true);assert.match(big.page,/148mm 210mm/);
    await page.click('[data-act="prep"]');
    let pr=await page.evaluate(()=>window.__pr.pop());
    assert.equal(pr[0],'sf-sheet');assert.match(pr[1],/صيدلية تجربة/);assert.match(pr[1],/تقرير مبيعات فترة من 2026-12-06 الى 2026-12-06/);
    assert.match(pr[1],/S-2026-000001.*S-2026-000002.*SR-2026-000001/,'القايمة من الأقدم');
    assert.equal(await page.$('.sf-sheet'),null,'ورقة التقرير اتشالت بعد الطباعة');
    assert.equal(await page.$$eval('[id="sfRows"]',t=>t.length),1);
    // «بالأصناف»: سطر لكل صنف بنفس فلاتر البحث اللي على الشاشة
    await page.click('[data-act="pitems"]');await page.waitForFunction(()=>window.__pr.length===1);
    pr=await page.evaluate(()=>window.__pr.pop());
    assert.match(pr[1],/تقرير مبيعات فترة بالأصناف من 2026-12-06 الى 2026-12-06/);assert.match(pr[1],/S-2026-000001\s*06\/12\/2026\s*09:00\s*DEMOGEL 50G\s*10\.00\s*2\s*25%\s*7\.50/);
    assert.deepEqual(db.itemCalls.at(-1),db.follows.at(-1),'نفس فلتر المتابعة');
    await page.click('[data-act="prc"]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&f.contentDocument&&f.contentDocument.body&&/Ticket ID: S-2026-000001/.test(f.contentDocument.body.innerText.replace(/\s+/g," "))});
    const rc=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    assert.match(rc,/مبيعات نقدية/);assert.match(rc,/Ticket ID: S-2026-000001/);assert.match(rc,/DEMOGEL 50G 7\.50 1 7\.50/);assert.match(rc,/شكرا لزيارتكم/);

    // مرتجع اتقرّب لفوق (47.99 رجعت 48.00): الإيصال بيقول الفرق «زيادة»، زي إيصال الحفظ
    const rb=db.docs.find(d=>d.no==='SR-2026-000001'),was=JSON.stringify(rb);rb.total=30;rb.lines[0].line_total=29.99;
    await page.click('#sfRows tr:has-text("SR-2026-000001")');await page.click('[data-act="prc"]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&f.contentDocument&&f.contentDocument.body&&/SR-2026-000001/.test(f.contentDocument.body.innerText)});
    assert.match(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' ')),/(زيادة 0\.01|0\.01 زيادة)/);
    Object.assign(rb,JSON.parse(was));

    // النوع: آجل بس، ومرتجع بس، ونقدي بس (F2 يبحث)
    await page.selectOption('#sfKind','credit');await page.keyboard.press('F2');await rowsAre(['S-2026-000002']);
    assert.equal(last().kind,'credit');await sumHas(/عدد الفواتير 1 · المبيعات 30\.00 · منها آجل 30\.00 · الصافي 30\.00/);
    await page.selectOption('#sfKind','return');await page.keyboard.press('F2');await rowsAre(['SR-2026-000001']);
    await sumHas(/عدد الفواتير 0 · المبيعات 0\.00 · المرتجعات 1 بقيمة 30\.00 · الصافي -30\.00/);
    await page.selectOption('#sfKind','cash');await page.keyboard.press('F2');await rowsAre(['S-2026-000001']);
    // «النهارده» يرجّع كل الفلاتر
    await page.click('[data-act="today"]');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);
    assert.equal(await page.inputValue('#sfKind'),'all');assert.equal(db.follows[db.follows.length-1].kind,'all');

    // العميل بجزء من الاسم: اتنين بيتطابقوا ← قايمة اختيار (↓ وEnter)، وبعدها الفلتر بيشتغل
    await page.click('#sfCust');await page.keyboard.type('عميل');await page.keyboard.press('Enter');
    await page.waitForSelector('#sfPick:not(.hidden) li');
    assert.deepEqual(await page.$$eval('#sfPick li span',t=>t.map(x=>x.textContent)),['عميل تجربة','عميل تاني']);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#sfPick').classList.contains('hidden'));
    assert.ok(await page.$('.ag-win'),'Esc قفل القايمة بس، مش الشباك');
    await page.keyboard.press('Enter');await page.waitForSelector('#sfPick:not(.hidden) li');
    await page.keyboard.press('Enter');await rowsAre(['S-2026-000002']);
    assert.equal(last().customer_id,7);assert.equal(await page.inputValue('#sfCust'),'عميل تجربة');
    // الفلتر مش بيفضل لو الخانة اتمسحت
    await page.fill('#sfCust','');await page.keyboard.press('Enter');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);
    assert.equal(last().customer_id,null);
    // العميل بكوده، ومفيش عميل
    await page.fill('#sfCust','7');await page.keyboard.press('Enter');await rowsAre(['S-2026-000002']);assert.equal(last().customer_id,7);
    // اسم فيه قوس: بيتلاقى بالاسم الكامل زي ما هو
    await page.fill('#sfCust','زبون القياس (500)جنيه');await page.keyboard.press('Enter');await msgHas(/مفيش فواتير بالفلتر ده/);assert.equal(last().customer_id,13);
    await page.fill('#sfCust','zzz');await page.keyboard.press('Enter');await msgHas(/مفيش عميل بالاسم أو الكود ده/);
    await page.click('[data-act="today"]');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);

    // الصنف: باسمه (واحد بس ← فلتر على طول)، وبكوده
    await page.fill('#sfItem','demogel');await page.keyboard.press('Enter');await rowsAre(['S-2026-000001']);
    assert.equal(last().item_id,202);assert.equal(await page.inputValue('#sfItem'),'202 · DEMOGEL 50G');
    for(const t of ['201','6220000000201','1002010729']){await page.fill('#sfItem','demogel');await page.keyboard.press('Enter');await rowsAre(['S-2026-000001']);await page.fill('#sfItem',t);await page.keyboard.press('Enter');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);assert.equal(last().item_id,201,t)}   // كود، وباركود العلبة، وملصقها
    await page.click('[data-act="today"]');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);

    // رقم الفاتورة (من الدفتر أو رقمها في فارما فلاي) والفترة
    await page.fill('#sfNo','000002');await page.keyboard.press('Enter');await rowsAre(['S-2026-000002']);assert.equal(last().q,'000002');
    await page.fill('#sfNo','4003');await page.fill('#sfFrom','2026-12-05');await page.keyboard.press('Enter');await rowsAre(['S-2026-000003']);
    assert.equal(last().from,'2026-12-05');
    await page.fill('#sfNo','');await page.keyboard.press('Enter');await rowsAre(['S-2026-000003','S-2026-000001','S-2026-000002','SR-2026-000001']);
    await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await detailHas(/S-2026-000003/);
    // من بعد إلى: الدفتر بيعدّلها
    // السطور هي هي قبل البحث وبعده: الانتظار على التاريخ المتعدّل نفسه، مش على السطور
    await page.fill('#sfTo','2026-12-05');await page.fill('#sfFrom','2026-12-06');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('#sfFrom').value==='2026-12-05'&&document.querySelector('#sfTo').value==='2026-12-06');
    await rowsAre(['S-2026-000003','S-2026-000001','S-2026-000002','SR-2026-000001']);

    // تاريخ اتغيّر والبحث لسه شغال: بيفضل زي ما اتكتب (كان بيرجع للقديم أول ما النتيجة توصل) (2026-12-25)
    db.slow=500;{const n=db.calls.length;await page.keyboard.press('Enter');await page.fill('#sfFrom','2026-12-04');await page.waitForTimeout(900);
      assert.ok(db.calls.length>n,'البحث اتطلب');assert.equal(await page.inputValue('#sfFrom'),'2026-12-04')}db.slow=0;

    // يوم زحمة على 1366×768: الأعمدة لحد «الآجل» باينة من غير سكرول (أعمدة الخصم بعدها بالسحب زي جدول فارما فلاي) والأزرار تحت جوه الشاشة.
    // وفترة: الوقت بالشهر واليوم
    const fits=()=>page.evaluate(()=>{const l=document.querySelector('.sf-listwrap'),th=l.querySelector('thead th:nth-child(7)');
      return [Math.round(th.getBoundingClientRect().right-l.getBoundingClientRect().right),Math.round(document.querySelector('.it-bottom').getBoundingClientRect().bottom-innerHeight)]});
    const count=n=>page.waitForFunction(x=>document.querySelectorAll('#sfRows tr').length===x,n);
    await page.fill('#sfFrom','2026-12-04');await page.fill('#sfTo','2026-12-04');await page.keyboard.press('F2');await count(40);
    await page.waitForSelector('#sfDetail h4');
    let [side,below]=await fits();assert.ok(side<=1,'يوم واحد: القايمة من غير سكرول بالعرض: '+side);assert.ok(below<=0,'الأزرار جوه الشاشة: '+below);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-follow-busy.png')});
    await page.fill('#sfTo','2026-12-06');await page.keyboard.press('F2');await count(44);
    assert.match(await page.$eval('#sfRows tr:first-child td:nth-child(3)',e=>e.textContent),/^12-04 \d\d:\d\d$/);
    [side,below]=await fits();assert.ok(side<=1,'فترة: القايمة من غير سكرول بالعرض: '+side);assert.ok(below<=0,'الأزرار جوه الشاشة: '+below);

    // الموبايل (412): نفس الشاشة، مفيش حاجة طالعة برا العرض، والسطور تحت القايمة
    await page.click('[data-act="today"]');await rowsAre(['S-2026-000001','S-2026-000002','SR-2026-000001']);
    await page.setViewportSize({width:412,height:860});
    await page.click('#sfRows tr:nth-child(2)');await detailHas(/S-2026-000002/);
    const wide=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(wide<=1,'مفيش سكرول بالعرض: '+wide);
    const [yList,yDet]=await page.evaluate(()=>[document.querySelector('.sf-listwrap').getBoundingClientRect().top,document.querySelector('#sfDetail').getBoundingClientRect().top]);
    assert.ok(yDet>yList,'على الموبايل السطور تحت القايمة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-follow-412.png'),fullPage:true});
    await ctx.close();

    // الكاشير: مايفتحش الشاشة، ومفيش طلب للدفتر
    const ctx2=await newCtx(),p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    const before=db.follows.length;
    await login(p2,'cash','test-pass-2');
    await p2.keyboard.press('Control+KeyM');
    await p2.waitForSelector('.ag-soon-h');
    assert.match(await p2.textContent('.ag-soon-h'),/الشاشة دي للمالك والمدير والصيدلي/);
    assert.equal(db.follows.length,before,'الكاشير ماطلبش حاجة من الدفتر');
    await ctx2.close();

    // أول فتح والنتيجة لسه بتوصل: نص تاريخ مكتوب مابيتمسحش (2026-12-25)
    {const cx=await newCtx(),pg=await cx.newPage();pg.on('pageerror',e=>errs.push(e.message));await login(pg,'taher','test-pass-1');
      db.slow=700;await pg.keyboard.press('Control+KeyM');await pg.waitForSelector('#sfFrom');await pg.focus('#sfFrom');await pg.keyboard.type('12');
      await pg.waitForSelector('#sfRows tr');await pg.keyboard.type('052026');assert.equal(await pg.inputValue('#sfFrom'),'2026-12-05');
      assert.equal(await pg.inputValue('#sfTo'),'2026-12-06','والخانة اللي ماتلمستش بتاخد يوم الصيدلية');db.slow=0;await cx.close()}

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html sales follow-up screen (Ctrl+M): oldest first, discount columns, invoice lines, print invoice/report/receipt, type, customer pick, item, number, period, today, cashier blocked, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
