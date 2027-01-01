// «أجزا» (2026-12-09): «حقيبة اللواصق» و«طباعة لواصق» زي فارما فلاي. الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة: مفيش PostgreSQL
// ولا أي طلب بره. بيجرب من «تعديل المخزون»: إضافة ← حفظ ← «طباعة الملصقات؟» ← الصنف ينزل الحقيبة ← شباك «طباعة لواصق» (التصميمات،
// الافتراضى، Row / Column ورسايلهم، عدد الملصقات والصفحات، تغيير العدد) ← الطباعة (ورقة بمقاس التصميم وباركود) ← «تفريغ حقيبة الملصقات؟»
// بيشيل اللي اتطبع. و«لا» بيفتح الشباك لو الحقيبة فيها حاجة، و«تفريغ الحقيبة»، وEsc بيسأل عن التفريغ، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const EL=[{type:5,x:0.4,y:0.9,size:6,bold:true,align:0,angle:90},{type:6,x:0.23,y:0.9,size:5,bold:true,align:0,angle:90},{type:2,x:0,y:0.04,size:7,bold:true,align:1,angle:0},
  {type:1,x:0,y:0.355,size:12,bold:false,align:1,angle:0},{type:3,x:3.3,y:0.9,size:6,bold:true,align:0,angle:90},{type:4,x:3.2,y:0.76,size:3.5,bold:false,align:0,angle:90},
  {type:0,x:0,y:1.0,size:5,bold:true,align:1,angle:0}];
// «عريض» بنفس أماكن التصميم في الميجريشن 202612094000
const WIDE=[{type:5,x:0.6,y:1.8,size:6,bold:true,align:0,angle:0},{type:6,x:0.6,y:1.55,size:6,bold:true,align:0,angle:0},{type:2,x:0,y:0.1,size:8,bold:true,align:1,angle:0},
  {type:1,x:0,y:0.6,size:12,bold:false,align:1,angle:0},{type:3,x:2.3,y:1.55,size:8,bold:true,align:0,angle:0},{type:4,x:2.3,y:1.8,size:3.5,bold:false,align:0,angle:0},{type:0,x:0,y:1.3,size:5,bold:true,align:1,angle:0}];
const DESIGNS=[
  {id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:EL},
  {id:2,name:'zebra2-بدون سعر',default:false,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:EL.filter(e=>e.type!==3)},
  {id:3,name:'عريض',default:false,page_w:4.1,page_h:2.8,label_w:3.8,label_h:2.5,cols:1,rows:1,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:WIDE},
  {id:4,name:'عريض بدون سعر',default:false,page_w:4.1,page_h:2.8,label_w:3.8,label_h:2.5,cols:1,rows:1,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:EL.filter(e=>e.type!==3)}];

