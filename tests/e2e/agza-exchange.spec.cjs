// «أجزا» (2026-12-09): «عمليات تبادل البضائع» (Ctrl+K). الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: التابين، اضافة عملية وتعديل الاسم، «خروج بضائع» (الصلاحية من اللي عليها رصيد، والكمية الزيادة بتترفض)، «دخول بضائع» (صنف من غير سعر،
// الصلاحية شهر/سنة)، الحفظ (اللي اتبعت للدفتر)، المسودة بعد إعادة التحميل، «حركة العملية» (الخصم بالنسبة، الفرق، الحساب، «متابعة»، الانهاء)،
// «متابعة الحركة»، «طباعة الحركة»، الحذف، الدور اللي مالوش، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS={
  500:{id:500,name_en:'DEMO TAB',name_ar:'',price:30,pack_parts:3,active:true,track_stock:true,onhand:9,has_expiry:true,batches:[{expiry:'2028-07',qty:6},{expiry:'2029-01',qty:3}]},
  600:{id:600,name_en:'DEMO SYRUP',name_ar:'',price:50,pack_parts:1,active:true,track_stock:true,onhand:4,has_expiry:true,batches:[{expiry:'2028-03',qty:4}]},
  9:{id:9,name_en:'DEMO OPEN PRICE',name_ar:'',price:null,pack_parts:1,active:true,track_stock:true,onhand:5,has_expiry:false,batches:[{expiry:null,qty:5}]}};
// زي ph.line_value: الوحدات بتترفع لفوق لأقرب 5 قروش
const lineTotal=(it,packs,units,price)=>{const c=Math.round(price*100),parts=it.pack_parts;return (parts<=1||!units?(packs+(units||0))*c:Math.ceil((packs*c+units*c/parts-0.5)/5-1e-7)*5)/100};

