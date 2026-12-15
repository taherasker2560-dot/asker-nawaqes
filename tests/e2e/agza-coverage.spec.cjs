// «أجزا» (2026-12-11): «نسبة التحمل» و«القيمة الثابتة لكل مبيعة» (الدمغة) زي فارما فلاي: الخانات الأربعة في كارت العميل الآجل (للمالك والمدير)،
// وفي شباك «مبيعات آجلة»: التحمل قبل وبعد الخصم، «قيمة ثابتة مضافة (دمغة) بالجنيه»، «أقل مبلغ واجب دفعه» (المدفوع بيتكتب بيه لوحده)،
// «نسبة التحمل متغيرة» (البياع بيكتبها)، و«القيمة المدفوعة اقل من القيمة التى يجب دفعها / هل تريد الاستمرار»، والدمغة على الإيصال.
// الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',price:100,onhand:20,batches:[{batch_id:71,expiry:'2028-04-30',qty:20}]}],
    customers:[{id:9001,legacy_id:'91',name:'شركة تحمل تجربة',phone:'201001112223',balance:50,pay_before:10,pay_after:20,pay_variable:false,fixed_fee:1.5,discount_pct:10},
      {id:9002,legacy_id:'92',name:'شركة نسبة متغيرة',phone:'201005556667',balance:0,pay_before:0,pay_after:30,pay_variable:true,fixed_fee:0,discount_pct:0},
      {id:9003,legacy_id:'93',name:'عميل آجل عادي',phone:'201007778889',balance:0,pay_before:0,pay_after:0,pay_variable:false,fixed_fee:0,discount_pct:0}],
    posted:[],saved:[],calls:[],miss:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),m=req.method(),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push({m,p,body});
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='saydaly'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'صيدلي تجربة',role:'pharmacist',menus:['sales','creditcards'],perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    const role=auth==='Bearer tok-1'?'owner':auth==='Bearer tok-2'?'pharmacist':null;
    if(!role)return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:false,after_credit:true,copies:1,order:'sale',max_discount:3,pay_methods:[],coupons:false,cash_customers:false,cash_customer_must:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(['/rpc/my_access','/rpc/gap_alert','/rpc/cheques_due','/rpc/backup_state'].includes(p))return json(200,null);
    if(p==='/rpc/pos_item'){const it=item(String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/customer_subs_list')return json(200,{has_subs:false,rows:[]});
    if(p==='/v_customer_pick'){let r=db.customers.slice();
      assert.match(sp.get('select'),/pay_before,pay_after,pay_variable,fixed_fee/,'الاختيار بيجيب نسبة التحمل والدمغة');
      const or=sp.get('or');if(or){const x=/legacy_id\.eq\.(\d+),id\.eq\.(\d+)/.exec(or);r=r.filter(c=>c.legacy_id===x[1]||String(c.id)===x[2])}
      return json(200,r.map(c=>({id:c.id,name:c.name,phone:c.phone,credit_limit:0,balance:c.balance,active:true,legacy_id:c.legacy_id,max_ticket:0,discount_pct:c.discount_pct,
        has_subs:false,inst_late:0,inst_late_amount:null,inst_first_due:null,pay_before:c.pay_before,pay_after:c.pay_after,pay_variable:c.pay_variable,fixed_fee:c.fixed_fee})))}
    if(p==='/customers'){assert.equal(sp.get('is_credit'),'eq.true');return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:[],active:true})))}
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,{id:c.id,code:c.legacy_id,name:c.name,phones:['0'+c.phone.slice(2)],area:null,address:null,terms:null,
      credit_limit:0,max_ticket:0,discount_pct:c.discount_pct,is_credit:true,is_delivery:false,is_cash:false,active:true,balance:c.balance,has_subs:false,subs_n:0,
      pay_before:c.pay_before,pay_after:c.pay_after,pay_variable:c.pay_variable,fixed_fee:c.fixed_fee})}
    if(p==='/rpc/customer_money')return json(200,role==='owner'?{unsettled:0,account:0,balance:0}:null);
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);const c=cust(x.id);c.name=x.name;
      for(const k of ['pay_before','pay_after','fixed_fee','pay_variable','discount_pct'])if(x[k]!==undefined)c[k]=x[k];
      return json(200,{id:c.id,name:x.name,warn:null})}
    if(p==='/rpc/post_sale'){const s=body.p,c=s.customer_id?cust(s.customer_id):null;
      if(s.fee!==undefined&&Math.round(s.fee*100)!==Math.round(((c&&c.fixed_fee)||0)*100))return json(400,{message:'الدمغة على العميل اتغيّرت'});
      const fee=s.fee!==undefined?Math.round(((c&&c.fixed_fee)||0)*100):0;
      const total=s.lines.reduce((a,l)=>a+(l.packs||0)*Math.round(item(l.item_id).price*100),0)-Math.round((s.discount||0)*100)+fee;
      const paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      db.posted.push(s);const id=db.posted.length;
      return json(200,{sale_id:id,no:'S-2031-'+String(id).padStart(6,'0'),total:total/100,paid:paid/100,on_credit:(total-paid)/100,unpaid:0,fee:fee/100,repeat:false})}
    db.miss.push(m+' '+p);
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  let books;
  try{
    books=fakeBooks();const db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,pw)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',pw);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.trim()===t||b.querySelector('span')&&b.querySelector('span').textContent.trim()===t).click()},[text,m]);
    const CP='.sa-pop[data-name="credit"]',CL='.cd-layer[data-layer="card"]';
    const cell=(page,k)=>page.textContent(CP+` [data-${k}]`);
    const covers=page=>page.$$eval(CP+' .pay-row.sa-cv',t=>t.filter(r=>!r.classList.contains('hidden')).length);
    const rcText=page=>page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.textContent.replace(/\s+/g,''):''});
    const addLine=async(page,code)=>{const n=await page.$$eval('.sa-rows tr',r=>r.length);await page.focus('#saCode');await page.keyboard.type(code);await page.keyboard.press('Enter');
      await page.waitForFunction(k=>document.querySelectorAll('.sa-rows tr').length>k,n)};
    const saved=async(pg,n)=>{for(let i=0;i<400&&db.posted.length<n;i++)await pg.waitForTimeout(25);assert.equal(db.posted.length,n,'اتحفظت');
      await pg.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0)};
    const pickCust=async(page,code,name)=>{await page.focus(CP+' [data-code]');await page.fill(CP+' [data-code]','');await page.keyboard.type(code);await page.keyboard.press('Enter');
      await page.waitForFunction(n=>document.querySelector('.sa-pop[data-name="credit"] input[data-name]').value===n,name)};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) كارت العميل الآجل: الخانات الأربعة شغالة (مبقتش «لسه») وبتتحفظ
    await menu(page,'آجلون',2);await page.waitForSelector('.ag-win[data-kind="creditcards"] #cdRows tr');
    await page.click('#cdRows tr:has-text("عميل آجل عادي")');await page.click('[data-act="edit"]');await page.waitForSelector(CL);
    assert.doesNotMatch(await page.textContent(CL),/لسه/,'مفيش «لسه» في الكارت');
    for(const k of ['fixed_fee','pay_before','pay_after'])assert.equal(await page.isDisabled(CL+` [data-f="${k}"]`),false,'المالك بيكتب '+k);
    assert.equal(await page.inputValue(CL+' [data-f="fixed_fee"]'),'0.00');
    await page.fill(CL+' [data-f="pay_after"]','120');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/نسبة التحمل من 0 لـ 100/.test(document.querySelector('.cd-layer[data-layer="card"] .cd-cardmsg').textContent));
    assert.equal(db.saved.length,0);
    await page.fill(CL+' [data-f="pay_after"]','25');await page.fill(CL+' [data-f="pay_before"]','5');await page.fill(CL+' [data-f="fixed_fee"]','2');
    await page.check(CL+' [data-pvar]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cover-card-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    const sv=db.saved.at(-1);
    assert.deepEqual([sv.pay_before,sv.pay_after,sv.fixed_fee,sv.pay_variable],[5,25,2,true]);
    // ونرجّعه زي ما كان عشان البيع تحت
    await page.click('#cdRows tr:has-text("عميل آجل عادي")');await page.click('[data-act="edit"]');await page.waitForSelector(CL);
    assert.equal(await page.isChecked(CL+' [data-pvar]'),true);assert.equal(await page.inputValue(CL+' [data-f="fixed_fee"]'),'2.00');
    for(const k of ['pay_before','pay_after','fixed_fee'])await page.fill(CL+` [data-f="${k}"]`,'0');
    await page.uncheck(CL+' [data-pvar]');await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    assert.deepEqual([db.saved.at(-1).pay_variable,db.saved.at(-1).fixed_fee],[false,0]);
    await page.keyboard.press('Escape');

    // 2) «مبيعات آجلة» لشركة عليها تحمل 10% قبل الخصم و20% بعده ودمغة 1.50 وخصم 10%: 100 → 90 بعد الخصم
    //    أقل مبلغ = 10 + 18 + 1.50 = 29.50، والمدفوع بيتكتب بيه لوحده
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await addLine(page,'301');
    await page.keyboard.press('KeyR');await page.waitForSelector(CP+' [data-code]');
    assert.equal(await covers(page),0,'من غير عميل: مفيش سطور تحمل');
    await pickCust(page,'91','شركة تحمل تجربة');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-must]').textContent==='29.50');
    assert.equal(await covers(page),4);
    assert.equal(await cell(page,'pbv'),'10% = 10.00');
    assert.equal(await cell(page,'pav'),'20% = 18.00');
    assert.equal(await cell(page,'fee'),'1.50');
    assert.equal(await cell(page,'v'),'90.00','القيمة بعد الخصم (من غير الدمغة)');
    assert.equal(await page.inputValue(CP+' [data-paid]'),'29.50','المدفوع = أقل مبلغ');
    assert.equal(await cell(page,'rest'),'62.00','المتبقى = 90 + 1.50 − 29.50');
    assert.equal(await cell(page,'after'),'112.00','المديونية الجديدة = 50 + 62');
    assert.equal(await page.isHidden(CP+' [data-pct]'),true,'النسبة ثابتة: مفيش خانة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cover-credit-1366.png')});
    // دفع أقل: «القيمة المدفوعة اقل من القيمة التى يجب دفعها» و«لا» بيرجّع
    await page.fill(CP+' [data-paid]','20');
    await page.click(CP+' [data-ok]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/القيمة المدفوعة اقل من القيمة التى يجب دفعها \(29\.50\)\. هل تريد الاستمرار؟/);
    await page.click('.sa-pop[data-name="ask"] [data-no]');assert.equal(db.posted.length,0);
    await page.click(CP+' [data-ok]');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));await saved(page,1);
    let sent=db.posted.at(-1);
    assert.deepEqual([sent.customer_id,sent.fee,sent.discount,sent.payments],[9001,1.5,10,[{method:'cash',amount:20}]]);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/دمغة/.test(f.contentDocument.body.textContent)});
    assert.match(await rcText(page),/1\.50دمغة91\.50المجموع20\.00المدفوع71\.50الباقى/);assert.match(await rcText(page),/121\.50المديونيةالجديدة/);

    // 3) «نسبة التحمل متغيرة»: البياع بيكتب النسبة (المؤشر فيها)، والمدفوع بيتحسب تاني
    await addLine(page,'301');
    await page.keyboard.press('KeyR');await page.waitForSelector(CP+' [data-code]');
    await pickCust(page,'92','شركة نسبة متغيرة');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-pct'));
    assert.equal(await page.inputValue(CP+' [data-pct]'),'30');assert.equal(await page.inputValue(CP+' [data-paid]'),'30.00');
    await page.keyboard.type('15');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-must]').textContent==='15.00');
    assert.equal(await page.inputValue(CP+' [data-paid]'),'15.00');assert.equal(await cell(page,'pav'),'% = 15.00');
    await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-paid')),true,'Enter من النسبة للمدفوع');
    // البياع كتب مدفوع بإيده: النسبة مابتغيّرهوش
    await page.fill(CP+' [data-paid]','40');await page.fill(CP+' [data-pct]','50');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-must]').textContent==='50.00');
    assert.equal(await page.inputValue(CP+' [data-paid]'),'40');
    await page.fill(CP+' [data-pct]','150');await page.click(CP+' [data-ok]');
    await page.waitForFunction(()=>/نسبة التحمل من 0 لـ 100/.test(document.querySelector('.sa-pop[data-name="credit"] .sa-err').textContent));
    await page.fill(CP+' [data-pct]','30');await page.fill(CP+' [data-paid]','30');
    // عميل من غير تحمل: السطور بتستخبى والمدفوع اللي اتكتب لوحده بيفضى
    await pickCust(page,'93','عميل آجل عادي');
    assert.equal(await covers(page),0);
    await pickCust(page,'92','شركة نسبة متغيرة');
    await page.click(CP+' [data-ok]');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));await saved(page,2);
    sent=db.posted.at(-1);
    assert.deepEqual([sent.customer_id,sent.fee,sent.payments],[9002,0,[{method:'cash',amount:30}]]);
    await ctx.close();

    // 4) الصيدلي على الموبايل (412): الخانات مقفولة في الكارت، والشباك جوه الشاشة
    const ctx2=await newCtx(412,860),pg=await ctx2.newPage();pg.on('pageerror',e=>errs.push(e.message));
    await login(pg,'saydaly','test-pass-2');
    await menu(pg,'آجلون',2);await pg.waitForSelector('.ag-win[data-kind="creditcards"] #cdRows tr');
    await pg.click('#cdRows tr:has-text("شركة تحمل تجربة")');await pg.click('[data-act="edit"]');await pg.waitForSelector(CL);
    for(const k of ['fixed_fee','pay_before','pay_after'])assert.equal(await pg.isDisabled(CL+` [data-f="${k}"]`),true,'مقفول للصيدلي: '+k);
    assert.equal(await pg.isDisabled(CL+' [data-pvar]'),true);
    await pg.keyboard.press('F10');await pg.waitForSelector(CL,{state:'detached'});
    const ps=db.saved.at(-1);assert.equal(ps.pay_before,undefined,'الصيدلي مابيبعتش نسبة التحمل');assert.equal(ps.fixed_fee,undefined);
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Control+KeyS');await pg.waitForSelector('#saCode');
    await addLine(pg,'301');
    await pg.keyboard.press('KeyR');await pg.waitForSelector(CP+' [data-code]');
    await pickCust(pg,'91','شركة تحمل تجربة');
    await pg.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-must]').textContent==='29.50');
    const out=await pg.evaluate(()=>[...document.querySelectorAll('.sa-pop[data-name="credit"] .pay-sum .pay-row:not(.hidden)')].some(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.right>window.innerWidth+1}));
    assert.equal(out,false,'سطور التحمل جوه 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-cover-credit-412.png')});
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «نسبة التحمل» + الدمغة: card fields (owner edits, pharmacist locked), credit window rows, must-pay auto-filled, variable %, «القيمة المدفوعة اقل» ask, fee on the post and the receipt, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