function fakeBooks(){
  const items={
    '502':{id:502,name_en:'SAMPLE CREAM',name_ar:'كريم تجربة',price:25,supplier:'DEMO VENDOR',pack_parts:1,active:true,track_stock:true,onhand:2,has_expiry:false,batches:[{expiry:null,qty:2}]},
    '504':{id:504,name_en:'DEMO DROPS',name_ar:'نقط تجربة',price:18.5,supplier:'DEMO VENDOR',pack_parts:1,active:true,track_stock:true,onhand:1,has_expiry:false,batches:[{expiry:null,qty:1}]}};
  const db={bag:[],adds:[],sets:[],clears:[],next:1};
  const row=(l)=>{const it=items[String(l.item_id)];return {id:db.next++,item_id:l.item_id,name:it.name_en,expiry:l.expiry||null,packs:l.packs,price:it.price,vendor:'DEMO',src:l.src||null,barcode:'6220000000017'}};
  db.row=row;
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'م. طاهر',role:'owner'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/store_list')return json(200,[{id:1,no:1,name:'المخزن الرئيسي',expired:false,default:true}]);
    if(p==='/rpc/adjust_item')return json(200,items[body.q]||null);
    if(p==='/rpc/save_stock_adjust')return json(200,{no:'ADJ-2026-000007',waste_no:null,lines:body.p.lines.length,repeat:false,store:'المخزن الرئيسي'});
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:DESIGNS,bag:db.bag});
    if(p==='/rpc/labels_bag_add'){db.adds.push(body.p);body.p.lines.forEach(l=>db.bag.push(row(Object.assign({src:body.p.src},l))));return json(200,{added:body.p.lines.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_set'){db.sets.push(body);const r=db.bag.find(x=>x.id===body.p_id);if(body.p_packs===0)db.bag=db.bag.filter(x=>x!==r);else r.packs=body.p_packs;return json(200,{in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_clear'){db.clears.push(body.p_ids);const n=db.bag.length;db.bag=body.p_ids?db.bag.filter(x=>!body.p_ids.includes(x.id)):[];return json(200,{removed:n-db.bag.length,in_bag:db.bag.length})}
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
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const step=s=>page.waitForFunction(x=>document.activeElement&&document.activeElement.getAttribute('data-step')===x,s);
    const type=async(s,v)=>{await step(s);await page.keyboard.type(v);await page.keyboard.press('Enter')};
    const askHas=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('.ag-lbl .lb-ask .sa-qtext')||{}).textContent||''),re.source);
    const noAsk=()=>page.waitForSelector('.ag-lbl .lb-ask',{state:'detached'});
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('#lbMsg')||{}).textContent||''),re.source);
    const txt=s=>page.textContent(s);
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');

    // تعديل المخزون: إضافة 3 علب ← حفظ ← «طباعة الملصقات؟» (نعم عليها المؤشر) ← الحقيبة
    await page.keyboard.press('Control+KeyB');
    await page.waitForSelector('.aj-in');await page.fill('.aj-in','502');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="op"]');await page.keyboard.press('2');
    await type('qty','3');await page.waitForSelector('.aj-grid tr[data-i="0"]');
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');
    await askHas(/^طباعة الملصقات؟$/);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-pop');
    assert.deepEqual(db.adds,[{src:'تعديل المخزون ADJ-2026-000007',supplier_id:null,lines:[{item_id:502,expiry:null,packs:3}]}]);

    // الشباك: التصميمات والافتراضى، السطر بعدده، والصفحات (zebra2 = لاصقتين في الصفحة)
    await page.waitForSelector('.lb-grid tr[data-i="0"]');
    assert.deepEqual(await page.$$eval('.lb-designs li',l=>l.map(x=>x.firstChild.textContent.trim())),['zebra2','zebra2-بدون سعر','عريض','عريض بدون سعر']);
    assert.match(await txt('.lb-designs li.on'),/zebra2 \(الافتراضى\)/);
    assert.deepEqual(await page.$$eval('.lb-grid tr[data-i="0"] td',t=>t.slice(1,6).map(x=>x.textContent)),['502','SAMPLE CREAM','','25.00','DEMO']);
    assert.equal(await page.inputValue('.lb-grid .lb-in'),'3');assert.equal(await page.evaluate(()=>document.activeElement.className),'lb-in','المؤشر على عدد الملصقات');
    assert.equal(await txt('#lbCount'),'3');assert.equal(await txt('#lbPages'),'2');
    await shot('agza-labels-1366');
    // Row برّه الصفحة: رسالة فارما فلاي، وRow 2 بيزوّد صفحة
    await page.fill('#lbRow','5');await page.dispatchEvent('#lbRow','change');await msgHas(/يجب ادخال قيمة رقمية للصف على ملصقات الباركود من 1 الى 2/);
    await page.fill('#lbRow','2');await page.dispatchEvent('#lbRow','change');await page.waitForFunction(()=>document.querySelector('#lbPages').textContent==='2');
    await page.fill('#lbCol','3');await page.dispatchEvent('#lbCol','change');await msgHas(/للعمود على ملصقات الباركود من 1 الى 1/);
    await page.fill('#lbCol','1');await page.dispatchEvent('#lbCol','change');
    // «عريض» (لاصقة في الصفحة): بيتفتكر للمرة الجاية
    await page.click('.lb-designs li[data-d="3"]');await page.waitForFunction(()=>document.querySelector('#lbPages').textContent==='3');
    assert.equal(await page.inputValue('#lbRow'),'1');assert.equal(await page.evaluate(()=>localStorage.getItem('agza.labels.design')),'3');
    // العدد يتغير من الخانة (Enter)
    await page.fill('.lb-grid .lb-in','2');await page.press('.lb-grid .lb-in','Enter');
    await page.waitForFunction(()=>document.querySelector('#lbCount').textContent==='2');
    assert.deepEqual(db.sets,[{p_id:1,p_packs:2}]);

    // الطباعة: ورقة بمقاس التصميم، لاصقتين، باركود واسم الصيدلية والسعر ← «تفريغ حقيبة الملصقات؟» (نعم) بيشيل اللي اتطبع
    await page.click('[data-act="print"]');
    await askHas(/تفريغ حقيبة الملصقات؟/);
    assert.match(await txt('.lb-ask .ag-muted'),/سيتم ازالة الملصقات المطبوعة من الحقيبة/);
    const sheet=await page.evaluate(()=>{const d=document.querySelector('iframe.ag-labels').contentDocument;return {css:d.querySelector('style').textContent,pages:d.querySelectorAll('.pg').length,
      labels:d.querySelectorAll('.lb').length,svg:d.querySelectorAll('.lb svg path').length,text:d.body.textContent}});
    assert.match(sheet.css,/@page\{size:4\.1cm 2\.8cm;margin:0\}/);
    assert.equal(sheet.pages,2);assert.equal(sheet.labels,2);assert.equal(sheet.svg,2);
    assert.match(sheet.text,/صيدلية تجربة/);assert.match(sheet.text,/SAMPLE CREAM/);assert.match(sheet.text,/25 LE/);assert.match(sheet.text,/502/);
    await page.keyboard.press('Enter');await noAsk();
    await page.waitForSelector('.ag-lbl',{state:'detached'});   // الحقيبة فضيت: الشباك اتقفل
    // عناصر أجزا الزيادة: «ضمان الصنف» (22) و«رقم الفاتورة» (23)؛ ملصق من غير فاتورة شرا مالوش رقم
    const extra=await page.evaluate((d)=>window.AgzaLabels.sheet(Object.assign({},d,{elements:[{type:22,x:0,y:0,size:8,angle:0},{type:23,x:0,y:0.6,size:8,angle:0}]}),
      [{item_id:502,name:'SAMPLE CREAM 50G',packs:1,parts:1,src:'فاتورة مشتريات 77',guaranty:'ضمان تجربة'},{item_id:504,name:'DEMO DROPS',packs:1,parts:1,src:'كارت الصنف'}],0,'صيدلية تجربة'),DESIGNS[0]);
    assert.match(extra,/ضمان تجربة/);assert.match(extra,/>\s*77\s*</);assert.doesNotMatch(extra,/كارت الصنف/);
    // باركود اللاصقة زي ملصق فارما فلاي (2027-01-01): 1 + الكود + شهر وسنة الصلاحية، والبيع بيقرا منه نفس الصنف ونفس الصلاحية. من غير صلاحية: باركوده المتسجل
    const nos=await page.evaluate((d)=>{const A=window.AgzaLabels,G=window.AgzaGs1,l=(id,x,b)=>({item_id:id,name:'DEMO',expiry:x,price:25,vendor:'DEMO',barcode:b});
      const no=[l(502,'2028-07-01','6220000000017'),l(31234,'2027-12','6220000000017'),l(502,null,'6220000000017'),l(504,null,null),l(123456,'2028-07-01','6220000000017')].map(A.boxNo);
      const t=document.createElement('template');t.innerHTML=A.labelHtml(d,l(502,'2028-07-01','6220000000017'),'صيدلية تجربة');const v=t.content.querySelector('svg');
      let at=0,w='';for(const m of v.querySelector('path').getAttribute('d').matchAll(/M(\d+) 0h(\d+)v/g)){if(+m[1]>at)w+=+m[1]-at;w+=m[2];at=+m[1]+ +m[2]}
      return {no,read:no.slice(0,2).map(x=>{const r=G.sticker(x);return [r.alt,r.x]}),bars:w===A.code128(no[0]),n:+v.getAttribute('viewBox').split(' ')[2],cm:parseFloat(v.style.width)}},DESIGNS[0]);
    assert.deepEqual(nos.no,['1005020728','1312341227','6220000000017','504','6220000000017']);
    assert.deepEqual(nos.read,[['502','2028-07'],['31234','2027-12']]);
    assert.equal(nos.bars,true,'الخطوط المرسومة = الرقم');assert.ok(nos.cm/nos.n>=0.0245,'أرفع خط 0.25 مم (نقطتين على طابعة 203): '+nos.cm/nos.n);
    // صورة الورقة نفسها (zebra2 و«عريض») مكبّرة، للمراجعة بالعين
    if(shots){const sp=await browser.newPage({deviceScaleFactor:4});
      for(const d of [DESIGNS[0],DESIGNS[2]]){const html=await page.evaluate(([d])=>window.AgzaLabels.sheet(d,[{item_id:502,name:'SAMPLE CREAM 50G',expiry:'2028-07',price:25,vendor:'DEMO',barcode:'6220000000017'},{item_id:504,name:'DEMO DROPS',expiry:null,price:18.5,vendor:'DEMO',barcode:'504'}],0,'صيدلية تجربة'),[d]);
        await sp.setContent(html.replace('</style>','.pg{outline:1px solid #f0a;margin:4px}.lb{outline:1px dashed #0af}</style>'));await sp.screenshot({path:path.join(shots,'agza-labels-sheet-'+d.id+'.png'),fullPage:true})}
      await sp.close()}    assert.deepEqual(db.clears,[[1]]);
    assert.ok(await page.$('.aj-grid'),'رجع لتعديل المخزون');

    // «لا» على السؤال والحقيبة فيها حاجة من قبل: الشباك بيفتح برضه. «تفريغ الحقيبة» بيسأل، وEsc بعد كده من غير سؤال
    db.bag.push(db.row({item_id:504,packs:1,src:'فاتورة مشتريات 3'}));
    await page.waitForTimeout(400);await page.fill('.aj-in','502');await page.press('.aj-in','Enter');   // press على الخانة نفسها: إطار الطباعة ممكن ياخد الفوكس
    await page.waitForSelector('.sa-pop[data-name="op"]');await page.keyboard.press('2');
    await type('qty','1');await page.waitForSelector('.aj-grid tr[data-i="0"]');
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');
    await askHas(/^طباعة الملصقات؟$/);await page.keyboard.press('KeyN');
    await page.waitForSelector('.lb-grid tr[data-i="0"]');assert.equal(db.adds.length,1,'«لا» مابينزلش حاجة');
    assert.equal(await page.evaluate(()=>document.querySelector('.lb-designs li.on').getAttribute('data-d')),'3','التصميم اللي اتختار المرة اللي فاتت');
    // Esc ← «تفريغ حقيبة الملصقات؟» («نعم» عليها المؤشر من 2026-12-14) ← لا (N) = الحقيبة زي ما هي
    await page.keyboard.press('Escape');await askHas(/^تفريغ حقيبة الملصقات؟$/);
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true);
    await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});assert.equal(db.bag.length,1);
    // تاني: «تفريغ الحقيبة»
    await page.fill('.aj-in','502');await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="op"]');await page.keyboard.press('2');
    await type('qty','1');await page.waitForSelector('.aj-grid tr[data-i="0"]');
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');
    await askHas(/^طباعة الملصقات؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.lb-grid tr[data-i="0"]');
    await page.click('[data-act="empty"]');await askHas(/متأكد من حذف كل الملصقات الموجودة فى الحقيبة/);await page.keyboard.press('KeyY');
    await msgHas(/الحقيبة اتفضّت/);await page.waitForFunction(()=>/الحقيبة فاضية/.test((document.querySelector('.lb-grid tbody')||{}).textContent||''));   // الجدول بيتملي بعد ما الداتا ترجعassert.deepEqual(db.clears.at(-1),null);
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-lbl',{state:'detached'});   // فاضية: من غير سؤال

    // الموبايل (412): الشباك مايعديش العرض
    db.bag.push(db.row({item_id:504,packs:2,src:'فاتورة مشتريات 4'}));
    await page.setViewportSize({width:412,height:860});
    await page.fill('.aj-in','502');await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="op"]');await page.keyboard.press('2');
    await type('qty','1');await page.waitForSelector('.aj-grid tr[data-i="0"]');
    await page.click('[data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');
    await askHas(/^طباعة الملصقات؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.lb-grid tr[data-i="0"]');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-labels-412');
    await page.keyboard.press('Escape');await askHas(/تفريغ حقيبة الملصقات/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html labels bag + «طباعة لواصق» like PharmaFly: send after save, designs, row/column, counts, print sheet, empty');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
