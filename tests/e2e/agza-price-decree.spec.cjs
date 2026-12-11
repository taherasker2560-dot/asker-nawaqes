// «أجزا» (2026-12-11): «تعديل سعر بيع الاصناف حسب القرار» (أدوات) زي فارما فلاي (PriceChangeForm2016). الدفتر (/rest/v1) مزيّف في الذاكرة
// بأرقام وأسامي مصنوعة: مفيش PostgreSQL ولا أي طلب بره. بيجرب: القرار بأرقامه بيتبعت زي ما هو، المعاينة بمربعات والتنفيذ باللي متعلّم بس،
// ملف المنشور (xlsx) بأعمدته (السعر الجديد والقديم)، «أقرب اسم» مش متعلّم، «اللي مالقاش مثيل»، «رجوع عن العملية»، المالك والمشرف بس، وعرض 412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const XLSX=require(path.join(repo,'vendor','xlsx-0.20.3.full.min.js'));
function xlsxFile(aoa){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'List');return Buffer.from(XLSX.write(wb,{type:'array',bookType:'xlsx'}))}

function fakeBooks(){
  const db={calls:[],runs:[],prices:{5:5,6:25,7:30,8:12.1,9:20}};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'sami':['test-pass-2','tok-sami','pharmacist','صيدلى تجربة']};
  const NAMES={5:'DEMO A',6:'DEMO B',7:'DEMO C',8:'DEMO F',9:'DEMO TWIN'};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){const x=users[body.username];if(!x||x[0]!==body.password)return json(401,{error:'غلط'});return json(200,{token:x[1],name:x[3],role:x[2],menus:null,perms:{}})}
    const who=Object.values(users).find(x=>auth==='Bearer '+x[1]);
    if(!who)return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/my_access')return json(200,{name:who[3],role:who[2],menus:null,perms:{}});
    if(p==='/rpc/log_out')return json(200,true);
    if(p==='/rpc/fix_negative_batches')return json(200,{negative:0,fixed:0,nos:[]});
    if(who[2]!=='owner')return json(403,{message:'مش مسموح'});
    if(p==='/main_categories')return json(200,[{id:1,name:'أدوية'},{id:2,name:'تجميل'}]);
    if(!p.startsWith('/rpc/price_'))return json(404,{message:'not here: '+p});
    const name=p.slice(5),q=body.p;db.calls.push([name,q]);
    if(name==='price_runs')return json(200,db.runs.slice().reverse());
    if(name==='price_decree_preview'){
      const lim=Number(q.limit),rows=Object.keys(db.prices).map(Number).filter(id=>db.prices[id]<=lim&&id!==9).map(id=>{const o=db.prices[id];
        return {id,name:NAMES[id],old:o,new:Math.round((o+Math.max(o*Number(q.pct)/100,Number(q.min_inc)))*100)/100,stock:id===6?3:0}});
      return json(200,{limit:lim,pct:Number(q.pct),min_inc:Number(q.min_inc),round:q.round,rows:q.stock_only?rows.filter(r=>r.stock):rows});
    }
    if(name==='price_list_match'){
      const rows=q.rows.map((r,i)=>{const n=i+1;
        if(!/^\d/.test(r.price))return {n,status:'bad',note:'السعر مش رقم'};
        if(r.name==='DEMO A')return {n,status:'change',id:5,item:'DEMO A',old:db.prices[5],new:Number(r.price)};
        if(r.name==='DEMO B')return {n,status:'same',id:6,item:'DEMO B',old:db.prices[6],new:Number(r.price)};
        if(r.barcode==='6221300100013')return {n,status:'change',id:7,item:'DEMO C',old:db.prices[7],new:Number(r.price)};
        if(r.name==='DEMO FF')return {n,status:'guess',id:8,item:'DEMO F',old:db.prices[8],new:Number(r.price),sim:0.7};
        return {n,status:'none'}});
      const k=s=>rows.filter(r=>r.status===s).length;
      return json(200,{total:rows.length,change:k('change'),same:k('same'),guess:k('guess'),none:k('none'),bad:k('bad'),rows});
    }
    if(name==='price_apply'){const id=db.runs.length+1,old={};q.rows.forEach(r=>{old[r.id]=db.prices[r.id];db.prices[r.id]=r.price});
      db.runs.push({id,kind:q.kind,note:q.note,items:q.rows.length,at:'2031-01-15T10:0'+id+':00+02:00',by:'مالك تجربة',undone:false,old});return json(200,{run:id,n:q.rows.length})}
    if(name==='price_run_undo'){const r=db.runs.find(x=>x.id===q.id);Object.keys(r.old).forEach(k=>{db.prices[k]=r.old[k]});r.undone=true;
      const id=db.runs.length+1;db.runs.push({id,kind:'undo',note:'رجوع عن العملية '+r.id,items:Object.keys(r.old).length,at:'2031-01-15T11:00:00+02:00',by:'مالك تجربة',undone:false,old:{}});
      return json(200,{run:id,n:Object.keys(r.old).length,skipped:0})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const route=async ctx=>ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(pg,u,p)=>{await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',u);await pg.fill('#loginPass',p);await pg.click('#loginForm button[type=submit]');await pg.waitForSelector('#app:not(.hidden)')};
    const W='.ag-win[data-kind="pricedecree"]',ASK=W+' .sa-pop[aria-label="تأكيد"]';
    const msg=()=>page.textContent(W+' #tlMsg');
    const waitMsg=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.ag-win[data-kind="pricedecree"] #tlMsg')||{}).textContent||''),re.source);
    const rowsOf=sel=>page.$$eval(sel,r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const last=n=>db.calls.filter(c=>c[0]===n).slice(-1)[0];
    const open=async pg=>{await pg.click('.ag-menu-btn >> text=أدوات');await pg.click('.ag-item >> text=تعديل سعر بيع الاصناف حسب القرار')};

    await login(page,'taher','test-pass-1');
    await open(page);
    await page.waitForSelector(W+' .pd-runs tbody tr');
    assert.match(await page.textContent(W+' .pd-runs tbody'),/مفيش عمليات لسه/);
    await page.waitForFunction(()=>document.querySelectorAll('#pdMain option').length===3);
    assert.deepEqual([await page.inputValue('#pdLimit'),await page.inputValue('#pdPct'),await page.inputValue('#pdMin')],['30','20','2'],'قيم قرار مايو 2016');
    assert.equal(await page.isDisabled(W+' [data-act="undo"]'),true);
    await shot('agza-pricedecree-1366');

    // القرار: معاينة، شيل صنف، تنفيذ بسؤال
    await page.selectOption('#pdRound','0.25');await page.selectOption('#pdMain','1');
    await page.click(W+' [data-act="decree"]');
    const PD=W+' .sa-pop[aria-label="تعديل سعر بيع الاصناف حسب القرار"]';
    await page.waitForSelector(PD);
    assert.deepEqual(last('price_decree_preview')[1],{limit:'30',pct:'20',min_inc:'2',round:0.25,main_category_id:'1',stock_only:false});
    assert.deepEqual(await rowsOf(PD+' .pd-prev tbody tr'),[' | 5 | DEMO A | 5.00 | 7.00 | 0',' | 6 | DEMO B | 25.00 | 30.00 | 3',' | 7 | DEMO C | 30.00 | 36.00 | 0',' | 8 | DEMO F | 12.10 | 14.52 | 0']);
    assert.equal(await page.textContent(PD+' [data-yes]'),'تنفيذ (4 صنف)');
    await page.uncheck(PD+' input[data-i="2"]');assert.equal(await page.textContent(PD+' [data-yes]'),'تنفيذ (3 صنف)');
    await shot('agza-pricedecree-preview-1366');
    await page.click(PD+' [data-yes]');await page.waitForSelector(ASK);
    assert.equal(await page.textContent(ASK+' .sa-qtext'),'متأكد من تعديل سعر بيع 3 صنف؟');
    await page.keyboard.press('KeyY');
    await waitMsg(/اتعدل سعر/);
    assert.equal(await msg(),'اتعدل سعر 3 صنف (العملية 1). لو فيه غلط: «رجوع عن العملية»');
    assert.deepEqual(last('price_apply')[1],{kind:'decree',note:'حتى 30 جنيه: 20% أو 2 جنيه · أدوية',rows:[{id:5,price:7},{id:6,price:30},{id:8,price:14.52}]});
    await page.waitForSelector(W+' .pd-runs tbody tr[data-k]');
    assert.deepEqual(await rowsOf(W+' .pd-runs tbody tr'),['1 | بالقرار | 15/01/2031 10:01 | 3 | مالك تجربة | حتى 30 جنيه: 20% أو 2 جنيه · أدوية']);
    // «اللي ليه رصيد بس»
    await page.check('#pdStock');await page.click(W+' [data-act="decree"]');await page.waitForSelector(PD);
    assert.equal(last('price_decree_preview')[1].stock_only,true);
    await page.click(PD+' [data-no]');await page.waitForSelector(PD,{state:'detached'});
    assert.equal(db.calls.filter(c=>c[0]==='price_apply').length,1,'Cancel مابيعدلش');

    // ملف المنشور: أعمدة السعر الجديد والقديم، «أقرب اسم» مش متعلّم، واللي مالقاش مثيل تحت
    const xl=xlsxFile([['Pricing Full List'],['Trade Name','Old Price','New Price','Barcode'],['DEMO A',7,8,''],['DEMO B',30,30,''],['OTHER NAME',36,40,'6221300100013'],
      ['DEMO FF',14.52,15,''],['QWXYZ',5,9,''],['DEMO G','','x','']]);
    const [fc]=await Promise.all([page.waitForEvent('filechooser'),page.click(W+' [data-act="list"]')]);
    await fc.setFiles({name:'949_Pricing_Full_List.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xl});
    const PL=W+' .sa-pop[aria-label="تحديث الاسعار من منشور الوزارة"]';
    await page.waitForSelector(PL);
    assert.deepEqual(last('price_list_match')[1].rows.map(r=>[r.line,r.name,r.old_price,r.price,r.barcode].join('|')),
      ['3|DEMO A|7|8|','4|DEMO B|30|30|','5|OTHER NAME|36|40|6221300100013','6|DEMO FF|14.52|15|','7|QWXYZ|5|9|','8|DEMO G||x|']);
    assert.match(await page.textContent(PL+' .fl-hint'),/اسم الصنف ← «Trade Name» · السعر الجديد ← «New Price» · السعر القديم ← «Old Price» · الباركود ← «Barcode»/);
    assert.equal(await page.textContent(PL+' .adm-xl-sum'),'هيتغير سعره 2 · أقرب اسم 1 · سعره زي ما هو 1 · مالوش مثيل 2');
    assert.deepEqual(await page.$$eval(PL+' .pd-prev input[data-i]',b=>b.map(x=>x.checked)),[true,true,false],'أقرب اسم مش متعلّم');
    assert.match(await page.textContent(PL+' .tl-sub'),/الاصناف الموجودة فى المنشور ولم يستطيع أجزا ايجاد مثيل لها فى البيانات المسجلة \(2\)/);
    assert.deepEqual(await rowsOf(PL+' .pd-lost tbody tr'),['7 | QWXYZ | 9 | مالوش مثيل','8 | DEMO G | x | السعر مش رقم']);
    await shot('agza-pricedecree-list-1366');
    await page.check(PL+' input[data-i="2"]');assert.equal(await page.textContent(PL+' [data-yes]'),'تنفيذ (3 صنف)');
    await page.click(PL+' [data-yes]');await page.waitForSelector(ASK);await page.keyboard.press('KeyY');
    await waitMsg(/العملية 2/);
    assert.deepEqual(last('price_apply')[1],{kind:'list',note:'949_Pricing_Full_List.xlsx',rows:[{id:5,price:8},{id:7,price:40},{id:8,price:15}]});

    // «رجوع عن العملية»: العملية اللي فوق (الأحدث)
    await page.waitForFunction(()=>document.querySelectorAll('.pd-runs tbody tr[data-k]').length===2);
    assert.equal(await page.isDisabled(W+' [data-act="undo"]'),false);
    await page.click(W+' [data-act="undo"]');await page.waitForSelector(ASK);
    assert.match(await page.textContent(ASK+' .sa-qtext'),/^متأكد من الرجوع عن العملية 2؟/);
    await page.keyboard.press('KeyY');await waitMsg(/رجع/);
    assert.equal(await msg(),'رجع 3 صنف لسعره القديم');
    assert.deepEqual(last('price_run_undo')[1],{id:2});
    await page.waitForFunction(()=>document.querySelectorAll('.pd-runs tbody tr[data-k]').length===3);
    assert.deepEqual((await rowsOf(W+' .pd-runs tbody tr')).map(r=>r.split(' | ').slice(0,2).join(' ')),['3 رجوع','2 من المنشور (اترجع فيها)','1 بالقرار']);
    assert.equal(await page.isDisabled(W+' [data-act="undo"]'),true,'مفيش رجوع عن الرجوع');
    await page.click(W+' .pd-runs tr[data-k="1"] td');assert.equal(await page.isDisabled(W+' [data-act="undo"]'),true,'ولا رجوع مرتين');
    await page.click(W+' .pd-runs tr[data-k="2"] td');assert.equal(await page.isDisabled(W+' [data-act="undo"]'),false);
    assert.deepEqual(db.prices,{5:7,6:30,7:30,8:14.52,9:20});

    // الموبايل (412)
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-pricedecree-412');

    // الصيدلي: للمالك والمشرف بس
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'sami','test-pass-2');await open(p2);
    await p2.waitForSelector('.ag-win[data-kind="pricedecree-denied"]');
    assert.match(await p2.textContent('.ag-win[data-kind="pricedecree-denied"]'),/الشاشة دي للمالك والمشرف/);

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «تعديل سعر بيع الاصناف حسب القرار» like PharmaFly: decree numbers, preview with boxes, only ticked rows change, ministry list (new/old price columns, nearest name unticked, not found list), undo a run, owner/manager only, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