function fakeBooks(){
  const db={ops:[{id:1,name:'صيدلية تجربة',settled:false},{id:2,name:'مكان قديم تجربة',settled:true,settled_at:'2020-05-03T10:00:00+02:00',account:null}],
    docs:[{id:71,no:'9001',xid:2,direction:'out',day:'2020-05-01',time:'10:00',total:60,lines:[{item_id:500,name_en:'DEMO TAB',name_ar:'',pack_parts:3,packs:2,units:0,price:30,expiry:'2021-01',line_total:60}]},
          {id:72,no:'9002',xid:2,direction:'in',day:'2020-05-02',time:'11:00',total:30,lines:[{item_id:500,name_en:'DEMO TAB',name_ar:'',pack_parts:3,packs:1,units:0,price:30,expiry:null,line_total:30}]}],
    saves:[],names:[],finish:[],deleted:[],adj:[]};
  let nextOp=3,nextDoc=100;
  const opRow=o=>{const ds=db.docs.filter(d=>d.xid===o.id),s=dir=>ds.filter(d=>d.direction===dir).reduce((t,d)=>t+d.total,0);
    return {id:o.id,name:o.name,settled:o.settled,settled_at:o.settled_at||null,out_total:s('out'),in_total:s('in'),docs:ds.length,last_at:ds.length?ds[ds.length-1].day+'T'+ds[ds.length-1].time+':00':null}};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='ph'&&body.password==='test-pass-9')return json(200,{token:'tok-ph',name:'صيدلي تجربة',role:'pharmacist'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/gap_alert')return json(200,null);
    if(p==='/items')return json(200,[]);
    if(p==='/v_item_list')return json(200,[{id:500,name_en:'DEMO TAB',name_ar:'',public_price:30,onhand_units:9},{id:501,name_en:'DEMO TAB TWO',name_ar:'',public_price:31,onhand_units:4}]);
    if(p==='/rpc/adjust_item'){db.adj.push(body.q);return json(200,ITEMS[body.q]||null)}
    if(p==='/rpc/cash_accounts_list')return json(200,[{id:1,name:'درج تجربة',active:true},{id:2,name:'خزنة تجربة',active:true},{id:3,name:'حساب متوقف',active:false}]);
    if(p==='/rpc/exchange_list')return json(200,db.ops.map(opRow).sort((a,b)=>(a.settled-b.settled)||(b.id-a.id)));
    if(p==='/rpc/save_exchange'){const q=body.p;db.names.push(q);
      if(q.id){const o=db.ops.find(x=>x.id===q.id);o.name=q.name;return json(200,{id:o.id,name:o.name})}
      const o={id:nextOp++,name:q.name,settled:false};db.ops.push(o);return json(200,{id:o.id,name:o.name})}
    if(p==='/rpc/delete_exchange'){if(db.docs.some(d=>d.xid===body.p_id))return json(400,{message:'العملية دي عليها حركة بضاعة، مش هتتمسح'});
      db.deleted.push(body.p_id);db.ops=db.ops.filter(o=>o.id!==body.p_id);return json(200,{deleted:body.p_id})}
    if(p==='/rpc/save_exchange_doc'){const q=body.p;db.saves.push(q);
      const lines=q.lines.map(l=>{const it=ITEMS[l.item_id],price=it.price==null?l.price:it.price;
        return {item_id:it.id,name_en:it.name_en,name_ar:'',pack_parts:it.pack_parts,packs:l.packs,units:l.units,price,expiry:l.expiry,line_total:lineTotal(it,l.packs,l.units,price)}});
      const d={id:nextDoc++,no:(q.direction==='out'?'XO':'XI')+'-2031-00000'+(db.saves.length),xid:q.exchange_id,direction:q.direction,day:'2031-01-0'+db.saves.length,time:'12:0'+db.saves.length,
        total:Math.round(lines.reduce((s,l)=>s+l.line_total,0)*100)/100,lines};
      db.docs.push(d);return json(200,{id:d.id,no:d.no,total:d.total,repeat:false})}
    if(p==='/rpc/exchange_moves'){const o=db.ops.find(x=>x.id===body.p_id);const ds=db.docs.filter(d=>d.xid===o.id),pick=d=>({id:d.id,no:d.no,day:d.day,time:d.time,total:d.total});
      return json(200,{id:o.id,name:o.name,settled:o.settled,settled_at:o.settled_at||null,out_discount:o.out_discount||0,in_discount:o.in_discount||0,difference:o.difference==null?null:o.difference,
        account_id:o.account_id||null,account:o.account||null,out:ds.filter(d=>d.direction==='out').map(pick),in:ds.filter(d=>d.direction==='in').map(pick)})}
    if(p==='/rpc/exchange_doc'){const d=db.docs.find(x=>x.id===body.p_id),o=db.ops.find(x=>x.id===d.xid);
      return json(200,{id:d.id,no:d.no,direction:d.direction,total:d.total,day:d.day,time:d.time,source:d.xid===2?'pharmafly':'ph',name:o.name,user:d.xid===2?null:'مالك تجربة',lines:d.lines})}
    if(p==='/rpc/finish_exchange'){const q=body.p;db.finish.push(q);const o=db.ops.find(x=>x.id===q.id);
      const ds=db.docs.filter(d=>d.xid===o.id),s=dir=>ds.filter(d=>d.direction===dir).reduce((t,d)=>t+d.total,0);
      Object.assign(o,{settled:true,settled_at:'2031-01-05T12:00:00+02:00',out_discount:q.out_discount,in_discount:q.in_discount,account_id:q.account_id,account:q.account_id===2?'خزنة تجربة':null,
        difference:Math.round(((s('out')-q.out_discount)-(s('in')-q.in_discount))*100)/100});
      return json(200,{id:o.id,difference:o.difference,account_id:q.account_id,money:!!q.account_id&&o.difference!==0})}
    if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة',address:'شارع تجربة'});
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m=1)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const ops=page=>page.$$eval('.xc-rows tr[data-i]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ').trim()));
    // بعد الحفظ أو المسح الشباك بيترسم بالأرقام القديمة الأول، وبعدها القايمة الجديدة بتيجي من الداتابيز:
    // نستنى لحد ما الأرقام الجديدة تظهر بدل ما نقرا أول ما الرسالة تطلع (كانت بتقع ساعات)
    const opsNow=async(page,want)=>{
      await page.waitForFunction(w=>JSON.stringify([...document.querySelectorAll('.xc-rows tr[data-i]')].map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ').trim()))===w,JSON.stringify(want),{timeout:5000}).catch(()=>{});
      return ops(page)};
    const rows=page=>page.$$eval('.xc-grid tbody tr[data-i]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const step=async(page,s,v)=>{const sel=`.xc-entry .aj-in[data-step="${s}"]`;await page.waitForSelector(sel);await page.fill(sel,v);await page.press(sel,'Enter')};
    const msg=page=>page.textContent('#xcMsg');
    const act=(page,a)=>page.click(`.xc [data-act="${a}"]`);

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    // Ctrl+K من القايمة
    await page.keyboard.press('Control+KeyK');
    await page.waitForSelector('.ag-win[data-kind="exchange"] .xc-rows tr[data-i]');
    assert.equal(await page.textContent('.ag-win-bar b'),'عمليات تبادل البضائع');
    assert.deepEqual(await page.$$eval('.xc-tabs button',b=>b.map(x=>x.textContent+(x.classList.contains('on')?'*':''))),['العمليات الحالية*','العمليات السابقة']);
    assert.deepEqual(await page.$$eval('.xc-btns .it-btn',b=>b.map(x=>x.textContent)),['اضافة عملية','حذف العملية','تعديل الاسم','حركة العملية','متابعة الحركة','خروج بضائع','دخول بضائع','طباعة الحركة','خروج']);
    assert.deepEqual(await ops(page),['صيدلية تجربة | 0.00 | 0.00 |']);
    // التابين بالأسهم
    await page.keyboard.press('ArrowLeft');assert.deepEqual(await ops(page),['مكان قديم تجربة | 60.00 | 30.00 | 2020-05-02']);
    await page.keyboard.press('ArrowLeft');
    // اضافة عملية، وتعديل الاسم (F2)
    await act(page,'add');await page.waitForSelector('.sa-pop[data-name="name"] [data-opname]');
    // الاسم الفاضي: «ادخل اسم مناسب لعملية التبادل» (زي فارما فلاي)
    await page.keyboard.press('Enter');assert.equal(await page.textContent('.sa-pop[data-name="name"] .sa-err'),'ادخل اسم مناسب لعملية التبادل');
    await page.fill('.sa-pop [data-opname]','مخزن تجربة');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اتضافت العملية «مخزن تجربة»/.test(document.querySelector('#xcMsg').textContent));
    assert.deepEqual(await ops(page),['مخزن تجربة | 0.00 | 0.00 |','صيدلية تجربة | 0.00 | 0.00 |']);
    assert.equal(await page.$eval('.xc-rows tr.on td',t=>t.textContent),'مخزن تجربة','العملية الجديدة متعلّمة');
    await page.keyboard.press('F2');await page.waitForSelector('.sa-pop[data-name="name"]');
    assert.equal(await page.inputValue('.sa-pop [data-opname]'),'مخزن تجربة');
    await page.fill('.sa-pop [data-opname]','مخزن تجربة 2');await page.click('.sa-pop [data-ok]');
    await page.waitForFunction(()=>/الاسم اتعدّل/.test(document.querySelector('#xcMsg').textContent));
    assert.deepEqual(db.names,[{name:'مخزن تجربة'},{id:3,name:'مخزن تجربة 2'}]);

    // «خروج بضائع»
    await act(page,'out');await page.waitForSelector('.xc-entry .aj-in[data-step="code"]');
    assert.equal(await page.textContent('.ag-win-bar b'),'صرف بضائع لـ مخزن تجربة 2');
    assert.deepEqual(await page.$$eval('.xc-grid thead th',t=>t.map(x=>x.textContent)),['م','كود الصنف*','اسم الصنف','كمية','أجزاء','سعر البيع','الصلاحية','الاجمالى']);
    await step(page,'code','500');await page.waitForSelector('.xc-entry .aj-in[data-step="qty"]');
    assert.match(await msg(page),/الموجود: 07\/2028 ← 2 علبة · 01\/2029 ← 1 علبة/);
    await step(page,'qty','1');await step(page,'parts','2');
    await page.waitForSelector('.sa-pop[data-name="expiry"] tbody tr.on');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="expiry"] tbody tr',r=>r.map(x=>x.textContent)),['07/20282 علبة','01/20291 علبة']);
    // 01/2029 فيها علبة واحدة (3) والمطلوب علبة و2 (5): مرفوض جوه الشباك، و07/2028 تكفي
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    assert.equal(await page.textContent('.sa-pop[data-name="expiry"] [data-err]'),'الكمية أكتر من الموجود بالصلاحية دي');
    await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');
    // سطر لسه بيتكتب: «انهاء» بيقف ويقول، كان بيحفظ من غيره (2026-12-23). واسم في خانة الكود = بحث بالاسم
    await step(page,'code','600');await page.waitForSelector('.xc-entry .aj-in[data-step="qty"]');await act(page,'save');assert.match(await msg(page),/كمّل السطر اللي بتكتبه/);
    await page.keyboard.press('Escape');
    // صلاحية واحدة بتتاخد لوحدها، والكمية الزيادة بتترفض
    await step(page,'code','600');await step(page,'qty','9');
    assert.match(await msg(page),/الكمية أكتر من الموجود بصلاحية 03\/2028/);
    await step(page,'qty','1');
    assert.deepEqual(await rows(page),['1 | 500 | DEMO TAB | 1 | 2 | 30.00 | 07/2028 | 50.00','2 | 600 | DEMO SYRUP | 1 | 0 | 50.00 | 03/2028 | 50.00']);
    assert.equal(await page.textContent('[data-s="total"]'),'100.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-exchange-out-1366.png')});
    // المسودة بتفضل بعد إعادة التحميل
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await menu(page,'عمليات تبادل البضائع');await page.waitForSelector('.xc-rows tr[data-i]');
    assert.match(await msg(page),/فيه صرف بضائع لـ «مخزن تجربة 2» لسه ماتحفظش/);
    // زي فارما فلاي: الصرف اللي لسه ماتحفظش لازم يخلص قبل أي استقبال
    await act(page,'in');assert.equal(await msg(page),'توجد عملية تبادل - صرف بضائع يجب انهائها اولا («مخزن تجربة 2»)');
    assert.equal(await page.textContent('.ag-win-bar b'),'عمليات تبادل البضائع');
    await act(page,'out');await page.waitForSelector('.xc-grid tbody tr[data-i]');
    assert.equal((await rows(page)).length,2);
    // «انهاء» ← «حفظ العملية؟» (نعم عليها المؤشر)
    await act(page,'save');await page.waitForSelector('.sa-pop[data-name="ask"]');assert.equal(await page.textContent('.sa-qtext'),'حفظ العملية؟');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اتحفظ صرف البضائع \(XO-2031-000001\) — الاجمالى 100.00/.test((document.querySelector('#xcMsg')||{}).textContent||''));
    assert.deepEqual(db.saves[0],{client_uuid:db.saves[0].client_uuid,exchange_id:3,direction:'out',
      lines:[{item_id:500,packs:1,units:2,price:null,expiry:'2028-07'},{item_id:600,packs:1,units:0,price:null,expiry:'2028-03'}]});
    assert.match(db.saves[0].client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(await page.textContent('.ag-win-bar b'),'عمليات تبادل البضائع');
    assert.deepEqual(await opsNow(page,['مخزن تجربة 2 | 100.00 | 0.00 | 2031-01-01','صيدلية تجربة | 0.00 | 0.00 |']),['مخزن تجربة 2 | 100.00 | 0.00 | 2031-01-01','صيدلية تجربة | 0.00 | 0.00 |']);

    // «دخول بضائع»: صنف من غير سعر، وصلاحية بتتكتب
    await act(page,'in');await page.waitForSelector('.xc-entry .aj-in[data-step="code"]');
    assert.equal(await page.textContent('.ag-win-bar b'),'استلام بضائع من مخزن تجربة 2');
    await step(page,'code','9');await page.waitForSelector('.xc-entry .aj-in[data-step="price"]');assert.match(await msg(page),/مالوش سعر: اكتب سعر العلبة/);
    await step(page,'price','12.5');await step(page,'qty','2');
    await step(page,'code','600');await step(page,'qty','2');
    await page.waitForSelector('.xc-entry .aj-in[data-step="expiry"]');
    await step(page,'expiry','13/28');assert.match(await msg(page),/الصلاحية شهر\/سنة/);
    await step(page,'expiry','٧/٢٨');
    // الاسم + Enter = بحث، وEsc يرجع
    await step(page,'code','demo');await page.waitForSelector('.sa-pop[data-name="find"] tbody tr.on');
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="find"]',{state:'detached'});
    assert.deepEqual(await rows(page),['1 | 9 | DEMO OPEN PRICE | 2 | 0 | 12.50 |  | 25.00','2 | 600 | DEMO SYRUP | 2 | 0 | 50.00 | 07/2028 | 100.00']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-exchange-in-1366.png')});
    const saveBox=await page.locator('.xc [data-act="save"]').boundingBox();
    assert.ok(saveBox.y+saveBox.height<=768,'«انهاء» باين على 1366×768');
    await act(page,'save');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اتحفظ استلام البضائع \(XI-2031-000002\) — الاجمالى 125.00/.test((document.querySelector('#xcMsg')||{}).textContent||''));
    assert.deepEqual(db.saves[1].lines,[{item_id:9,packs:2,units:0,price:12.5,expiry:null},{item_id:600,packs:2,units:0,price:null,expiry:'2028-07'}]);
    assert.deepEqual(db.adj,['500','600','600','9','600'],'الصنف من ph.adjust_item (الاسم مش بينادي عليه)');

    // «حركة العملية» (Enter): الخصم بالنسبة، الفرق، «متابعة»، الحساب، والانهاء
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="moves"] [data-diff]');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="moves"] h3',h=>h.map(x=>x.textContent)),['البضائع المنصرفة','بضائع تم استلامها']);
    assert.deepEqual(await page.$$eval('[data-side="out"] tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join(' | '))),['XO-2031-000001 | 2031-01-01 | 12:01 | 100.00']);
    assert.equal(await page.textContent('[data-diff]'),'-25.00');
    assert.equal(await page.textContent('[data-hint]'),'علينا (بيخرج من الخزنة)');
    await page.fill('[data-pct="out"]','10');
    assert.equal(await page.inputValue('[data-val="out"]'),'10.00');assert.equal(await page.textContent('[data-net="out"]'),'90.00');
    assert.equal(await page.textContent('[data-diff]'),'-35.00');
    await page.fill('[data-val="in"]','200');assert.match(await page.textContent('.sa-pop[data-name="moves"] [data-err]'),/الخصم أكبر من القيمة/);
    await page.fill('[data-val="in"]','0');
    assert.deepEqual(await page.$$eval('[data-acc] option',o=>o.map(x=>x.textContent)),['من غير حساب (تتقفل بس)','درج تجربة','خزنة تجربة'],'الحساب المتوقف مش في القايمة');
    await page.selectOption('[data-acc]','2');
    await page.dblclick('[data-side="in"] tbody tr[data-k="0"]');
    await page.waitForSelector('.sa-pop[data-name="doc"] .xc-doclines tbody tr');
    assert.equal(await page.textContent('.sa-pop[data-name="doc"] .sa-popbar b'),'استلام بضائع من مخزن تجربة 2');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="doc"] tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join(' | '))),
      ['1 | 9 | DEMO OPEN PRICE | 2 | 0 | 12.50 |  | 25.00','2 | 600 | DEMO SYRUP | 2 | 0 | 50.00 | 07/2028 | 100.00']);
    await page.click('.sa-pop[data-name="doc"] [data-docprint]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/استلام بضائع من مخزن تجربة 2/.test(f.contentDocument.body.textContent)&&/DEMO SYRUP/.test(f.contentDocument.body.textContent)&&/125\.00/.test(f.contentDocument.body.textContent)&&/فقط/.test(f.contentDocument.body.textContent)});
    if(shots){const h=await page.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.documentElement.outerHTML);const pv=await page.context().newPage();await pv.setViewportSize({width:560,height:800});await pv.setContent(h);await pv.screenshot({path:path.join(shots,'agza-exchange-sheet.png')});await pv.close();}
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="doc"]',{state:'detached'});
    if(shots)await page.screenshot({path:path.join(shots,'agza-exchange-moves-1366.png')});
    await page.click('[data-finish]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/فرق 35.00 هيخرج من «خزنة تجربة»/);
    await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await page.waitForFunction(()=>/خلصت والفرق اتسجل على الحساب/.test(document.querySelector('#xcMsg').textContent));
    assert.deepEqual(db.finish,[{id:3,out_discount:10,in_discount:0,account_id:2}]);
    assert.equal(await page.$eval('.xc-tabs .on',b=>b.textContent),'العمليات السابقة','راحت العمليات السابقة');
    assert.deepEqual(await opsNow(page,['مخزن تجربة 2 | 100.00 | 125.00 | 2031-01-02','مكان قديم تجربة | 60.00 | 30.00 | 2020-05-02']),['مخزن تجربة 2 | 100.00 | 125.00 | 2031-01-02','مكان قديم تجربة | 60.00 | 30.00 | 2020-05-02']);
    // المقفولة: «خروج بضائع» مرفوض، و«حركة العملية» من غير انهاء
    await act(page,'out');assert.equal(await msg(page),'هذه العملية منتهية لايمكن صرف او استقبال بضاعة لها');
    await act(page,'rename');assert.equal(await msg(page),'هذه العملية منتهية لا يمكن تغيير اسمها');assert.equal(await page.$('.sa-pop[data-name="name"]'),null);
    await act(page,'moves');await page.waitForSelector('.sa-pop[data-name="moves"]');
    assert.equal(await page.$('[data-finish]'),null);assert.match(await page.textContent('.sa-pop[data-name="moves"]'),/خزنة تجربة/);
    await page.keyboard.press('Escape');
    // «متابعة الحركة» على العملية القديمة (من فارما فلاي)
    await page.keyboard.press('ArrowDown');await act(page,'follow');await page.waitForSelector('.sa-pop[data-name="follow"] tbody tr.on');
    assert.deepEqual(await page.$$eval('.xc-follow tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join(' | '))),
      ['صرف بضائع | 9001 | 2020-05-01 | 10:00 | 60.00','استلام بضائع | 9002 | 2020-05-02 | 11:00 | 30.00']);
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="doc"]');
    assert.match(await page.textContent('.xc-dochead'),/من فارما فلاي/);
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');
    // «طباعة الحركة»
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.querySelector('.xc-sheet').textContent+'|'+document.body.className)});
    await page.keyboard.press('ArrowUp');await act(page,'print');
    await page.waitForFunction(()=>window.__printed.length===1);
    const printed=await page.evaluate(()=>window.__printed[0]);
    assert.match(printed,/^صيدلية تجربةملخص عمليات التبادل التى تمت على حساب مخزن تجربة 2/);assert.match(printed,/قيمة الخصم 10.00 — (قيمة البضائع المنصرفة )?بعد الخصم 90.00/);
    assert.match(printed,/قيمة البضائع المنصرفة \d/);assert.match(printed,/قيمة البضائع المستلمة \d/);
    // ترقيم الصفحات زي فارما فلاي (نفس ترقيم جدول التقارير)
    assert.equal(await page.evaluate(()=>{const s=document.querySelector('.xc-sheet');s.classList.add('cd-print');document.body.classList.add('cd-printing');
      const ok=[...document.styleSheets].some(ss=>{try{return [...ss.cssRules].some(r=>/xc-sheet\.cd-print/.test(r.cssText)&&/agza-report/.test(r.cssText))}catch(e){return false}});
      s.classList.remove('cd-print');document.body.classList.remove('cd-printing');return ok}),true);
    // الورقة بتبدأ من أول الصفحة حتى لو الشباك متحرّك من مكانه، والشاشة المستخبية مابتاخدش صفحات زيادة
    await page.emulateMedia({media:'print'});
    assert.deepEqual(await page.evaluate(()=>{const s=document.querySelector('.xc-sheet'),w=s.closest('.ag-win');w.style.setProperty('--dx','60px');w.style.setProperty('--dy','140px');
      s.classList.add('cd-print');document.body.classList.add('cd-printing');const r=s.getBoundingClientRect(),out=[r.top+scrollY,r.left,document.querySelector('.ag-app').getBoundingClientRect().height];
      s.classList.remove('cd-print');document.body.classList.remove('cd-printing');w.style.removeProperty('--dx');w.style.removeProperty('--dy');return out}),[0,0,0]);
    await page.emulateMedia({media:null});
    assert.match(printed,/فرق القيمة: -35.00 — العملية خلصت على «خزنة تجربة»/);assert.match(printed,/cd-printing/);
    // الحذف: اللي عليها حركة لأ، والفاضية آه
    await act(page,'delete');assert.match(await msg(page),/عليها حركة بضاعة، مش هتتمسح/);
    await page.click('.xc-tabs [data-tab="cur"]');await act(page,'delete');await page.waitForSelector('.sa-pop[data-name="ask"]');
    await page.click('.sa-pop[data-name="ask"] [data-yes]');await page.waitForFunction(()=>/العملية اتمسحت/.test(document.querySelector('#xcMsg').textContent));
    assert.deepEqual(db.deleted,[1]);assert.deepEqual(await opsNow(page,[]),[]);
    assert.match(await page.textContent('.xc-rows'),/مفيش عمليات/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-exchange-list-1366.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-win',{state:'detached'});
    await ctx.close();

    // دور مالوش
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'ph','test-pass-9');await menu(p2,'عمليات تبادل البضائع');
    assert.match(await p2.textContent('.ag-win-body'),/الشاشة دي للمالك والمدير/);
    await c2.close();

    // الموبايل
    db.ops.push({id:9,name:'صيدلية موبايل تجربة',settled:false});
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await menu(p3,'عمليات تبادل البضائع');await p3.waitForSelector('.xc-rows tr[data-i]');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'القايمة جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-exchange-412.png'),fullPage:true});
    await act(p3,'in');await step(p3,'code','500');await step(p3,'qty','1');await step(p3,'parts','1');await step(p3,'expiry','07/2028');
    assert.equal(await p3.textContent('[data-s="total"]'),'40.00');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'الصرف جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-exchange-in-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html exchange (tabs, add/rename/delete, goods out with expiry pick, goods in with typed expiry, draft, save, moves with discount/difference/account/finish, follow, print, role, 412)');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
