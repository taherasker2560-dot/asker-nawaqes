// «أجزا» (2026-12-07): 🎤 البحث بالصوت وصور الأصناف في شاشات البرنامج (agza/app/media.js). الدفتر (/rest/v1) والميكروفون مزيّفين،
// والأصناف والموردين مصنوعين، والصور من ملف مزيّف. بيجرب: قول اسم عربي يلاقي الصنف الإنجليزي بنطقه، صورة الصنف في البحث والسطور
// وتكبيرها، أي مفتاح يوقف السمع، مايك المورد، «قول اسم الصنف» في تعديل المخزون، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[
  {id:301,name_en:'DEMOCOLD 20 TAB',name_ar:null,pack_parts:1,price:30,onhand:9,active:true},
  {id:302,name_en:'SAMPLEX CREAM',name_ar:null,pack_parts:1,price:25,onhand:3,active:true},
  {id:303,name_en:'TESTOVIT SYRUP',name_ar:'تستوفيت شراب',pack_parts:1,price:40,onhand:5,active:true}];
const PHOTOS={301:'t301.png',303:'t303.png'};   // 302 من غير صورة
function fakeBooks(){
  const db={calls:[]};
  const row=i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,public_price:i.price,pack_parts:i.pack_parts,onhand_units:i.onhand,active:i.active});
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login')return json(200,{token:'tok-1',name:'مالك تجربة',role:'owner'});
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/items')return json(200,ITEMS.map(i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,active:i.active})));
    if(p==='/v_item_list'){
      const ids=/^in\.\((.*)\)$/.exec(sp.get('id')||'');
      if(ids)return json(200,ITEMS.filter(i=>ids[1].split(',').map(Number).includes(i.id)).map(row));
      const words=[...(sp.get('and')||'').matchAll(/name_en\.ilike\.\*?([^,*]+)\*/g)].map(x=>x[1].toLowerCase());
      return json(200,ITEMS.filter(i=>words.every(w=>(i.name_en+' '+(i.name_ar||'')).toLowerCase().includes(w))).map(row));
    }
    if(p==='/rpc/pos_item'){const it=ITEMS.find(i=>String(i.id)===String(body.q));
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'',sell_by_unit:false,price:it.price,variable_price:false,pass_through:false,
        track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:[{batch_id:it.id,expiry:null,qty:it.onhand}]}:null)}
    if(p==='/rpc/adjust_item'){const it=ITEMS.find(i=>String(i.id)===String(body.q));
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar||'',price:it.price,pack_parts:1,active:true,track_stock:true,onhand:it.onhand,has_expiry:false,batches:[{expiry:null,qty:it.onhand}]}:null)}
    if(p==='/suppliers')return json(200,(sp.get('and')||'')?[]:[{id:1,legacy_id:'11',short:'ALF',name:'مخزن الألف',phone:null,phones:[],active:true},{id:2,legacy_id:'12',short:'BTA',name:'DEMO PHARMA CO',phone:null,phones:[],active:true}]);
    if(p==='/rpc/quick_grid')return json(200,{pages:[1,2,3,4,5,6].map(n=>({page:n,name:'صفحة '+n})),
      items:[301,303].map((id,c)=>{const i=ITEMS.find(x=>x.id===id);return {page:1,row:0,col:c,item_id:id,label:i.name_en,name_en:i.name_en,price:i.price,active:true}})});
    if(p==='/rpc/report_items')return json(200,{rows:ITEMS.map(i=>[i.id,i.name_en,i.name_ar||'',i.price,'مخزن الألف'])});
    if(p==='/categories')return json(200,[]);
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}
// ميكروفون مزيّف: __say(الكلام) = اللي المتصفح كان هيسمعه
const MIC=()=>{
  class Rec{start(){window.__rec=this}stop(){if(this.onend)this.onend()}abort(){this.aborted=true}}
  window.SpeechRecognition=Rec;window.webkitSpeechRecognition=Rec;
  window.__say=text=>{const r=window.__rec;r.onresult({results:[Object.assign([{transcript:text}],{isFinal:true})]});r.onend()};
};

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const png=fs.readFileSync(path.join(repo,'icons','arabic-96.png'));
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.addInitScript(MIC);
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname!=='127.0.0.1')return route.abort();
        if(u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.pathname==='/store/img/index.json')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(PHOTOS)});
        if(/^\/store\/img\/t\d+\.png$/.test(u.pathname))return route.fulfill({status:200,contentType:'image/png',body:png});
        return route.continue()});return c};
    const login=async page=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const say=async text=>{await page.waitForSelector('.vo-mic.rec');await page.evaluate(t=>window.__say(t),text)};
    const noPop=()=>page.waitForSelector('.sa-pop',{state:'detached'});
    const fresh=async keys=>{await page.goto(base+'agza.html');await page.waitForSelector('#app:not(.hidden)');await page.keyboard.press(keys)};
    await login(page);

    // البيع: 🎤 جنب الكود ← «بحث عن صنف» وهو سامع ← الاسم العربي يلاقي الإنجليزي، ومايتاخدش لوحده
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.click('.sa-cell [data-say="item"]');
    await page.waitForSelector('.sa-pop[data-name="search"] .vo-mic.rec');
    await say('ديمو كولد');
    await page.waitForFunction(()=>/DEMOCOLD/.test((document.querySelector('.sa-pop[data-name="search"] tbody')||{}).textContent||''));
    await page.waitForSelector('.sa-pop[data-name="search"] tbody .ph img');
    assert.equal(await page.locator('.sa-pop[data-name="search"]').count(),1,'نتيجة بالنطق: مستنية اختياره');
    await shot('agza-voice-search-1366');
    // تكبير الصورة: Esc يقفل الصورة بس
    await page.click('.sa-pop[data-name="search"] tbody .ph img');
    await page.waitForSelector('.ph-view img');
    await shot('agza-voice-photo-1366');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ph-view',{state:'detached'});
    assert.equal(await page.locator('.sa-pop[data-name="search"]').count(),1,'Esc قفل الصورة بس');
    await page.keyboard.press('Enter');
    await noPop();
    await page.waitForFunction(()=>/DEMOCOLD/.test(document.querySelector('.sa-rows').textContent));
    await page.waitForSelector('.sa-rows .ph img');
    await shot('agza-voice-sale-line-1366');

    // «*» الأصناف السريعة بصورها: الضغط على الصورة بيبيع (مش تكبير)
    await page.keyboard.press('NumpadMultiply');
    await page.waitForSelector('.sa-pop[data-name="quick"] .qk-cell .ph img');
    await shot('agza-voice-quick-1366');
    await page.click('.sa-pop[data-name="quick"] .qk-cell[data-r="0"][data-c="1"] .ph img');
    await noPop();
    await page.waitForFunction(()=>/TESTOVIT/.test(document.querySelector('.sa-rows').textContent));
    assert.equal(await page.locator('.ph-view').count(),0);

    // أي مفتاح بيوقف السمع، والكلمة المتأخرة ماتتكتبش
    await page.click('.sa-cell [data-say="item"]');
    await page.waitForSelector('.sa-pop[data-name="search"] .vo-mic.rec');
    await page.evaluate(()=>{window.__old=window.__rec});
    await page.keyboard.type('x');
    await page.waitForFunction(()=>window.__old.aborted===true&&!document.querySelector('.vo-mic.rec'));
    await page.evaluate(()=>{window.__old.onresult({results:[Object.assign([{transcript:'كلمة متأخرة'}],{isFinal:true})]});window.__old.onend()});
    assert.equal(await page.inputValue('#saQ'),'x');

    // المشتريات: 🎤 المورد (اسم إنجليزي اتقال بالعربي)
    await fresh('Control+KeyP');
    await page.waitForSelector('[data-say="sup"]');
    await page.click('[data-say="sup"]');
    await page.waitForSelector('.sa-pop[data-name="sup"] .vo-mic.rec');
    await say('ديمو فارما');
    await page.waitForFunction(()=>{const t=(document.querySelector('.sa-pop[data-name="sup"] tbody')||{}).textContent||'';return /DEMO PHARMA/.test(t)&&!/مخزن الألف/.test(t)});
    await shot('agza-voice-supplier-1366');

    // تعديل المخزون: «قول اسم الصنف» ← اختيار ← بيدخل كأنه كتب الكود
    await fresh('Control+KeyB');
    await page.click('.aj-grid [data-say="item"]');
    await page.waitForSelector('.sa-pop[data-name="find"] .vo-mic.rec');
    await say('سامبلكس');
    await page.waitForFunction(()=>/SAMPLEX/.test((document.querySelector('.sa-pop[data-name="find"] tbody')||{}).textContent||''));
    await shot('agza-voice-adjust-1366');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="op"]');
    assert.ok(db.calls.some(c=>c.startsWith('/rpc/adjust_item')),'اتنادى على الصنف بكوده');
    // ونفس الشباك بيتكتب فيه بالإيد
    await fresh('Control+KeyB');
    await page.click('.aj-grid [data-say="item"]');
    await page.waitForSelector('#ajQ');
    await page.click('#ajQ');
    await page.keyboard.type('testovit');
    await page.waitForSelector('.sa-pop[data-name="find"] tbody .ph img');
    assert.equal(await page.inputValue('#ajQ'),'testovit');
    // تقرير الأصناف: صورة جنب الاسم، و🎤 في «بحث فى النتيجة» بالنطق
    await page.goto(base+'agza.html');await page.waitForSelector('#app:not(.hidden)');
    await page.click('.ag-menu-btn >> text=تقارير');await page.click('.ag-item >> text=تقرير الأصناف');
    await page.waitForSelector('.ag-win td .ph img');
    await page.click('[data-voice="#rgFind"]');
    await say('ديمو كولد');
    await page.waitForFunction(()=>{const t=document.querySelector('.ag-win tbody').textContent;return /DEMOCOLD/.test(t)&&!/SAMPLEX/.test(t)});
    await shot('agza-voice-report-1366');

    // تعريف الأصناف: 🎤 في خانة البحث، والصورة في القايمة
    await fresh('Control+KeyI');
    await page.click('[data-voice="#itQ"]');
    await say('تستوفيت');
    await page.waitForFunction(()=>{const t=(document.querySelector('.ag-win tbody')||{}).textContent||'';return /TESTOVIT/.test(t)&&!/SAMPLEX/.test(t)});
    await page.waitForSelector('.ag-win tbody .ph img');
    await shot('agza-voice-items-1366');

    // كروت الموردين: 🎤 بيدوّر بالنطق
    await fresh('Control+KeyO');
    await page.waitForFunction(()=>/مخزن الألف/.test((document.querySelector('.ag-win tbody')||{}).textContent||''));
    await page.click('[data-voice="#cdQ"]');
    await say('ديمو فارما');
    await page.waitForFunction(()=>{const t=document.querySelector('.ag-win tbody').textContent;return /DEMO PHARMA/.test(t)&&!/مخزن الألف/.test(t)});
    await ctx.close();

    // الموبايل 412: المايك والصور من غير سحب بالعرض
    const c2=await newCtx(412,860),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2);
    await p2.keyboard.press('Control+KeyS');await p2.waitForSelector('#saCode');
    await p2.click('.sa-cell [data-say="item"]');
    await p2.waitForSelector('.sa-pop[data-name="search"] .vo-mic.rec');
    await p2.evaluate(()=>window.__say('تستوفيت'));
    await p2.waitForSelector('.sa-pop[data-name="search"] tbody .ph img');
    assert.ok(await p2.evaluate(()=>document.documentElement.scrollWidth<=412),'من غير سحب بالعرض');
    if(shots)await p2.screenshot({path:path.join(shots,'agza-voice-412.png')});
    await c2.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html voice search and item photos: sound match, photo + zoom, keys stop listening, supplier mic, adjust finder, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
