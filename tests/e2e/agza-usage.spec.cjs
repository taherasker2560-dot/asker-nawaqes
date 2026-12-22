// «أجزا» (2026-12-14): «استخدام الأدوية» من فاتورة البيع (Ctrl+L، لمستنا). الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة: مفيش
// PostgreSQL ولا أي طلب بره. بيجرب: Ctrl+L بأسامي أصناف الفاتورة والمؤشر على أول صنف، اقتراحات الصنف (الأكتر الأول) والأسهم وEnter ياخدها،
// الكتابة بتفلتر، Enter ينزل على اللي بعده وبعد الأخير على «طباعة»، Delete على اقتراح بيشيله، عدد الملصقات، Ctrl+P = ورقة الباركود
// (ملصقين: الصيدلية والصنف، وتحته الاستخدام والخط بيصغر لحد ما ييجي) واللي اتطبع بيتحفظ، المكتوب بيفضل مع الفاتورة، «خيارات»،
// الفاتورة الفاضية = آخر بيعة، والمرتجع لأ. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// «zebra2» (لاصقتين فوق بعض في الصفحة) زي الميجريشن 202612094000، والعناصر مالهاش دعوة بملصق الاستخدام
const DESIGNS=[{id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[]},
  {id:3,name:'عريض',default:false,page_w:4.1,page_h:2.8,label_w:3.8,label_h:2.5,cols:1,rows:1,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[]}];
