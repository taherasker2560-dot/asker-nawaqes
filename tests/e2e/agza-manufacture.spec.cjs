// «أجزا» (2026-12-11): «تنفيذ أمر تصنيـــــع» (الأصناف ← عمليات أخرى) زي فارما فلاي (Manufact). الدفتر (/rest/v1) مزيّف في الذاكرة
// بأصناف وأرقام مصنوعة: مفيش PostgreSQL ولا أي طلب بره. بيجرب: الرقم المقترح، الصنف اللي مش بيتصنع أو مالوش وصفة، «المطلوب والموجود»
// والناقص، الحفظ، «تعديل امر تصنيع» بسؤال فارما فلاي، «بحث» وأمر فارما فلاي للعرض بس، «جديد»، الأمر اللي ماتحفظش بيرجع بعد قفل الصفحة،
// للمالك والمدير بس، وعرض 412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const ITEMS={7001:{id:7001,name_en:'DEMO MADE CREAM',pack_parts:1,public_price:50,manufactured:true,active:true},
    7002:{id:7002,name_en:'DEMO BASE',pack_parts:10,public_price:30,manufactured:false,active:true,raw:true},
    7003:{id:7003,name_en:'DEMO OIL',pack_parts:1,public_price:8,manufactured:false,active:true},
    7004:{id:7004,name_en:'DEMO TABS',pack_parts:1,public_price:9,manufactured:false,active:true},
    7005:{id:7005,name_en:'DEMO NO RECIPE',pack_parts:1,public_price:12,manufactured:true,active:true}};
  const RECIPE={7001:[[7002,15],[7003,1]]},COST={7002:2,7003:3},stock={7002:70,7003:10};
  const db={calls:[],saves:[],orders:[{id:1,no:'15',day:'2030-10-01',memo:null,source:'pharmafly',lines:[{item_id:7001,packs:5,memo:null,price:50,unit_cost:null}],total_cost:null,edits:0,at:'2030-10-01 10:00',user:null}],uuids:{}};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'sami':['test-pass-2','tok-sami','pharmacist','صيدلى تجربة']};
  const packCost=id=>(RECIPE[id]||[]).reduce((s,[c,q])=>s+q*COST[c],0);
  function need(lines,oid){
    const used={};if(oid){const o=db.orders.find(x=>x.id===oid);o.lines.forEach(l=>(RECIPE[l.item_id]||[]).forEach(([c,q])=>{used[c]=(used[c]||0)+q*l.packs}))}
    const n={};lines.forEach(l=>(ITEMS[l.item_id].manufactured?RECIPE[l.item_id]||[]:[]).forEach(([c,q])=>{n[c]=(n[c]||0)+q*l.packs}));
    const parts=Object.keys(n).map(Number).map(c=>{const have=stock[c]+(used[c]||0);return {item_id:c,name:ITEMS[c].name_en,parts:ITEMS[c].pack_parts,raw_material:!!ITEMS[c].raw,need:n[c],have,short:have<n[c],unit_cost:COST[c],cost:n[c]*COST[c]}})
      .sort((a,b)=>(b.short-a.short)||a.name.localeCompare(b.name));
    const rows=lines.map(l=>{const i=ITEMS[l.item_id];return {item_id:i.id,name:i.name_en,parts:i.pack_parts,price:i.public_price,packs:l.packs,manufactured:i.manufactured,parts_count:(RECIPE[i.id]||[]).length,
      pack_cost:RECIPE[i.id]?packCost(i.id):null,cost:RECIPE[i.id]?packCost(i.id)*l.packs:null}});
    return {lines:rows,parts,total_cost:rows.reduce((s,r)=>s+(r.cost||0),0),short:parts.filter(p=>p.short).length,allow_negative:false};
  }
  function orderOut(o){
    const spent={};if(o.source==='ph')o.lines.forEach(l=>(RECIPE[l.item_id]||[]).forEach(([c,q])=>{spent[c]=(spent[c]||0)+q*l.packs}));
    return {id:o.id,no:o.no,day:o.day,memo:o.memo,total_cost:o.total_cost,source:o.source,at:o.at,user:o.user,edited_at:o.edits?'2031-01-15 12:30':null,edits:o.edits,
      lines:o.lines.map((l,i)=>({line_no:i+1,item_id:l.item_id,name:ITEMS[l.item_id].name_en,parts:ITEMS[l.item_id].pack_parts,packs:l.packs,price:l.price,memo:l.memo,unit_cost:l.unit_cost,
        cost:l.unit_cost==null?null:l.unit_cost*l.packs,expiry:o.source==='ph'?'2031-06-30':null})),
      parts:Object.keys(spent).map(Number).map(c=>({item_id:c,name:ITEMS[c].name_en,parts:ITEMS[c].pack_parts,units:spent[c],cost:spent[c]*COST[c]}))};
  }
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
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
    db.calls.push(p);
    if(p==='/items'&&sp.get('manufactured')==='eq.true')return json(200,Object.values(ITEMS).filter(i=>i.manufactured).map(i=>({id:i.id,name_en:i.name_en,name_ar:null,public_price:i.public_price,pack_parts:i.pack_parts,active:i.active})));
    if(p==='/rpc/adjust_item'){const i=ITEMS[Number(body.q)];return json(200,i?{id:i.id,name_en:i.name_en,price:i.public_price,pack_parts:i.pack_parts,active:true,track_stock:true,onhand:0,has_expiry:true,batches:[]}:null)}
    if(p==='/rpc/manufacture_need')return json(200,need(body.p.lines,body.p.id));
    if(p==='/rpc/manufacture_list'){const q=body.p||{},t=String(q.q||'').trim().toLowerCase();
      const rows=db.orders.filter(o=>(!q.from||o.day>=q.from)&&(!q.to||o.day<=q.to)&&(!t||o.no.toLowerCase().includes(t)||(o.memo||'').toLowerCase().includes(t)||o.lines.some(l=>ITEMS[l.item_id].name_en.toLowerCase().includes(t))))
        .sort((a,b)=>b.day.localeCompare(a.day)||b.id-a.id).map(o=>({id:o.id,no:o.no,day:o.day,memo:o.memo,total_cost:o.total_cost,source:o.source,edited:o.edits>0,user:o.user,lines:o.lines.length,items:o.lines.map(l=>ITEMS[l.item_id].name_en).join('، ')}));
      return json(200,{today:'2031-01-15',next_no:String(Math.max(0,...db.orders.map(o=>Number(o.no)||0))+1),rows})}
    if(p==='/rpc/manufacture_order')return json(200,orderOut(db.orders.find(o=>o.id===body.p_id)));
    if(p==='/rpc/save_manufacture'){const q=body.p;db.saves.push(q);
      if(db.uuids[q.client_uuid]){const o=db.orders.find(x=>x.id===db.uuids[q.client_uuid]);return json(200,{id:o.id,no:o.no,total_cost:o.total_cost,lines:o.lines.length,edited:false,repeat:true})}
      if(db.orders.some(o=>o.source==='ph'&&o.no===q.no&&o.id!==q.id))return json(400,{message:'رقم أمر التشغيل ده متسجل قبل كده'});
      const nd=need(q.lines,q.id);if(nd.short)return json(400,{message:'الرصيد مايكفيش: '+nd.parts.find(x=>x.short).name});
      let o=q.id?db.orders.find(x=>x.id===q.id):null;
      if(o){(o.lines).forEach(l=>(RECIPE[l.item_id]||[]).forEach(([c,k])=>{stock[c]+=k*l.packs}));o.edits+=1}
      else{o={id:db.orders.length+1,source:'ph',edits:0,at:'2031-01-15 11:00',user:'مالك تجربة'};db.orders.push(o)}
      Object.assign(o,{no:q.no,day:q.day,memo:q.memo,total_cost:nd.total_cost,lines:q.lines.map(l=>({item_id:l.item_id,packs:l.packs,memo:l.memo,price:ITEMS[l.item_id].public_price,unit_cost:packCost(l.item_id)/ITEMS[l.item_id].pack_parts}))});
      q.lines.forEach(l=>(RECIPE[l.item_id]||[]).forEach(([c,k])=>{stock[c]-=k*l.packs}));
      db.uuids[q.client_uuid]=o.id;
      return json(200,{id:o.id,no:o.no,total_cost:o.total_cost,lines:o.lines.length,edited:!!q.id,repeat:false})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle,stock};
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
    const open=async pg=>{await pg.evaluate(()=>{const it=window.AgzaApp.MENUS[1].items.find(x=>x.name==='عمليات أخرى').sub.find(x=>x[3]==='manufacture');
      document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>b.textContent.includes(it[0])).click()})};
    const W='.ag-win[data-kind="manufacture"]',ASK=W+' .sa-pop[aria-label="تأكيد"]';
    const msg=()=>page.textContent(W+' #mfMsg');
    const waitMsg=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.ag-win[data-kind="manufacture"] #mfMsg')||{}).textContent||''),re.source);
    const rowsOf=sel=>page.$$eval(sel,r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const entry=async(text)=>{await page.fill(W+' .aj-in',String(text));await page.press(W+' .aj-in','Enter')};
    const lines=()=>rowsOf(W+' .sa-rows tr[data-i]');

    await login(page,'taher','test-pass-1');
    await open(page);
    await page.waitForFunction(()=>document.getElementById('mfNo')&&document.getElementById('mfNo').value==='16');
    assert.equal(await page.inputValue('#mfDay'),'2031-01-15','تاريخ التشغيل = يوم الشغل');
    assert.equal(await page.textContent(W+' .mf-state'),'أمر تشغيل جديد');
    assert.equal(await page.isDisabled(W+' [data-act="edit"]'),true);

    // الصنف لازم «يصنع من المكونات» وله وصفة
    await entry('7004');await waitMsg(/مش صنف بيتصنع/);
    assert.match(await msg(),/«DEMO TABS» مش صنف بيتصنع: علّم «صنف \(له رصيد\) يصنع من المكونات التالية» في كارت الصنف/);
    await entry('7005');await waitMsg(/مالوش مكونات/);

    // «اختار من الأصناف اللي بتتصنع»
    await page.click(W+' [data-act="pick"]');const PK=W+' .sa-pop[data-name="pick"]';await page.waitForSelector(PK+' tr[data-k]');
    assert.deepEqual(await rowsOf(PK+' tbody tr'),['7001 | DEMO MADE CREAM | 50.00','7005 | DEMO NO RECIPE | 12.00']);
    await page.fill('#mfPickQ','cream');await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="pick"] tr[data-k]').length===1);
    await page.keyboard.press('Enter');await page.waitForSelector(PK,{state:'detached'});
    await page.waitForSelector(W+' .aj-in[data-step="packs"]');
    await entry('4');await page.waitForSelector(W+' .aj-in[data-step="memo"]');
    await entry('DEMO سطر');
    await page.waitForFunction(()=>document.querySelectorAll('.ag-win[data-kind="manufacture"] .mf-parts tr').length===2&&!/اكتب/.test(document.querySelector('.mf-parts').textContent));
    assert.deepEqual(await lines(),['1 | 7001 | DEMO MADE CREAM | 4 | 50.00 | 33.00 | 132.00 |  | DEMO سطر']);
    assert.deepEqual(await rowsOf(W+' .mf-parts tr'),['DEMO BASE خام | 6 علبة | 7 علبة','DEMO OIL | 4 علبة | 10 علبة'],'المطلوب والموجود بالعلب');
    assert.match(await page.textContent(W+' .mf-sum'),/المكونات مكفية/);
    assert.equal(await page.textContent(W+' [data-s="total"]'),'132.00');
    await page.fill('#mfMemo','DEMO تشغيلة');
    await shot('agza-manufacture-1366');

    // سطر زيادة = ناقص (بالأحمر) والحفظ مش هيعدّي، وDel بيشيله
    await entry('7001');await page.waitForSelector(W+' .aj-in[data-step="packs"]');await entry('1');await entry('');
    await page.waitForSelector(W+' .mf-parts tr.mf-short');
    assert.deepEqual(await rowsOf(W+' .mf-parts tr.mf-short'),['DEMO BASE خام | 7 علبة + 5 جزء | 7 علبةناقص 5 جزء']);
    assert.match(await page.textContent(W+' .mf-sum'),/ناقص 1 مكوّن: الحفظ مش هيعدّي/);
    await page.press(W+' .aj-in','Delete');await page.waitForSelector(ASK);
    assert.equal(await page.textContent(ASK+' .sa-qtext'),'حذف السطر «DEMO MADE CREAM»؟');
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.querySelectorAll('.ag-win[data-kind="manufacture"] .sa-rows tr[data-i]').length===1);
    await page.waitForFunction(()=>!document.querySelector('.mf-parts tr.mf-short'));

    // الحفظ [F10]
    await page.press(W+' .aj-in','F10');
    await waitMsg(/اتحفظ أمر التشغيل رقم 16/);
    const s1=db.saves.at(-1);
    assert.deepEqual(Object.assign({},s1,{client_uuid:'x'}),{client_uuid:'x',id:null,no:'16',day:'2031-01-15',memo:'DEMO تشغيلة',lines:[{item_id:7001,packs:4,memo:'DEMO سطر'}]});
    assert.match(s1.client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(await msg(),'اتحفظ أمر التشغيل رقم 16: المكونات طلعت من المخزن، و1 صنف دخل بتكلفة 132.00');
    assert.match(await page.textContent(W+' .mf-state'),/^أمر محفوظ: 2031-01-15 11:00 · مالك تجربة$/);
    assert.deepEqual(await lines(),['1 | 7001 | DEMO MADE CREAM | 4 | 50.00 | 33.00 | 132.00 | 06/2031 | DEMO سطر'],'الصلاحية = أقرب صلاحية في المكونات');
    assert.equal(await page.textContent(W+' .mf-nh'),'المكونات اللي اتصرفت');
    assert.deepEqual(await rowsOf(W+' .mf-parts tr'),['DEMO BASE | 6 علبة | 120.00','DEMO OIL | 4 علبة | 12.00']);
    assert.equal(await page.isDisabled('#mfNo'),true);assert.equal(await page.isDisabled(W+' [data-act="save"]'),true);assert.equal(await page.isDisabled(W+' [data-act="edit"]'),false);
    assert.deepEqual(books.stock,{7002:10,7003:6});
    await shot('agza-manufacture-saved-1366');

    // «تعديل امر تصنيع»: دبل كليك يرجّع السطر للكتابة، والحفظ بسؤال فارما فلاي
    await page.click(W+' [data-act="edit"]');await waitMsg(/تعديل امر تصنيع/);
    assert.match(await page.textContent(W+' .mf-state'),/^تعديل امر تصنيع: /);
    await page.dblclick(W+' .sa-rows tr[data-i="0"] td:nth-child(3)');
    await page.waitForSelector(W+' .aj-in[data-step="packs"]');assert.equal(await page.inputValue(W+' .aj-in'),'4');
    await entry('2');await page.waitForSelector(W+' .aj-in[data-step="memo"]');assert.equal(await page.inputValue(W+' .aj-in'),'DEMO سطر');await entry('DEMO سطر');
    await page.waitForFunction(()=>/3 علبة/.test(document.querySelector('.mf-parts').textContent));
    assert.deepEqual(await rowsOf(W+' .mf-parts tr'),['DEMO BASE خام | 3 علبة | 7 علبة','DEMO OIL | 2 علبة | 10 علبة'],'الموجود فيه اللي الأمر صرفه قبل كده');
    await page.click(W+' [data-act="save"]');await page.waitForSelector(ASK);
    assert.equal(await page.textContent(ASK+' .sa-qtext'),'حفظ التعديلات الجديدة؟');
    await page.keyboard.press('Enter');
    await waitMsg(/اتعدّل أمر التشغيل رقم 16/);
    assert.equal(db.saves.at(-1).id,2);assert.deepEqual(db.saves.at(-1).lines,[{item_id:7001,packs:2,memo:'DEMO سطر'}]);
    assert.notEqual(db.saves.at(-1).client_uuid,s1.client_uuid);
    assert.match(await page.textContent(W+' .mf-state'),/اتعدّل 1 مرة \(آخر مرة 2031-01-15 12:30\)/);
    assert.deepEqual(books.stock,{7002:40,7003:8});

    // «بحث»: الأوامر بالأحدث، وأمر فارما فلاي للعرض بس
    await page.click(W+' [data-act="find"]');const FD=W+' .sa-pop[data-name="find"]';await page.waitForSelector(FD+' tr[data-k="1"]');
    assert.deepEqual(await rowsOf(FD+' tbody tr'),['16 اتعدّل | 2031-01-15 | DEMO MADE CREAM | 66.00 | DEMO تشغيلة','15 فارما فلاي | 2030-10-01 | DEMO MADE CREAM |  | ']);
    await page.fill('#mfFq','تشغيلة');await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="find"] tr[data-k]').length===1);
    await page.fill('#mfFq','');await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="find"] tr[data-k]').length===2);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await waitMsg(/من فارما فلاي: للعرض بس/);
    assert.equal(await page.inputValue('#mfNo'),'15');assert.equal(await page.isDisabled(W+' [data-act="edit"]'),true);
    assert.match(await page.textContent(W+' .mf-parts'),/حركته في المخزن جاية من تاريخ الأصناف/);

    // «جديد»: الرقم اللي بعده
    await page.click(W+' [data-act="new"]');await page.waitForFunction(()=>document.getElementById('mfNo').value==='17');
    assert.equal(await page.textContent(W+' .mf-state'),'أمر تشغيل جديد');

    // الأمر اللي ماتحفظش: «خروج» بيسأل، و«لا» بيسيبه؛ ولو الصفحة اتقفلت بيرجع
    await entry('7001');await page.waitForSelector(W+' .aj-in[data-step="packs"]');await entry('3');await entry('');
    await page.waitForFunction(()=>document.querySelectorAll('.ag-win[data-kind="manufacture"] .sa-rows tr[data-i]').length===1);
    await page.click(W+' [data-act="exit"]');await page.waitForSelector(ASK);
    assert.equal(await page.textContent(ASK+' .sa-qtext'),'هل تود الغاء العملية؟');
    await page.keyboard.press('KeyN');   // «نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N
    await page.waitForSelector(ASK,{state:'detached'});assert.ok(await page.$(W));
    await page.goto(base+'agza.html');await page.waitForSelector('#app:not(.hidden)');await open(page);
    await waitMsg(/فيه أمر تشغيل لسه ماتحفظش \(1 صنف\)/);
    assert.deepEqual((await lines()).map(r=>r.split(' | ').slice(0,4).join(' | ')),['1 | 7001 | DEMO MADE CREAM | 3']);
    await page.waitForSelector(W+' .mf-parts tr td.mf-u');

    // الموبايل (412)
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-manufacture-412');
    await page.setViewportSize({width:1366,height:768});
    await page.click(W+' [data-act="exit"]');await page.waitForSelector(ASK);await page.keyboard.press('KeyY');await page.waitForSelector(W,{state:'detached'});
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('agza.manufacture.')).length),0,'الإلغاء بيمسح المحفوظ');

    // الصيدلي: للمالك والمدير بس
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'sami','test-pass-2');await open(p2);
    await p2.waitForSelector('.ag-win[data-kind="manufacture-denied"]');
    assert.match(await p2.textContent('.ag-win[data-kind="manufacture-denied"]'),/الشاشة دي للمالك والمدير/);

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «تنفيذ أمر تصنيع» like PharmaFly: next number, made items only (with a recipe), needed vs in stock with shortage, save, «تعديل امر تصنيع» with its question, find + PharmaFly orders view-only, new, unsaved order comes back, owner/manager only, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
