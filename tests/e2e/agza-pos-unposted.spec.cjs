// «أجزا» الدفعة 135 (2026-12-12): «فاتورة مبيعات غير مرصدة» (خيارات ← 0) و«متابعة فواتير المبيعات الغير مرصدة» (خيارات ← U) زي فارما فلاي
// (frmPosFakeSales): الأصناف اللي على الشاشة بتتطبع «فاتورة مبيعات» باسم العميل وبتاريخ ووقت، بخصم نسبة أو قيمة، ورقم فاتورة البيع الأصلية،
// والفاتورة بتتشال؛ والمتابعة بتطبع تاني وبتحذف (المالك). الصيدلي لأ. الدفتر (/rest/v1) مزيّف في الذاكرة بداتا مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const ITEMS={201:{id:201,name_en:'DEMOFLU 20 TAB',pack_parts:3,price:30,onhand:16,batches:[{batch_id:12,expiry:'2028-01-31',qty:16}]},
    203:{id:203,name_en:'DEMOSYRUP 100ML',pack_parts:1,price:10,onhand:40,batches:[{batch_id:31,expiry:'2027-09-30',qty:40}]}};
  const db={saves:[],docs:[],gets:0,dels:[],lists:[]};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='demo.pharm'&&body.password==='test-pass-3')return json(200,{token:'tok-3',name:'صيدلي تجربة',role:'pharmacist',perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-3'].includes(auth))return json(401,{message:'JWT'});
    if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة',name_en:null,address:'شارع تجربة',city:null,tel:null,tel2:null,logo:null});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','شكرا لزيارتكم','',''],
      after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:10,pay_methods:[],coupons:false,pin_in_sales:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=ITEMS[Number(String(body.q).trim())];
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:null,pack_parts:it.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:it.price,variable_price:false,pass_through:false,
        track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
    if(auth==='Bearer tok-3'&&/unposted/.test(p))return json(403,{message:'مش مسموح'});
    // زي ph.save_unposted_sale: القيمة بالسعر اللي جاي (العلبة + الأجزاء بنصيبها)
    if(p==='/rpc/save_unposted_sale'){const s=body.p;db.saves.push(s);
      const lines=s.lines.map(l=>{const it=ITEMS[l.item_id];return {item_id:l.item_id,name:it.name_en,packs:l.packs,units:l.units,parts:it.pack_parts,unit:'شريط',price:l.price,
        value:Math.round(l.packs*l.price*100+l.units*l.price*100/it.pack_parts)/100}});
      const gross=lines.reduce((a,l)=>a+l.value,0),d={id:70+db.docs.length,no:'US-2031-00000'+(db.docs.length+1),customer:s.customer_name,doc_at:s.doc_at,gross,discount:s.discount,
        net:Math.round((gross-s.discount)*100)/100,lines,sale_no:s.sale_no||null,deleted:false};
      db.docs.push(d);return json(200,{id:d.id,no:d.no,gross:d.gross,discount:d.discount,net:d.net,repeat:false})}
    if(p==='/rpc/unposted_sales_list'){db.lists.push(body.p);
      return json(200,db.docs.filter(d=>!d.deleted).map(d=>({id:d.id,no:d.no,customer:d.customer,day:'2031-01-05',time:'10:30',gross:d.gross,discount:d.discount,net:d.net,
        lines:d.lines.length,sale_no:d.sale_no,by:'م. طاهر',made_at:'2031-01-06 09:15',deleted:false})))}
    if(p==='/rpc/unposted_sale'){db.gets+=1;const d=db.docs.find(x=>x.id===body.p_id);
      return json(200,{id:d.id,no:d.no,customer:d.customer,at:'2031-01-05T10:30:00',gross:d.gross,discount:d.discount,net:d.net,sale_no:d.sale_no,deleted:false,lines:d.lines})}
    if(p==='/rpc/delete_unposted_sale'){const d=db.docs.find(x=>x.id===body.p_id);d.deleted=true;db.dels.push(body.p_id);return json(200,{id:d.id,no:d.no})}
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
    const login=async(ctx,user,pass)=>{const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));
      await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',user);await pg.fill('#loginPass',pass);await pg.click('#loginForm button[type=submit]');
      await pg.waitForSelector('#app:not(.hidden)');return pg};
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    const page=await login(ctx,'taher','test-pass-1');
    const U='.sa-pop[data-name="unp"]',L='.sa-pop[data-name="unpl"]';
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const gone=name=>page.waitForFunction(n=>!document.querySelector(`.sa-pop[data-name="${n}"]`),name);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n&&!document.querySelector('.sa-pop'),n);
    const add=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    const opts=async()=>{await page.click('[data-opts]');await pop('opts')};
    const rcHas=re=>page.waitForFunction(s=>{const f=document.querySelector('iframe.ag-receipt');return !!f&&new RegExp(s).test(f.contentDocument.body.innerText)},re.source,{timeout:30000}).catch(async e=>{console.log('RC:',await page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.innerText:'(no iframe) '+document.querySelectorAll('iframe').length}));throw e});
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');

    // فاتورة فاضية: مفيش أصناف تتطبع
    await opts();assert.match(await page.textContent('.sa-pop[data-name="opts"]'),/فاتورة مبيعات غير مرصدة\s*0/);
    assert.match(await page.textContent('.sa-pop[data-name="opts"]'),/متابعة فواتير المبيعات الغير مرصدة\s*U/);
    await page.keyboard.press('Digit0');await msgHas(/الفاتورة فاضية: ضيف الأصناف اللي هتتطبع/);assert.equal(await page.$(U),null);

    // علبة ديموفلو + شراب: «خيارات ← 0»
    await add('201');await nRows(1);
    await add('203');await nRows(2);
    await opts();await page.keyboard.press('Digit0');await pop('unp');
    assert.match(await page.textContent(U+' .sa-fnote'),/مابتخصمش من المخزون ومابتدخلش فلوس الخزنة/);
    assert.match(await page.textContent(U+' .sa-unpsum'),/الإجمالي 40\.00\s*الخصم 0\.00\s*بعد الخصم 40\.00\s*2 صنف/);
    await page.keyboard.press('F10');await page.waitForFunction(s=>/اكتب اسم العميل/.test(document.querySelector(s+' .sa-err').textContent),U);
    const day=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')});
    await page.fill(U+' [data-un]','عميل ورقة تجربة');
    await page.fill(U+' [data-ud]',day);await page.fill(U+' [data-ut]','10:30');
    await page.fill(U+' [data-us]','S-2031-000007');
    // النسبة بتحسب القيمة، والقيمة بتحسب النسبة
    await page.fill(U+' [data-up]','10');
    assert.equal(await page.inputValue(U+' [data-uv]'),'4.00');assert.equal(await page.textContent(U+' [data-un2]'),'36.00');
    await page.fill(U+' [data-uv]','5');
    assert.equal(await page.inputValue(U+' [data-up]'),'12.5');assert.equal(await page.textContent(U+' [data-un2]'),'35.00');
    if(shots){await page.screenshot({path:path.join(shots,'agza-pos-unposted-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-pos-unposted-412.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'مفيش سكرول بالعرض على 412');
      await page.setViewportSize({width:1366,height:768});}
    await page.keyboard.press('F10');await gone('unp');
    assert.equal(db.saves.length,1);
    const s1=db.saves[0],atIso=await page.evaluate(x=>new Date(x).toISOString(),day+'T10:30:00');
    assert.deepEqual({n:s1.customer_name,at:s1.doc_at,d:s1.discount,s:s1.sale_no,c:s1.customer_id},{n:'عميل ورقة تجربة',at:atIso,d:5,s:'S-2031-000007',c:null});
    assert.match(s1.client_uuid,/^[0-9a-f-]{36}$/);
    assert.deepEqual(s1.lines.map(l=>[l.item_id,l.packs,l.units,l.price]),[[201,1,0,30],[203,1,0,10]]);
    await msgHas(/اتسجلت: فاتورة مبيعات غير مرصدة رقم US-2031-000001 باسم عميل ورقة تجربة · بعد الخصم 35\.00 · مابتأثرش على المخزون ولا الخزنة/);
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0,null);
    // المطبوع: ورقة «فاتورة مبيعات» باسم العميل، والإجمالي والخصم والصافي، من غير مدفوع وباقي
    await rcHas(/فاتورة مبيعات[\s\S]*US-2031-000001[\s\S]*اسم العميل: عميل ورقة تجربة[\s\S]*الأجمالى\s*40\.00\s*خصم\s*5\.00\s*الصافى\s*35\.00/);
    assert.doesNotMatch(await page.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.body.innerText),/المدفوع|الباقى/);
    assert.match(await page.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.head.innerHTML),/size:A4/);
    await page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');if(f)f.remove()});

    // «خيارات ← U»: المتابعة، وطباعة تاني (Enter)، وحذف (Delete) بسؤال
    await opts();await page.keyboard.press('KeyU');await pop('unpl');
    await page.waitForSelector(L+' tbody tr[data-k]');
    assert.deepEqual(await page.$$eval(L+' tbody tr[data-k]',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['US-2031-000001 | 2031-01-05 10:30 | عميل ورقة تجربة | 40.00 | 5.00 | 35.00 | S-2031-000007 | م. طاهر · 2031-01-06 09:15']);
    assert.match(await page.textContent(L+' [data-lw]'),/1 فاتورة · بعد الخصم 35\.00/);
    assert.ok(db.lists.at(-1).from&&db.lists.at(-1).to,'الفترة بتتبعت');
    if(shots){await page.screenshot({path:path.join(shots,'agza-pos-unposted-list-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-pos-unposted-list-412.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'مفيش سكرول بالعرض على 412 (المتابعة)');
      await page.setViewportSize({width:1366,height:768});}
    await page.keyboard.press('Enter');await rcHas(/فاتورة مبيعات[\s\S]*عميل ورقة تجربة/);
    assert.equal(db.gets,1);
    await page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');if(f)f.remove()});
    await page.focus(L);await page.keyboard.press('Delete');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من حذف الفاتورة الغير مرصدة US-2031-000001 باسم عميل ورقة تجربة/);
    await page.keyboard.press('KeyY');await msgHas(/اتحذفت الفاتورة US-2031-000001/);
    assert.deepEqual(db.dels,[70]);
    await page.waitForFunction(s=>/مفيش فواتير غير مرصدة في الفترة دي/.test(document.querySelector(s+' tbody').textContent),L);

    // الصيدلي: «غير مسموح»
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const pg2=await login(ctx2,'demo.pharm','test-pass-3');
    await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    await pg2.keyboard.type('203');await pg2.keyboard.press('Enter');
    await pg2.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    await pg2.click('[data-opts]');await pg2.waitForSelector('.sa-pop[data-name="opts"]');await pg2.keyboard.press('Digit0');
    await pg2.waitForFunction(()=>/غير مسموح لك عمل فاتورة مبيعات غير مرصدة/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await pg2.$(U),null);
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «فاتورة مبيعات غير مرصدة» (options 0): name, date/time, linked discount % / value, original sale no, saved without stock or cash, bill cleared, printed «فاتورة مبيعات»; «متابعة» (options U): list, reprint, owner delete; pharmacist refused; 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
