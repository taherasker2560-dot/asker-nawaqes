// «أجزا» المرحلة 4 (2026-12-08): قايمة «معاملات النقدية» و«حساب المكسب والخسارة». الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: التسليم (Ctrl+D) بعد الفئات و«*» والتأكيد، الكاشير مابيشوفش المتوقع، المتابعة (Ctrl+F) والتفاصيل وتعديل القيمة، المدفوعات والاستلام المتنوعة،
// تحصيل الآجل من الكاشير (بيدخل الدرج)، سداد مشتريات بالفواتير المختارة، البنود والحسابات والحركة، التحويل، الشيكات، المكسب والخسارة
// بالأساسين، والعرض على 412 من غير سحب بالعرض. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[]};
  const ACCOUNTS=[{id:7,name:'درج تجربة',tab:'cash',kind:'drawer',active:true,balance:300,n:10,code:'1',drawer:true,safe:false},
    {id:8,name:'خزنة تجربة',tab:'cash',kind:'safe',active:true,balance:5000,n:4,code:'2',drawer:false,safe:true},
    {id:9,name:'بنك تجربة',tab:'bank',kind:'bank',active:true,balance:10000,n:2,code:'3',drawer:false,safe:false}];
  const SHIFTS=[{id:42,no:42,open:true,start:'2031-01-15T06:00:00Z',end:null,expected:300,counted:null,left:null,diff:null,user:'مالك تجربة',machine:'أجزا',safe:null},
    {id:41,no:41,open:false,start:'2031-01-14T18:00:00Z',end:'2031-01-15T06:00:00Z',expected:1234.5,counted:1200,left:20,diff:-34.5,user:'كاشير تجربة',machine:'أجزا',safe:'خزنة تجربة'}];
  const PNL=b=>({from:b.from||'2031-01-01',to:b.to||'2031-01-15',from_time:'00:00',to_time:'23:59',basis:b.basis||'law',
    sales:{rows:[{type:'cash',label:'نقدية',value:10000,discount:100,net:9900,disc_pct:1,share:82.5},{type:'delivery',label:'توصيل طلبات',value:1500,discount:0,net:1500,disc_pct:0,share:12.5},
      {type:'credit',label:'أجلة',value:600,discount:0,net:600,disc_pct:0,share:5}],total:{value:12100,discount:100,net:12000,disc_pct:0.83,share:100}},
    purchases:{unpaid:7000,paid:2000,extra_discount:0,total:9000},stock:{begin:50000,end:b.basis==='batch'?50500:51000,diff:b.basis==='batch'?500:1000},
    expenses:{rows:[{name:'كهربا تجربة',total:400}],total:400},revenues:{rows:[{name:'إيراد تجربة',total:50}],total:50},
    income:12000-9000+(b.basis==='batch'?500:1000)-400+50,owner:{in:1000,out:300,rows:[{day:'2031-01-05',time:'10:00',kind:'سحب من صاحب المنشأة',amount:300,account:'خزنة تجربة',note:'سحب تجربة'}]}});
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير تجربة',role:'cashier'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    const owner=auth==='Bearer tok-owner';
    if(p.startsWith('/rpc/'))db.calls.push({fn:p.slice(5),body,who:auth.slice(11)});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/handover_info')return json(200,{drawer:'درج تجربة',drawer_id:7,safe:'خزنة تجربة',shift_no:42,since:'2031-01-15T06:00:00Z',sales:12,expected:owner?1234.5:null});
    if(p==='/rpc/cash_handover'){const c=body.p.counted,l=body.p.left;return json(200,{shift_no:42,repeat:false,counted:c,left:l,safe:'خزنة تجربة',expected:owner?1234.5:null,diff:owner?Math.round((c-1234.5)*100)/100:null})}
    if(p==='/rpc/shift_list'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{drawer:'درج تجربة',rows:body.p.before_id?[]:SHIFTS})}
    if(p==='/rpc/shift_detail')return json(200,{shift:{no:41,start:SHIFTS[1].start,end:SHIFTS[1].end,open:false,opening:0,expected:1234.5,counted:1200,diff:-34.5},
      heads:[{head:'مبيعات نقدية',n:3,total:1300},{head:'مصروف: كهربا تجربة',n:1,total:-65.5}],total:1234.5,n:4,
      rows:[{day:'2031-01-14',time:'20:00',head:'مبيعات نقدية',note:'',in:500,out:0,by:'كاشير تجربة'},{day:'2031-01-14',time:'21:00',head:'مصروف: كهربا تجربة',note:'فاتورة',in:0,out:65.5,by:'مالك تجربة'}]});
    if(p==='/rpc/fix_shift_count'){const c=body.p.counted;return json(200,{shift_no:41,counted:c,diff:Math.round((c-1234.5)*100)/100,delta:c-1200})}
    if(p==='/rpc/cash_accounts_list')return json(200,ACCOUNTS);
    if(p==='/rpc/cash_categories_list')return json(200,[{id:1,name:'كهربا تجربة',kind:'out',active:true},{id:2,name:'إيراد تجربة',kind:'in',active:true}]);
    if(p==='/rpc/save_misc_payment')return json(200,{no:'EX-2031-000001',repeat:false,balance:4934.5});
    if(p==='/rpc/save_misc_receipt')return json(200,{no:'MC-2031-000001',repeat:false,balance:6000});
    if(p==='/rpc/save_cash_category')return json(200,{id:3,name:body.p.name});
    if(p==='/rpc/save_cash_account')return json(200,{id:10,name:body.p.name});
    if(p==='/rpc/category_moves')return json(200,{from:body.p.from,to:body.p.to,total:400,n:1,rows:[{no:'EX-2031-000009',day:'2031-01-03',time:'11:00',amount:400,account:'خزنة تجربة',note:'',by:'مالك تجربة'}]});
    if(p==='/rpc/account_moves')return json(200,{from:body.p.from,to:body.p.to,opening:9000,closing:10000,n:2,in:1500,out:500,
      rows:[{day:'2031-01-02',time:'09:00',doc:'CT-2031-000003',note:'تحويل من خزنة تجربة',in:1500,out:0,balance:10500},{day:'2031-01-03',time:'09:30',doc:'PY-2031-000002',note:'سداد لـ مورد تجربة',in:0,out:500,balance:10000}]});
    if(p==='/rpc/post_cash_transfer')return json(200,'CT-2031-000001');
    if(p==='/v_customer_pick')return json(200,[{id:5,name:'عميل تجربة',phone:'01000000000',balance:250,legacy_id:'77',active:true}]);
    if(p==='/rpc/post_payment')return json(200,{payment_id:1,no:'RC-2031-000001',repeat:false});
    if(p==='/suppliers')return json(200,[{id:3,name:'مورد تجربة',legacy_id:'9',active:true}]);
    if(p==='/rpc/supplier_unsettled')return json(200,{balance:1500,rows:[{doc_type:'purchase',doc_id:11,no:'A-1',day:'2031-01-10',kind:'مشتريات',total:1000},
      {doc_type:'purchase_return',doc_id:4,no:'R-1',day:'2031-01-12',kind:'مرتجعات',total:-200}]});
    if(p==='/rpc/pay_supplier')return json(200,{payment_id:2,no:'PY-2031-000001',repeat:false,settled:body.p.settle.length,balance:700});
    if(p==='/rpc/report_pnl'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,PNL(body.p))}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const last=fn=>db.calls.filter(c=>c.fn===fn).at(-1);
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=async(page,pathStr,sub)=>{const m=pathStr.split('.')[0];await page.click(`.ag-menu[data-menu="${m}"] > .ag-menu-btn`);
      if(sub)await page.click(`.ag-menu.open .ag-has-sub:has-text("${sub}")`);await page.click(`[data-path="${pathStr}"]`)};
    const kind=page=>page.getAttribute('.ag-win','data-kind');
    const msg=(page,re)=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('#csMsg')||{}).textContent||''),re.source);
    const noSideScroll=async(page,what)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),what+': مفيش سحب بالعرض');

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // ---------------------------------------------------------------- «تسليم خزينة النقدية» (Ctrl+D)
    await page.keyboard.press('Control+KeyD');
    assert.match(await page.textContent('.ag-win-bar b'),/تسليم خزينة النقدية/);
    await page.waitForFunction(()=>document.querySelector('#chExpected').textContent==='1,234.50');
    assert.equal(await page.textContent('#chDrawer'),'درج تجربة');assert.equal(await page.textContent('#chSafe'),'خزنة تجربة');
    assert.equal(await page.textContent('#chShift'),'42');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'chCounted','المؤشر في خانة العد');
    await page.keyboard.press('NumpadMultiply');
    await page.waitForSelector('.sa-pop[data-name="denoms"]');
    assert.equal(await page.inputValue('#chCounted'),'','«*» مابيتكتبش في الخانة');
    await page.keyboard.type('6');await page.keyboard.press('Enter');await page.keyboard.type('');await page.keyboard.press('Enter');
    await page.keyboard.type('1');   // 6×200 + 0×100 + 1×50
    assert.equal(await page.textContent('.sa-pop [data-total]'),'1,250.00');
    await page.click('.sa-pop [data-take]');
    assert.equal(await page.inputValue('#chCounted'),'1250');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'chLeft','بعد الفئات: خانة الفكّة');
    assert.equal(await page.textContent('#chDiff'),'زيادة 15.50');
    await page.keyboard.type('50');
    assert.equal(await page.textContent('#chGive'),'1,200.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-handover-1366.png')});
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/اتعد 1,250\.00، ويفضل 50\.00 فكّة، والخزنة «خزنة تجربة» تستلم 1,200\.00/);
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-no')),true,'«لا» عليها المؤشر');
    await page.keyboard.press('KeyY');
    await msg(page,/اتسلمت الوردية 42/);
    const h=last('cash_handover').body.p;
    assert.equal(h.counted,1250);assert.equal(h.left,50);assert.match(h.client_uuid,/^[0-9a-f-]{36}$/);
    assert.match(await page.textContent('#csMsg'),/استلمت 1,200\.00، وفضل في الدرج 50\.00 · المتوقع 1,234\.50 · زيادة 15\.50/);
    assert.equal(await page.inputValue('#chCounted'),'','الخانة فضيت للوردية الجاية');
    // Escape بيقفل الشباك الصغير بس
    await page.keyboard.press('NumpadMultiply');await page.waitForSelector('.sa-pop[data-name="denoms"]');
    await page.keyboard.press('Escape');
    assert.equal(await page.$('.sa-pop'),null);assert.equal(await kind(page),'cash-handover');

    // ---------------------------------------------------------------- «متابعة خزينة النقدية» (Ctrl+F)
    await page.keyboard.press('Control+KeyF');
    await page.waitForSelector('#cfRows tr[data-i="1"]');
    assert.equal(await kind(page),'cash-follow');
    assert.match(await page.textContent('#cfRows tr[data-i="0"]'),/42\s*شغالة/);
    assert.match(await page.textContent('#cfRows tr[data-i="1"] td:nth-child(6)'),/-34\.50/);
    assert.equal(await page.getAttribute('#cfRows tr[data-i="1"] td:nth-child(6) b','class'),'cs-neg');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-follow-1366.png')});
    await page.click('[data-act="fix"]');
    await msg(page,/لسه شغالة/);
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.getAttribute('#cfRows tr.sel','data-i'),'1');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="detail"] .cs-heads');
    assert.deepEqual(last('shift_detail').body,{p_shift:41});
    assert.match(await page.textContent('.sa-pop .cs-heads'),/مبيعات نقدية\s*3\s*1,300\.00/);
    assert.equal(await page.$$eval('.sa-pop .cd-rtable tbody tr',r=>r.length),2);
    await page.keyboard.press('Escape');
    assert.equal(await kind(page),'cash-follow');
    await page.click('[data-act="fix"]');
    await page.waitForSelector('.sa-pop[data-name="fix"] [data-new]');
    await page.fill('.sa-pop [data-new]','1234.5');await page.press('.sa-pop [data-new]','Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/من 1,200\.00 لـ 1,234\.50/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتعدلت الوردية 41: الفعلي 1,234\.50 · مظبوط/);
    assert.deepEqual(last('fix_shift_count').body,{p:{shift_id:41,counted:1234.5}});

    // ---------------------------------------------------------------- «مدفوعات نقدية متنوعة»
    await menu(page,'4.2.1','مدفوعات نقدية');
    await page.waitForFunction(()=>document.querySelectorAll('#cmCat option').length===1);
    assert.equal(await kind(page),'cash-pay');
    assert.equal(await page.inputValue('#cmAcc'),'8','الحساب = الخزنة اللي بتستلم');
    await page.fill('#cmAmount','65.5');await page.fill('#cmNote','فاتورة تجربة');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/كهربا تجربة: 65\.50 من «خزنة تجربة»/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل EX-2031-000001 · رصيد «خزنة تجربة» دلوقتي 4,934\.50/);
    const mp=last('save_misc_payment').body.p;
    assert.equal(mp.kind,'expense');assert.equal(mp.category_id,1);assert.equal(mp.amount,65.5);assert.equal(mp.account_id,8);assert.equal(mp.note,'فاتورة تجربة');
    assert.match(await page.textContent('#cmDone'),/EX-2031-000001\s*كهربا تجربة\s*65\.50/);
    await page.click('.cs-kinds label:nth-child(2)');
    assert.equal(await page.isHidden('#cmCatWrap'),true,'السحب من غير بند');
    assert.match(await page.textContent('#cmHint'),/مابيدخلش في المكسب والخسارة/);
    await page.fill('#cmAmount','300');await page.click('[data-act="save"]');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.querySelectorAll('#cmDone tr').length===2);
    assert.equal(last('save_misc_payment').body.p.kind,'owner');assert.equal(last('save_misc_payment').body.p.category_id,undefined);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-misc-1366.png')});

    // ---------------------------------------------------------------- «استلام نقدية متنوعة»
    await menu(page,'4.3.1','استلام نقدية');
    await page.waitForFunction(()=>document.querySelectorAll('#cmCat option').length===1);
    assert.equal(await page.textContent('#cmCat option'),'إيراد تجربة','بنود المقبوضات بس');
    await page.fill('#cmAmount','50');await page.press('#cmAmount','Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'cmAcc','Enter بيودّي للخانة اللي بعدها');
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');
    await msg(page,/اتسجل MC-2031-000001/);
    assert.equal(last('save_misc_receipt').body.p.kind,'revenue');assert.equal(last('save_misc_receipt').body.p.category_id,2);

    // ---------------------------------------------------------------- «سداد مشتريات»
    await menu(page,'4.2.0','مدفوعات نقدية');
    await page.waitForSelector('#cpQ');
    await page.fill('#cpQ','مورد');
    await page.waitForSelector('#cpHits:not(.hidden) button');
    await page.press('#cpQ','Enter');
    await page.waitForSelector('#cpRows tr[data-k]');
    assert.deepEqual(last('supplier_unsettled').body,{p_supplier:3});
    assert.match(await page.textContent('#cpWho'),/مورد تجربة · المديونية 1,500\.00 · فواتير لسه: 2/);
    await page.click('#cpRows tr[data-k="purchase:11"]');
    assert.equal(await page.inputValue('#cpAmount'),'1000');
    await page.click('#cpRows tr[data-k="purchase_return:4"]');
    assert.equal(await page.inputValue('#cpAmount'),'800','المرتجع بيتخصم من المختار');
    assert.equal(await page.textContent('#cpN'),'2');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-supplier-1366.png')});
    await page.fill('#cpReceipt','R-55');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/سداد 800\.00 لـ «مورد تجربة» من «خزنة تجربة»، وتتعلّم 2 فاتورة مسددة/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل PY-2031-000001: اتدفع 800\.00 لـ «مورد تجربة»، و2 فاتورة اتعلّمت مسددة · المديونية دلوقتي 700\.00/);
    const ps=last('pay_supplier').body.p;
    assert.equal(ps.supplier_id,3);assert.equal(ps.amount,800);assert.equal(ps.account_id,8);assert.equal(ps.receipt_no,'R-55');
    assert.deepEqual(ps.settle,[{doc_type:'purchase',doc_id:11},{doc_type:'purchase_return',doc_id:4}]);

    // ---------------------------------------------------------------- «تعريف مجالات المصروفات والمقبوضات»
    await menu(page,'4.4');
    await page.waitForSelector('#ckRows tr[data-i]');
    assert.equal(await page.$$eval('#ckRows tr[data-i]',r=>r.length),1);
    await page.keyboard.press('Insert');
    await page.waitForSelector('.sa-pop[data-name="cat"]');
    await page.keyboard.type('نت تجربة');await page.keyboard.press('Enter');
    await msg(page,/اتحفظ البند «نت تجربة»/);
    assert.deepEqual(last('save_cash_category').body,{p:{name:'نت تجربة',kind:'out'}});
    await page.click('[data-act="moves"]');
    await page.waitForSelector('.sa-pop[data-name="cmoves"] .cd-rtable');
    assert.match(await page.textContent('.sa-pop .cs-out'),/1 حركة · الإجمالي 400\.00/);
    await page.keyboard.press('Escape');

    // ---------------------------------------------------------------- «تحويل نقدية بين الحسابات»
    await menu(page,'4.5');
    await page.waitForFunction(()=>document.querySelector('#ctTo').value==='7');
    assert.equal(await page.inputValue('#ctFrom'),'8');
    await page.fill('#ctAmount','100');await page.click('[data-act="save"]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');
    await msg(page,/اتسجل CT-2031-000001/);
    assert.deepEqual(last('post_cash_transfer').body.p.from_account,8);assert.equal(last('post_cash_transfer').body.p.to_account,7);

    // ---------------------------------------------------------------- «نتيجة الشيكات» و«الحسابات النقدية والبنوك»
    await menu(page,'4.6');
    assert.match(await page.textContent('.ag-soon-h'),/مفيش شيكات/);
    await menu(page,'4.7');
    await page.waitForSelector('#caRows tr[data-i="1"]');
    assert.match(await page.textContent('#caRows tr[data-i="0"]'),/درج الكاش/);
    assert.match(await page.textContent('#caRows tr[data-i="1"]'),/بتستلم الورديات/);
    assert.equal(await page.textContent('#caSum'),'5,300.00');
    await page.click('.cd-tabs [data-tab="bank"]');
    assert.equal(await page.$$eval('#caRows tr[data-i]',r=>r.length),1);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="amoves"] .cd-rtable tbody tr');
    assert.equal(last('account_moves').body.p.account_id,9);
    assert.match(await page.textContent('.sa-pop .cs-facts'),/رصيد أول الفترة\s*9,000\.00/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cash-accounts-1366.png')});
    await page.keyboard.press('Escape');

    // ---------------------------------------------------------------- «حساب المكسب والخسارة»
    await menu(page,'6.6');
    assert.equal(await kind(page),'pnl');
    await page.click('[data-act="run"]');
    await page.waitForSelector('.pl-result strong');
    assert.equal(await page.textContent('.pl-result strong'),'3,650.00');
    assert.match(await page.textContent('.pl-title'),/آخر فاتورة شرا \(قانون التكلفة\)/);
    assert.match(await page.textContent('.pl-sales'),/أجلة\s*600\.00/);
    assert.equal(await page.isHidden('.pl-ownrows'),true);
    await page.click('[data-act="owner"]');
    assert.match(await page.textContent('.pl-ownrows'),/سحب تجربة/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-pnl-1366.png'),fullPage:true});
    await page.check('input[name="plBasis"][value="batch"]');await page.click('[data-act="run"]');
    await page.waitForFunction(()=>document.querySelector('.pl-result strong').textContent==='3,150.00');
    assert.equal(last('report_pnl').body.p.basis,'batch');
    assert.match(await page.textContent('.pl-title'),/متوسط تكلفة التشغيلات/);

    // ---------------------------------------------------------------- الموبايل 412
    const ctxM=await newCtx(412,860),pm=await ctxM.newPage();pm.on('pageerror',e=>errs.push(e.message));
    await login(pm,'taher','test-pass-1');
    await pm.keyboard.press('Control+KeyD');await pm.waitForFunction(()=>document.querySelector('#chExpected').textContent==='1,234.50');
    await noSideScroll(pm,'التسليم');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-handover-412.png'),fullPage:true});
    await pm.keyboard.press('Control+KeyF');await pm.waitForSelector('#cfRows tr[data-i="1"]');
    await noSideScroll(pm,'المتابعة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cash-follow-412.png'),fullPage:true});
    await menu(pm,'6.6');await pm.click('[data-act="run"]');await pm.waitForSelector('.pl-result strong');
    await noSideScroll(pm,'المكسب والخسارة');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-pnl-412.png'),fullPage:true});
    await ctxM.close();

    // ---------------------------------------------------------------- الكاشير: يسلّم ويحصّل، مايشوفش المتوقع ولا المتابعة
    const ctxC=await newCtx(),pc=await ctxC.newPage();pc.on('pageerror',e=>errs.push(e.message));
    await login(pc,'cash','test-pass-2');
    await pc.keyboard.press('Control+KeyD');await pc.waitForFunction(()=>document.querySelector('#chDrawer').textContent==='درج تجربة');
    assert.equal(await pc.$('#chExpected'),null,'الكاشير مابيشوفش المتوقع');assert.equal(await pc.$('#chDiff'),null);
    await pc.fill('#chCounted','1200');await pc.press('#chCounted','Enter');await pc.press('#chLeft','Enter');
    await pc.waitForSelector('.sa-pop[data-name="ask"]');await pc.keyboard.press('KeyY');
    await pc.waitForFunction(()=>/اتسلمت الوردية 42/.test(document.querySelector('#csMsg').textContent));
    assert.doesNotMatch(await pc.textContent('#csMsg'),/المتوقع|عجز|زيادة/,'ولا النتيجة بعد التسليم');
    await pc.keyboard.press('Control+KeyF');
    assert.match(await pc.textContent('.ag-soon-h'),/للمالك والمدير/);
    await menu(pc,'4.3.0','استلام نقدية');
    await pc.waitForFunction(()=>document.querySelector('#ccDrawer').textContent==='درج تجربة');
    await pc.fill('#ccQ','عميل');await pc.waitForSelector('#ccHits:not(.hidden) button');
    await pc.press('#ccQ','Enter');
    assert.equal(await pc.inputValue('#ccAmount'),'250','المبلغ = المديونية');
    assert.match(await pc.textContent('#ccWho'),/عميل تجربة\s*كود 77/);
    await pc.keyboard.press('Enter');await pc.keyboard.press('Enter');await pc.keyboard.press('Enter');
    await pc.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await pc.textContent('.sa-qtext'),/تحصيل 250\.00 من «عميل تجربة»؟/);
    await pc.keyboard.press('KeyY');
    await pc.waitForFunction(()=>/اتسجل RC-2031-000001/.test(document.querySelector('#csMsg').textContent));
    const cp=last('post_payment');
    assert.equal(cp.who,'cash');assert.deepEqual({k:cp.body.p.kind,c:cp.body.p.party_id,a:cp.body.p.amount,acc:cp.body.p.account_id},{k:'from_customer',c:5,a:250,acc:7});
    if(shots)await pc.screenshot({path:path.join(shots,'agza-cash-collect-1366.png')});
    await menu(pc,'6.6');
    assert.match(await pc.textContent('.ag-soon-h'),/للمالك والمدير/);
    await ctxC.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('agza-cash OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