const LONG='قرص كل 12 ساعة بعد الأكل لمدة 7 أيام';
const OWN='معلقة كبيرة مرتين يوميا بعد الأكل مع كوب ماء كامل ولو فيه كحة بالليل معلقة زيادة قبل النوم';
function fakeBooks(){
  const db={items:{
    301:{id:301,name_en:'DEMO AMOX 1G 14TAB',name_ar:'ديمو اموكس'},302:{id:302,name_en:'DEMO COUGH SYRUP',name_ar:null},303:{id:303,name_en:'DEMO SKIN CREAM',name_ar:'كريم تجربة'}},
    use:{301:[{text:LONG,uses:9},{text:'قرص كل 12 ساعة بعد الأكل لمدة 5 أيام',uses:3}],302:[{text:'معلقة صغيرة 3 مرات يوميا',uses:1}]},
    lists:[],saves:[],drops:[]};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',lines:['','','','',''],after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:0,pay_methods:[]});
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/pos_item'){const it=db.items[String(body.q).trim()];
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:20,variable_price:false,pass_through:false,
        track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:5,batches:[{batch_id:it.id*10,expiry:'2028-06-30',qty:5}],supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:DESIGNS,bag:[]});
    if(p==='/rpc/usage_list'){db.lists.push(body.p_items);const o={};body.p_items.forEach(id=>{if(db.use[id]&&db.use[id].length)o[id]=db.use[id]});return json(200,o)}
    if(p==='/rpc/usage_save'){db.saves.push(body.p);return json(200,{saved:body.p.lines.length})}
    if(p==='/rpc/usage_drop'){db.drops.push(body);db.use[body.p_item]=(db.use[body.p_item]||[]).filter(x=>x.text!==body.p_text);return json(200,{removed:1})}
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
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const code=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    const U='.sa-pop[data-name="usage"]';
    const atRow=k=>page.waitForFunction(k=>{const a=document.activeElement,t=a&&a.closest('tr[data-k]');return k==='print'?a&&a.matches('[data-uprint]'):a&&a.matches('.sa-uin')&&t&&Number(t.getAttribute('data-k'))===k},k);
    const sugs=()=>page.$$eval('.sa-usug:not([hidden]) [data-s]',d=>d.map(x=>({t:x.querySelector('span').textContent,n:x.querySelector('small').textContent,on:x.classList.contains('on')})));
    const sugN=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-usug:not([hidden]) [data-s]').length===n&&(n>0||document.querySelector('.sa-usug').hidden),n);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');

    // فاتورة بتلات أصناف (واحد منهم مرتين: سطر واحد في الشباك)
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await code('301');await nRows(1);await code('302');await nRows(2);await code('303');await nRows(3);await code('301');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length>=3&&!document.querySelector('.sa-pop'));

    // Ctrl+L: أسامي الأصناف، والمؤشر على أول صنف واقتراحاته تحته (الأكتر الأول)
    await page.keyboard.press('Control+KeyL');await page.waitForSelector(U);
    assert.match(await page.textContent(U+' .sa-popbar b'),/^استخدام الأدوية$/);
    assert.match(await page.textContent(U+' .sa-usrc'),/الفاتورة اللي مفتوحة · 3 أصناف/);
    assert.deepEqual(await page.$$eval(U+' tbody tr',t=>t.map(r=>[r.children[0].textContent,r.querySelector('.sa-name span').textContent])),
      [['301','DEMO AMOX 1G 14TAB'],['302','DEMO COUGH SYRUP'],['303','DEMO SKIN CREAM']]);
    assert.deepEqual(db.lists,[[301,302,303]],'الاقتراحات اتطلبت مرة لكل أصناف الفاتورة');
    await atRow(0);await sugN(2);
    assert.deepEqual(await sugs(),[{t:LONG,n:'9 مرات',on:false},{t:'قرص كل 12 ساعة بعد الأكل لمدة 5 أيام',n:'3 مرات',on:false}]);
    // الاقتراحات تحت الخانة بالظبط
    const geo=await page.evaluate(()=>{const i=document.querySelector('.sa-uin').getBoundingClientRect(),b=document.querySelector('.sa-usug').getBoundingClientRect();return {dy:Math.round(b.top-i.bottom),dx:Math.round(b.left-i.left),dw:Math.round(b.width-i.width)}});
    assert.ok(geo.dy>=0&&geo.dy<=6&&Math.abs(geo.dx)<=1&&Math.abs(geo.dw)<=1,'الاقتراحات تحت الخانة: '+JSON.stringify(geo));
    await shot('usage-1366');
    // الكتابة بتفلتر، والأسهم بتختار، وEnter ياخد الاقتراح وينزل على اللي بعده
    await page.keyboard.type('5 أيام');await sugN(1);
    await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');
    await sugN(2);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    assert.deepEqual((await sugs()).map(x=>x.on),[false,true]);
    await page.keyboard.press('ArrowUp');assert.deepEqual((await sugs()).map(x=>x.on),[true,false]);
    await page.keyboard.press('Enter');await atRow(1);
    assert.equal(await page.inputValue(U+' tr[data-k="0"] .sa-uin'),LONG);
    // Delete على الاقتراح المتعلّم بيشيله من الدفتر
    await sugN(1);await page.keyboard.press('ArrowDown');await page.keyboard.press('Delete');
    await page.waitForFunction(()=>/الاقتراح اتشال/.test(document.querySelector('.sa-pop[data-name="usage"] .sa-err').textContent));
    assert.deepEqual(db.drops,[{p_item:302,p_text:'معلقة صغيرة 3 مرات يوميا'}]);
    await sugN(0);
    // جملته هو (طويلة) وEnter، والتالت فاضي وEnter ← «طباعة»
    await page.keyboard.type(OWN);await page.keyboard.press('Enter');await atRow(2);
    await page.keyboard.press('Enter');await atRow('print');
    // عدد ملصقات الأول 2
    await page.click(U+' tr[data-k="0"] .sa-un');await page.keyboard.type('2');
    // Esc بيقفل، والمكتوب بيفضل مع الفاتورة
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'saCode','المؤشر رجع للكود');
    await page.keyboard.press('Control+KeyL');await page.waitForSelector(U);
    assert.deepEqual(await page.$$eval(U+' tbody tr',t=>t.map(r=>[r.querySelector('.sa-uin').value,r.querySelector('.sa-un').value])),[[LONG,'2'],[OWN,'1'],['','1']]);
    assert.equal(db.lists.length,2);

    // Ctrl+P: ورقة الباركود: ملصق لكل علبة مكتوب لها (الأول مرتين، والتالت الفاضي مالوش)، zebra2 = لاصقتين فوق بعض
    await page.keyboard.press('Control+KeyP');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="usage"]'));
    await msgHas(/اتبعت 3 ملصقات استخدام لطابعة الباركود/);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-labels');return f&&f.contentDocument.querySelector('.us')&&f.contentDocument.querySelector('.us').style.fontSize});
    const sheet=await page.evaluate(()=>{const d=document.querySelector('iframe.ag-labels').contentDocument;
      return {css:d.querySelector('style').textContent,pages:[...d.querySelectorAll('.pg')].map(g=>[...g.querySelectorAll('.st')].map(s=>s.getAttribute('style')+'|'+s.textContent)),
        sizes:[...d.querySelectorAll('.us')].map(x=>parseFloat(x.style.fontSize)),fits:[...d.querySelectorAll('.st, .fit')].every(s=>s.scrollHeight<=s.clientHeight+1),
        wide:[...d.querySelectorAll('.ph,.nm')].every(x=>x.scrollWidth<=x.clientWidth+1)}});
    assert.match(sheet.css,/@page\{size:4\.1cm 2\.8cm;margin:0\}/);
    assert.deepEqual(sheet.pages,[
      ['left:0.200cm;top:0.000cm;width:3.800cm;height:1.250cm|صيدلية تجربةDEMO AMOX 1G 14TAB','left:0.200cm;top:1.250cm;width:3.800cm;height:1.250cm|'+LONG],
      ['left:0.200cm;top:0.000cm;width:3.800cm;height:1.250cm|صيدلية تجربةDEMO AMOX 1G 14TAB','left:0.200cm;top:1.250cm;width:3.800cm;height:1.250cm|'+LONG],
      ['left:0.200cm;top:0.000cm;width:3.800cm;height:1.250cm|صيدلية تجربةDEMO COUGH SYRUP','left:0.200cm;top:1.250cm;width:3.800cm;height:1.250cm|'+OWN]]);
    assert.ok(sheet.fits&&sheet.wide,'الكلام جوه اللاصقة');
    assert.ok(sheet.sizes[2]<sheet.sizes[0]&&sheet.sizes[2]>=5,'الجملة الأطول خطها أصغر: '+sheet.sizes.join(','));
    // اللي اتطبع اتحفظ للاقتراحات (مرة لكل صنف، مش لكل ملصق)
    for(let i=0;i<30&&!db.saves.length;i++)await page.waitForTimeout(100);
    assert.deepEqual(db.saves,[{lines:[{item_id:301,text:LONG},{item_id:302,text:OWN}]}]);

    // «خيارات»: مش متكرر فيها (12-15)، الزرار وCtrl+L كفاية
    await page.click('[data-opts]');await page.waitForSelector('.sa-pop[data-name="opts"]');
    assert.doesNotMatch(await page.textContent('.sa-pop[data-name="opts"]'),/استخدام الأدوية/);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    // وزرار ظاهر في شاشة البيع جنب «خيارات» («مفيش زرار فى شاشه البيع»، 12-14؛ «مرتجعات» اتشال 12-15): الضغطة بتفتح نفس الشباك
    assert.match(await page.textContent('.ag-win [data-use]'),/^\s*استخدام الأدوية\s*Ctrl\+L/);
    assert.ok(await page.isVisible('.ag-win [data-use]'),'الزرار ظاهر');
    await shot('usage-button-1366');
    await page.click('.ag-win [data-use]');await page.waitForSelector(U);
    assert.match(await page.textContent(U+' .sa-usrc'),/الفاتورة اللي مفتوحة · 3 أصناف/);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));

    // فاتورة فاضية: أصناف آخر بيعة اتحفظت على الجهاز ده
    await page.evaluate(()=>localStorage.setItem('agza.lastsale.taher',JSON.stringify({kind:'sale',no:'S-77',lines:[{id:303,name:'DEMO SKIN CREAM'},{id:0,name:'غير مكودة'}]})));
    await page.keyboard.press('Alt+KeyN');await nRows(0);
    await page.keyboard.press('Control+KeyL');await page.waitForSelector(U);
    assert.match(await page.textContent(U+' .sa-usrc'),/آخر بيعة اتحفظت \(فاتورة S-77\) · 1 صنف/);
    assert.deepEqual(await page.$$eval(U+' tbody tr',t=>t.map(r=>r.children[0].textContent)),['303']);
    // مفيش حاجة مكتوبة: Ctrl+P بيقول
    await page.keyboard.press('Control+KeyP');
    await page.waitForFunction(()=>/اكتب استخدام صنف واحد على الأقل/.test(document.querySelector('.sa-pop[data-name="usage"] .sa-err').textContent));
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));

    // عرض 412: الشباك جوه الشاشة
    await page.setViewportSize({width:412,height:860});await page.waitForTimeout(150);
    await page.keyboard.press('PageUp');await page.waitForTimeout(100);
    await page.keyboard.press('Control+KeyL');await page.waitForSelector(U);
    const w412=await page.evaluate(()=>{const r=document.querySelector('.sa-pop[data-name="usage"]').getBoundingClientRect();return {l:Math.round(r.left),r:Math.round(r.right)}});
    assert.ok(w412.l>=0&&w412.r<=412,'الشباك على 412: '+JSON.stringify(w412));
    await shot('usage-412');
    await page.keyboard.press('Escape');await page.setViewportSize({width:1366,height:768});

    // المرتجع: Ctrl+L بيقول من شاشة البيع
    await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مرتجعات');
    await page.keyboard.press('Control+KeyL');await msgHas(/استخدام الأدوية من شاشة البيع/);
    assert.equal(await page.$(U),null);
    assert.equal(await page.isVisible('.ag-win [data-use]'),false,'الزرار مش في المرتجع');

    assert.deepEqual(errs,[],'أخطاء في الصفحة');
    console.log('PASS: agza.html «استخدام الأدوية» Ctrl+L: rows, suggestions, arrows/Enter, delete, counts, print sheet on zebra2, saved, kept with the bill, last sale, returns');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
