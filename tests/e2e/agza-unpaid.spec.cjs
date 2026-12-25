// «أجزا» (2026-12-11): «حفظ مع استلام جزء من الثمن» من شاشة البيع (انهاء و F4 في شباك النقدية)، و«المبيعات المحفوظة» (خيارات ← 7)
// و«مبيعات نقدية لم تسدد» (قايمة مبيعات): استلام نقدية لحد الباقي، الكاشير بالبيعة كلها والباقى للعميل، الاسكانر برقم الفاتورة،
// «الحركة»، وإيصال الاستلام. الدفتر (/rest/v1) مزيّف بأرقام وأسماء مصنوعة: مفيش PostgreSQL ولا طلب بره. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: صنف مصنوع، وبيعة واحدة مستنية الكاشير من الأول
function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',pack_parts:1,price:100,onhand:9,batches:[{batch_id:71,expiry:'2028-04-30',qty:9}]},
      {id:302,name_en:'DEMOSYR 60',name_ar:'ديمو شراب',pack_parts:1,price:50,onhand:5,batches:[{batch_id:72,expiry:'2028-06-30',qty:5}]}],
    sales:[{id:1,no:'S-2031-000001',open_kind:'cashier',open_name:null,at:'2031-01-15T09:30:00+02:00',subtotal:24,discount:0,total:24,paid:0,unpaid:24,by:'بياع تجربة',
      lines:[{item_id:301,name:'DEMOTAB 10',parts:1,unit:'علبة',qty:1,total:24,expiry:'2028-04-30'}],cols:[]}],
    posted:[],collects:[],calls:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const c2=n=>Math.round(n*100)/100;
  const got=s=>c2(s.cols.reduce((a,x)=>a+x.amount,0));
  const row=s=>({id:s.id,no:s.no,kind:s.open_kind,name:s.open_name,at:s.at,total:s.total,paid:c2(s.paid+got(s)),left:c2(s.unpaid-got(s)),collected:s.cols.length,
    last_at:s.cols.length?s.cols.at(-1).at:null,by:s.by});
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),m=req.method();
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(m+' '+p);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      // بياع بقايمة المبيعات بس: «المبيعات المحفوظة» من شاشة البيع مسموحاله
      if(body.username==='bayaa'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'بياع تجربة',role:'pharmacist',menus:['sales'],perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-2'].includes(auth))return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:true,after_credit:false,copies:1,order:'sale',max_discount:10,pay_methods:[],coupons:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=item(String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    // «اعدادات فلاى»: «كاشير منفصل» بيتحفظ على الجهاز، مش في الدفتر
    if(p==='/rpc/settings_get')return json(200,{pharmacy_name:'صيدلية تجربة',can_edit:true,day_starts_at:6,backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,
      backup_idle_minutes:0,receipt_after_cash:true,receipt_after_credit:false,receipt_copies:1,receipt_lines:['','','','',''],drawer_keep:0});
    if(p==='/rpc/save_settings'){db.settings=body.p;return json(200,{pharmacy_name:body.p.pharmacy_name})}
    // الحفظ بقواعد الدفتر (ph.post_sale): «جزء من الثمن» محتاج اسم، والباقي بيتسجل على العملية مش آجل
    if(p==='/rpc/post_sale'){const s=body.p;
      const sub=s.lines.reduce((a,l)=>a+(l.packs||0)*Math.round(item(l.item_id).price*100),0),total=sub-Math.round((s.discount||0)*100);
      const paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      if(paid>total)return json(400,{message:'المدفوع أكتر من الإجمالي'});
      if(s.open_kind==='partial'&&!String(s.open_name||'').trim())return json(400,{message:'اكتب اسم العملية'});
      if(total>paid&&!s.open_kind&&!s.customer_id)return json(400,{message:`فاضل ${(total-paid)/100} ومفيش عميل`});
      db.posted.push(s);
      const id=db.sales.length+1,no='S-2031-'+String(id).padStart(6,'0'),unpaid=s.open_kind?(total-paid)/100:0;
      if(s.open_kind)db.sales.push({id,no,open_kind:s.open_kind,open_name:s.open_name||null,at:'2031-01-15T11:05:00+02:00',subtotal:sub/100,discount:s.discount||0,total:total/100,
        paid:paid/100,unpaid,by:'م. طاهر',lines:s.lines.map(l=>({item_id:l.item_id,name:item(l.item_id).name_en,parts:1,unit:'علبة',qty:l.packs,total:l.packs*item(l.item_id).price,expiry:'2028-04-30'})),cols:[]});
      return json(200,{sale_id:id,no,total:total/100,paid:paid/100,on_credit:0,unpaid,repeat:false})}
    if(db.slow&&/open_sale(s_list|_detail)$/.test(p))await new Promise(r=>setTimeout(r,db.slow));
    if(p==='/rpc/open_sales_list'){const f=body.p||{},q=String(f.q||'').toLowerCase();
      return json(200,db.sales.filter(s=>(!f.kind||s.open_kind===f.kind)&&(f.all||s.unpaid-got(s)>0)&&(!q||String(s.open_name||'').toLowerCase().includes(q)||s.no.toLowerCase().includes(q)))
        .sort((a,b)=>b.id-a.id).map(row))}
    if(p==='/rpc/open_sale_detail'){const s=db.sales.find(x=>x.id===body.p_id);if(!s)return json(400,{message:'البيعة دي مش من المبيعات الغير مسددة'});
      let left=s.unpaid;
      return json(200,Object.assign(row(s),{subtotal:s.subtotal,discount:s.discount,lines:s.lines,
        moves:[{at:s.at,what:'وقت البيع',amount:s.paid,left:s.unpaid,by:s.by}].concat(s.cols.map(x=>({at:x.at,what:'استلام نقدية',amount:x.amount,left:(left=c2(left-x.amount)),by:x.by})))}))}
    if(p==='/rpc/open_sale_collect'){const f=body.p,s=db.sales.find(x=>x.id===f.sale_id);db.collects.push(f);
      const old=db.sales.flatMap(x=>x.cols).find(x=>x.uuid===f.client_uuid);
      if(old)return json(200,{id:old.id,sale_id:s.id,no:s.no,name:s.open_name,total:s.total,amount:old.amount,before:0,left:c2(s.unpaid-got(s)),repeat:true});
      if(!/^[0-9]+(\.[0-9]{1,2})?$/.test(String(f.amount)))return json(400,{message:'اكتب المبلغ أرقام بس'});
      const a=Number(f.amount),left=c2(s.unpaid-got(s));
      if(left<=0)return json(400,{message:'تم التحصيل لهذا البون من قبل'});
      if(a>left)return json(400,{message:`المبلغ (${a}) أكتر من الباقي على العملية (${left})`});
      if(s.open_kind==='cashier'&&a!==left)return json(400,{message:`البيعة دي بتتقفل مرة واحدة: المبلغ ${left}`});
      const before=c2(s.paid+got(s));
      s.cols.push({id:db.collects.length,uuid:f.client_uuid,at:'2031-01-15T12:0'+s.cols.length+':00+02:00',amount:a,by:auth==='Bearer tok-2'?'بياع تجربة':'م. طاهر'});
      return json(200,{id:db.collects.length,sale_id:s.id,no:s.no,name:s.open_name,total:s.total,amount:a,before,left:c2(left-a),repeat:false})}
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
    const menu=(page,text,m=2)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const rows=page=>page.$$eval('.up-list tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const nRows=(page,n)=>page.waitForFunction(n=>document.querySelectorAll('.up-list tbody tr[data-k]').length===n,n);
    const upMsg=(page,re)=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#upMsg').textContent),re.source);
    const rcText=page=>page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.textContent.replace(/\s+/g,''):''});

    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const saMsg=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);

    // 1) شباك «مبيعات نقدية»: المدفوع أقل من الإجمالي ← الرسالة بتقول F4، وF4 ياخد المدفوع لشباك «حفظ عملية البيع مع استلام جزء من الثمن»
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.keyboard.type('301');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='100.00');
    await page.keyboard.press('KeyC');await pop('cash');
    assert.ok(await page.$('.sa-pop[data-name="cash"] [data-part]'),'زرار «جزء من الثمن» في شباك النقدية');
    await page.fill('.sa-pop[data-name="cash"] [data-paid]','30');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/احفظها باسم مع استلام جزء من الثمن \(F4\)/.test(document.querySelector('.sa-pop[data-name="cash"] .sa-err').textContent));
    await page.keyboard.press('F4');await pop('partial');
    assert.equal(await page.textContent('.sa-pop[data-name="partial"] .sa-popbar b'),'حفظ عملية البيع مع استلام جزء من الثمن');
    assert.equal(await page.textContent('.sa-pop[data-name="partial"] [data-v]'),'100.00');
    assert.equal(await page.inputValue('.sa-pop[data-name="partial"] [data-paid]'),'30.00','المدفوع اللي اتكتب في شباك النقدية');
    assert.equal(await page.textContent('.sa-pop[data-name="partial"] [data-rest]'),'70.00');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-n')),true,'المؤشر في اسم العملية');
    assert.ok(await page.$('.sa-pop[data-name="partial"] .mic-row'),'🎤 لاسم العملية');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-paid')===false&&/اكتب اسم العملية/.test(document.querySelector('.sa-pop[data-name="partial"] .sa-err').textContent));
    await page.fill('.sa-pop[data-name="partial"] [data-paid]','100');await page.fill('.sa-pop[data-name="partial"] [data-n]','أم أحمد');await page.click('.sa-pop[data-name="partial"] [data-ok]');
    await page.waitForFunction(()=>/احفظها مبيعات نقدية/.test(document.querySelector('.sa-pop[data-name="partial"] .sa-err').textContent));
    await page.fill('.sa-pop[data-name="partial"] [data-paid]','30');
    assert.equal(await page.textContent('.sa-pop[data-name="partial"] [data-rest]'),'70.00');
    if(shots){await page.screenshot({path:path.join(shots,'agza-unpaid-partial-1366.png')});}
    await page.keyboard.press('Enter');await noPop();
    await saMsg(/اتحفظت: فاتورة رقم S-2031-000002 · الإجمالي 100\.00 · اتدفع 30\.00 · الباقي 70\.00 على «أم أحمد»/);
    const sent=db.posted.at(-1);
    assert.equal(sent.open_kind,'partial');assert.equal(sent.open_name,'أم أحمد');assert.deepEqual(sent.payments,[{method:'cash',amount:30}]);assert.equal(sent.customer_id,undefined);
    // الإيصال: «مبيعات نقدية - جزء من الثمن» واسم العملية والمدفوع والباقى
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/جزءمنالثمن/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});
    const rc1=await rcText(page);
    assert.match(rc1,/أمأحمد/);assert.match(rc1,/30\.00المدفوع/);assert.match(rc1,/70\.00الباقى/);

    // 2) «انهاء» فيه «حفظ مع استلام جزء من الثمن» (P)، والشباك من غير مدفوع = الباقى الإجمالي كله
    await page.keyboard.type('302');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.click('[data-end]');await pop('end');
    assert.ok((await page.textContent('.sa-pop[data-name="end"]')).includes('حفظ مع استلام جزء من الثمن'));
    await page.keyboard.press('KeyP');await pop('partial');
    assert.equal(await page.inputValue('.sa-pop[data-name="partial"] [data-paid]'),'');assert.equal(await page.textContent('.sa-pop[data-name="partial"] [data-rest]'),'50.00');
    await page.keyboard.type('عم سيد');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-paid')),true,'Enter من الاسم والمدفوع فاضي ← المدفوع');
    await page.keyboard.type('10');await page.keyboard.press('Enter');await noPop();
    await saMsg(/الباقي 40\.00 على «عم سيد»/);

    // 3) «خيارات ← المبيعات المحفوظة» (7): الشاشة على «جزء من الثمن» بس، الأحدث فوق، واجمالى الباقى
    await page.click('[data-opts]');await pop('opts');
    assert.ok((await page.textContent('.sa-pop[data-name="opts"]')).includes('المبيعات المحفوظة'));
    await page.keyboard.press('Digit7');
    await page.waitForSelector('.ag-win[data-kind="unpaid"] .up');
    assert.equal(await page.textContent('.ag-win-bar b'),'المبيعات المحفوظة');
    await nRows(page,2);
    assert.deepEqual(await page.$$eval('.up-list thead th',h=>h.map(x=>x.textContent)),['اسم العملية','رقم الفاتورة','التاريخ','الاجمالى','المدفوع','الباقى','البياع']);
    assert.deepEqual(await rows(page),['عم سيد | S-2031-000003 | 2031-01-15 11:05 | 50.00 | 10.00 | 40.00 | م. طاهر','أم أحمد | S-2031-000002 | 2031-01-15 11:05 | 100.00 | 30.00 | 70.00 | م. طاهر']);
    assert.match(await page.textContent('.up-list tfoot'),/اجمالى الباقى \(2 عملية\): 110\.00/);
    assert.equal(await page.inputValue('#upKind'),'partial');
    // البحث بجزء من الاسم
    await page.fill('#upFind','أحمد');await nRows(page,1);await page.fill('#upFind','');await nRows(page,2);
    await page.keyboard.press('ArrowDown');
    // «استلام نقدية»: المبلغ = الباقي، وأكتر منه مرفوض
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[aria-label="استلام نقدية"]');
    const cp='.sa-pop[aria-label="استلام نقدية"]';
    assert.match(await page.textContent(cp),/ادخل المبلغ المراد دفعه من تحت حساب العملية المحفوظة/);
    assert.equal(await page.inputValue(cp+' [data-amt]'),'70.00');assert.equal(await page.textContent(cp+' [data-rest]'),'0.00');
    await page.fill(cp+' [data-amt]','80');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>/المبلغ أكتر من الباقي على العملية \(70\.00\)/.test(document.querySelector(s+' .sa-err').textContent),cp);
    assert.equal(db.collects.length,0,'ماتبعتش');
    await page.fill(cp+' [data-amt]','50');assert.equal(await page.textContent(cp+' [data-rest]'),'20.00');
    if(shots){await page.screenshot({path:path.join(shots,'agza-unpaid-collect-1366.png')});}
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[aria-label="تأكيد"]');
    assert.deepEqual(db.collects.at(-1).amount,'50.00');assert.equal(db.collects.at(-1).sale_id,2);
    await upMsg(page,/اتسجل: استلام 50\.00 · فاتورة S-2031-000002 · الباقى 20\.00/);
    // إيصال الاستلام (نعم)
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/استلامنقدية-مبيعاتمحفوظة/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});
    const rc2=await rcText(page);
    assert.match(rc2,/100\.00اجمالىالفاتورة/);assert.match(rc2,/30\.00اتدفعقبلكده/);assert.match(rc2,/50\.00المدفوع/);assert.match(rc2,/20\.00الباقى/);assert.match(rc2,/أمأحمد/);
    await page.waitForFunction(()=>/أم أحمد \| S-2031-000002 \| [^|]+\| 100\.00 \| 80\.00 \| 20\.00/.test([...document.querySelectorAll('.up-list tbody tr')].map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | ')).join('\n')));
    // «الحركة» (F4): وقت البيع وكل استلام والباقى بعده
    await page.keyboard.press('F4');await page.waitForSelector('.gc-moves tbody tr td:nth-child(2)');
    await page.waitForFunction(()=>document.querySelectorAll('.gc-moves tbody tr').length===2);
    assert.deepEqual(await page.$$eval('.gc-moves tbody tr',r=>r.map(x=>[...x.cells].slice(1,4).map(c=>c.textContent.trim()).join(' '))),['وقت البيع 30.00 70.00','استلام نقدية 50.00 20.00']);
    await page.keyboard.press('Escape');
    // الباقي كله ← العملية بتطلع من القايمة، و«كل العمليات» بيرجّعها «اتسددت»
    await page.keyboard.press('Enter');await page.waitForSelector(cp);assert.equal(await page.inputValue(cp+' [data-amt]'),'20.00');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[aria-label="تأكيد"]');await page.keyboard.press('KeyN');
    await nRows(page,1);await upMsg(page,/اتسددت/);
    await page.check('#upAll');await nRows(page,2);
    assert.match((await rows(page))[1],/أم أحمد اتسددت \| S-2031-000002 .*\| 100\.00 \| 100\.00 \| 0\.00/);
    assert.equal(await page.$eval('[data-act="collect"]',b=>{return b.disabled}),false);
    await page.keyboard.press('ArrowDown');assert.equal(await page.$eval('[data-act="collect"]',b=>b.disabled),true,'اتسددت: مفيش استلام');
    await page.uncheck('#upAll');await nRows(page,1);
    if(shots){await page.setViewportSize({width:412,height:900});await page.screenshot({path:path.join(shots,'agza-unpaid-saved-412.png')});await page.setViewportSize({width:1366,height:768});}

    // 4) «مبيعات نقدية لم تسدد» من القايمة: النوعين، والاسكانر برقم بون الكاشير بيفتح «استلام نقدية مبيعات نقدية» والمدفوع بيطلّع الباقى للعميل
    await menu(page,'مبيعات نقدية لم تسدد');
    await page.waitForFunction(()=>document.querySelector('.ag-win-bar b').textContent==='مبيعات نقدية لم تسدد');
    await nRows(page,2);
    assert.equal(await page.inputValue('#upKind'),'');
    assert.match((await rows(page))[1],/^الكاشير \| S-2031-000001 \| 2031-01-15 09:30 \| 24\.00 \| 0\.00 \| 24\.00 \| بياع تجربة$/);
    if(shots){await page.screenshot({path:path.join(shots,'agza-unpaid-list-1366.png')});}
    await page.fill('#upFind','S-2031-000001');await page.press('#upFind','Enter');
    const cc='.sa-pop[aria-label="استلام نقدية مبيعات نقدية"]';await page.waitForSelector(cc);
    assert.equal(await page.textContent(cc+' [data-left]'),'24.00');
    await page.fill(cc+' [data-amt]','20');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>/المدفوع أقل من قيمة المبيعات/.test(document.querySelector(s+' .sa-err').textContent),cc);
    await page.fill(cc+' [data-amt]','50');assert.equal(await page.textContent(cc+' [data-rest]'),'26.00','الباقى للعميل');
    if(shots){await page.setViewportSize({width:412,height:900});await page.screenshot({path:path.join(shots,'agza-unpaid-cashier-412.png')});await page.setViewportSize({width:1366,height:768});}
    // «فتح درج النقدية» (اعدادات فلاى، للجهاز ده): الكاشير بيستلم = الدرج بيتفتح
    const drawerOpens=[];
    await page.route('http://127.0.0.1:8092/drawer/**',r=>{drawerOpens.push(JSON.parse(r.request().postData()||'null'));
      r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"ok":true}'});});
    await page.evaluate(()=>localStorage.setItem('agza.device.drawer',JSON.stringify({on:true,port:'lpt1',printer:''})));
    db.slow=300;await page.keyboard.press('Enter');
    await upMsg(page,/اتسجل: استلام 24\.00 · فاتورة S-2031-000001 · اتسددت · الباقى للعميل 26\.00/);
    // البون اللي بعده اتمسح والقايمة والإيصال لسه جايين: اللي اتكتب مابيتمسحش، والمؤشر مابيتسحبش بعد الطباعة (وقع في فحص GitHub 2026-12-25)
    await page.click('#upFind');await page.keyboard.type('S-2031-000001');
    assert.equal(db.collects.at(-1).amount,'24.00','الكاشير بيستلم قيمة البيعة بس');
    for(let i=0;i<50&&!drawerOpens.length;i++)await page.waitForTimeout(100);
    assert.deepEqual(drawerOpens,[{port:'lpt1',printer:''}],'الدرج اتفتح مع استلام الكاشير');
    // البون اتقفل: إيصال البيعة بأصنافها اتطبع عند الكاشير
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/DEMOTAB10/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))&&/S-2031-000001/.test(f.contentDocument.body.textContent)});
    // نفس البون تاني: «تم التحصيل لهذا البون من قبل»
    await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(()=>[document.activeElement.id,document.querySelector('#upFind').value]),['upFind','S-2031-000001']);db.slow=0;
    await page.keyboard.press('Enter');
    await upMsg(page,/تم التحصيل لهذا البون من قبل/);
    await ctx.close();

    // 5) بياع بقايمة المبيعات بس: «المبيعات المحفوظة» من شاشة البيع بتفتح، والاستلام باسمه
    const ctx2=await newCtx(),pg2=front(await ctx2.newPage());pg2.on('pageerror',e=>errs.push(e.message));
    await login(pg2,'bayaa','test-pass-2');
    await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    await pg2.click('[data-opts]');await pg2.waitForSelector('.sa-pop[data-name="opts"]');await pg2.keyboard.press('Digit7');
    await pg2.waitForSelector('.ag-win[data-kind="unpaid"] .up');await nRows(pg2,1);
    assert.match((await rows(pg2))[0],/^عم سيد/);
    await ctx2.close();

    // 6) «كاشير منفصل» للجهاز ده (اعدادات فلاى ← خيارات التشغيل): «نقدية» بتتحفظ من غير فلوس وبيتطبع بون برقم الفاتورة باركود، وبتظهر عند الكاشير
    const ctx3=await newCtx(),pg3=front(await ctx3.newPage());pg3.on('pageerror',e=>errs.push(e.message));
    await login(pg3,'taher','test-pass-1');
    await menu(pg3,'اعدادات فلاى',0);await pg3.waitForSelector('[data-st="run"]');await pg3.click('[data-st="run"]');
    await pg3.waitForSelector('[data-dev="cashier"]');assert.equal(await pg3.isChecked('[data-dev="cashier"]'),false);
    await pg3.check('[data-dev="cashier"]');await pg3.click('[data-act="save"]');
    await pg3.waitForFunction(()=>localStorage.getItem('agza.device.cashier')==='1',null,{timeout:5000}).catch(async e=>{console.error('MSG:',await pg3.evaluate(()=>[...document.querySelectorAll('.ag-win .sa-msg, .ag-win [role=status], .ag-win .ag-err')].map(x=>x.textContent).join(' | ')), db.calls.slice(-5));throw e});
    assert.equal(db.settings.cashier,undefined,'إعداد الجهاز مش في الدفتر');
    await pg3.keyboard.press('Control+KeyS');await pg3.waitForSelector('#saCode');
    await pg3.waitForFunction(()=>/كاشير منفصل/.test(document.querySelector('.sa-bill').textContent));
    await pg3.keyboard.type('302');await pg3.keyboard.press('Enter');await pg3.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await pg3.click('[data-end]');await pg3.waitForSelector('.sa-pop[data-name="end"]');
    assert.ok((await pg3.textContent('.sa-pop[data-name="end"]')).includes('نقــدية (للكاشير)'));
    await pg3.keyboard.press('KeyC');
    await pg3.waitForFunction(()=>/مستنية الكاشير: البون اتطبع/.test(document.querySelector('.sa-msg').textContent));
    const bon=db.posted.at(-1);assert.equal(bon.open_kind,'cashier');assert.deepEqual(bon.payments,[]);
    const bonNo=db.sales.at(-1).no;
    await pg3.waitForFunction(n=>{const f=document.querySelector('iframe.ag-receipt');return f&&/بونالكاشير/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))&&f.contentDocument.body.textContent.includes(n)},bonNo);
    assert.ok(await pg3.evaluate(()=>!!document.querySelector('iframe.ag-receipt').contentDocument.querySelector('svg path')),'باركود رقم الفاتورة');
    assert.match(await pg3.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.body.textContent.replace(/\s+/g,'')),/50\.00المطلوب/);
    if(shots){const h=await pg3.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.documentElement.outerHTML);
      const pv=front(await ctx3.newPage());await pv.setViewportSize({width:420,height:520});await pv.setContent(h);await pv.screenshot({path:path.join(shots,'agza-unpaid-bon.png')});await pv.close();}
    await menu(pg3,'مبيعات نقدية لم تسدد');await pg3.waitForSelector('.ag-win[data-kind="unpaid"] .up');
    await pg3.waitForFunction(n=>[...document.querySelectorAll('.up-list tbody tr')].some(r=>r.textContent.includes(n)&&/الكاشير/.test(r.textContent)),bonNo);
    // 7) الباركود من شاشة البيع نفسها: وفيه فاتورة = «يجب انهاء عملية البيع»؛ والشاشة فاضية = «الآن ادخل مبلغ» وEnter يحصّل
    await pg3.keyboard.press('Control+KeyS');await pg3.waitForSelector('#saCode');
    const scan=async(n)=>{await pg3.fill('#saCode',n);await pg3.press('#saCode','Enter');};
    await pg3.fill('#saCode','302');await pg3.press('#saCode','Enter');await pg3.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await scan(bonNo);await pg3.waitForFunction(()=>/يجب انهاء عملية البيع اولا/.test(document.querySelector('.sa-msg').textContent));
    await pg3.keyboard.press('Shift+KeyX');
    await pg3.waitForSelector('.sa-pop[data-name="ask"]');await pg3.click('.sa-pop[data-name="ask"] [data-yes]');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-rows tr[data-i]')&&!document.querySelector('.sa-pop'));
    const before=db.collects.length;
    await scan(bonNo);await pg3.waitForSelector('.sa-pop[data-name="bon"]');
    if(shots){const v=pg3.viewportSize();await pg3.screenshot({path:path.join(shots,'agza-bon-1366.png')});await pg3.setViewportSize({width:412,height:860});await pg3.screenshot({path:path.join(shots,'agza-bon-412.png')});await pg3.setViewportSize(v);}
    assert.match(await pg3.textContent('.sa-pop[data-name="bon"]'),/الآن ادخل مبلغ 50\.00 الى الخزينة/);
    await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>/اتسجل: استلام 50\.00/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(db.collects.length,before+1);assert.equal(db.collects.at(-1).amount,'50.00');
    await scan(bonNo);await pg3.waitForFunction(()=>/تم ادخال هذا الإيصال من قبل/.test(document.querySelector('.sa-msg').textContent));
    await scan('S-2031-000999');await pg3.waitForFunction(()=>/مفيش بيعة غير مسددة بالرقم/.test(document.querySelector('.sa-msg').textContent));
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html partial-payment sales (انهاء / F4), «المبيعات المحفوظة» and «مبيعات نقدية لم تسدد»: collect, cashier bon scan, moves, receipts, separate cashier device + bon');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
