// «أجزا» الدفعة 101 (2026-12-10): الشيكات زي فارما فلاي. الدفتر (/rest/v1) مزيّف بأرقام وأسماء مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: تنبيه الفتح («يوجد شيك لصالح: …» + «قرب ميعادها») للمالك بس، «نتيجة الشيكات الشهرية» بمجموع كل يوم، «الشيكات» (اتصرف / الغاء الشيك /
// تعديل بيانات الشيك)، [F3] الشيكات في «اختيار الحساب» من «تصفية مشتريات» (لمورد) و«تصفية مبيعات أجلة» (من عميل ببنكه، و«اختيار البنك
// المسحوب عليه الشيك» اضافة)، ورسالة فارما فلاي في التحويل («البرنامج لا يسمح بتحويل شيكات»)، والعرض على 412 و1366. AGZA_SHOTS=<فولدر>.
// الدفعة 102: «تصميم شيكات» (ملفات: نفس مصمم اللواصق بعناصر الشيك والمبلغ كتابة) و«طباعة الشيك» من «الشيكات» بمعاينة.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const pad=n=>(n<10?'0':'')+n;

function fakeBooks(){
  const db={calls:[],banks:[{id:1,name:'بنك عميل تجربة',n:2}],cheques:null,next:20,designs:[{id:5,name:'شيك (17.5 × 8 سم)',default:true,kind:'cheque',page_w:17.5,page_h:8,label_w:17.5,label_h:8,
    cols:1,rows:1,left_margin:0,top_margin:0,h_gap:0,v_gap:0,elements:[{type:12,x:12.6,y:0.9,size:11,bold:true,align:0,angle:0},{type:13,x:15.6,y:2.3,size:12,bold:true,align:2,angle:0},
    {type:15,x:15.6,y:3.3,size:10,bold:true,align:2,angle:0},{type:14,x:12.4,y:4.4,size:12,bold:true,align:0,angle:0}]}]};
  const ACCOUNTS=[{id:7,name:'درج تجربة',tab:'cash',kind:'drawer',active:true,balance:300,n:10,code:'1',drawer:true,safe:false,cheques:0},
    {id:8,name:'خزنة تجربة',tab:'cash',kind:'safe',active:true,balance:5000,n:4,code:'2',drawer:false,safe:true,cheques:0},
    {id:9,name:'بنك تجربة',tab:'bank',kind:'bank',active:true,balance:10000,n:2,code:'3',drawer:false,safe:false,cheques:-1200,cheques_n:2}];
  const chq=(day)=>[{id:1,no:'CQ-2031-000001',cheque_no:'000777',direction:'out',party_id:3,party:'مورد تجربة',amount:1500,due:day,bank_id:null,bank:null,account_id:9,account:'بنك تجربة',status:'pending',note:null},
    {id:2,no:'CQ-2031-000002',cheque_no:'55',direction:'in',party_id:5,party:'عميل تجربة',amount:300,due:day,bank_id:1,bank:'بنك عميل تجربة',account_id:9,account:'بنك تجربة',status:'pending',note:null}];
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير تجربة',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    const owner=auth==='Bearer tok-owner';
    if(p.startsWith('/rpc/'))db.calls.push({fn:p.slice(5),body,who:auth.slice(11)});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/cheques_due'){if(!owner)return json(200,{due:[],soon:[]});return json(200,{
      due:[{id:3,cheque_no:'000700',direction:'out',party:'مورد تجربة',amount:1600,due:'2031-01-14',text:'يوجد شيك لصالح: مورد تجربة قيمة الشيك: 1,600.00 بتاريخ: 14/01/2031'}],
      soon:[{id:2,cheque_no:'55',direction:'in',party:'عميل تجربة',amount:300,due:'2031-01-17',status:'pending'}]})}
    if(p==='/rpc/cash_accounts_list'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,ACCOUNTS)}
    if(p==='/rpc/cheques_month'){const d=body.p.y+'-'+pad(body.p.m)+'-10';db.cheques=db.cheques||chq(new Date().getFullYear()+'-03-10');const live=db.cheques.filter(x=>x.status!=='cancelled'&&x.due===d);
      const tot=live.reduce((s,x)=>s+x.amount,0);
      return json(200,{days:live.length?[{day:d,total:tot,n:live.length,out:live.filter(x=>x.direction==='out').length,in:live.filter(x=>x.direction==='in').length,
        pending:live.filter(x=>x.status==='pending').length}]:[],total:tot,n:live.length,out:live.filter(x=>x.direction==='out').reduce((s,x)=>s+x.amount,0),
        in:live.filter(x=>x.direction==='in').reduce((s,x)=>s+x.amount,0)})}
    if(p==='/rpc/cheques_day')return json(200,{day:body.p.day,rows:(db.cheques||[]).filter(x=>x.due===body.p.day)});
    if(p==='/rpc/cheque_collect'){const x=db.cheques.find(c=>c.id===body.p_id);x.status='collected';x.collected_at='2031-01-15T10:00:00Z';return json(200,x)}
    if(p==='/rpc/cheque_cancel'){const x=db.cheques.find(c=>c.id===body.p_id);x.status='cancelled';return json(200,x)}
    if(p==='/rpc/cheque_update'){const x=db.cheques.find(c=>c.id===body.p.id);if(x.status==='collected'&&body.p.amount!==x.amount)return json(400,{message:'الشيك ده اتصرف: القيمة والمستفيد مايتغيروش'});
      Object.assign(x,{amount:body.p.amount,due:body.p.due,cheque_no:body.p.cheque_no,note:body.p.note||null});return json(200,x)}
    if(p==='/rpc/cheque_banks_list')return json(200,db.banks);
    if(p==='/rpc/cheque_bank_save'){const b={id:db.banks.length+1,name:body.p.name,n:0};db.banks.push(b);return json(200,{id:b.id,name:b.name})}
    if(p==='/rpc/cheque_bank_delete'){db.banks=db.banks.filter(b=>b.id!==body.p_id);return json(200,{hidden:false})}
    if(p==='/rpc/cheque_designs_data'){if(!owner)return json(400,{message:'مش مسموح'});return json(200,{pharmacy:'صيدلية تجربة',designs:JSON.parse(JSON.stringify(db.designs))})}
    if(p==='/rpc/save_label_design'){const b=body.p;let d=b.id?db.designs.find(x=>x.id===b.id):null;
      if(!d){d={id:db.next++,default:false,kind:b.kind,elements:[]};db.designs.push(d)}
      ['name','page_w','page_h','label_w','label_h','cols','rows','left_margin','top_margin','h_gap','v_gap'].forEach(k=>{if(k in b)d[k]=b[k]});
      if(b.elements)d.elements=b.elements;return json(200,{id:d.id,designs:JSON.parse(JSON.stringify(db.designs))})}
    if(p==='/suppliers')return json(200,[{id:3,name:'مورد تجربة',legacy_id:'9',active:true}]);
    if(p==='/rpc/supplier_unsettled')return json(200,{balance:1500,rows:[{doc_type:'purchase',doc_id:11,no:'A-1',day:'2031-01-10',kind:'مشتريات',value:950,total:1000}]});
    if(p==='/rpc/pay_supplier')return json(200,{payment_id:2,no:'PY-2031-000001',repeat:false,settled:0,settlement:'ST-2031-000001',cheque:body.p.cheque?'CQ-2031-000003':null,balance:1000});
    if(p==='/v_customer_pick')return json(200,[{id:5,name:'عميل تجربة',phone:'01000000000',balance:250,legacy_id:'77',active:true}]);
    if(p==='/rpc/customer_unsettled')return json(200,{balance:250,n:1,rows:[{doc_type:'sale',doc_id:21,no:'T-1',day:'2031-01-10',time:'10:00',value:250,discount:0,net:250,paid:0,rest:250}]});
    if(p==='/rpc/collect_customer')return json(200,{no:'RC-2031-000002',repeat:false,settled:0,settlement:'ST-2031-000002',cheque:body.p.cheque?'CQ-2031-000004':null,balance:150});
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
    const menu=async(page,pathStr)=>{const m=pathStr.split('.')[0];await page.click(`.ag-menu[data-menu="${m}"] > .ag-menu-btn`);await page.click(`[data-path="${pathStr}"]`)};
    const kind=page=>page.getAttribute('.ag-win','data-kind');
    const focused=page=>page.evaluate(()=>document.activeElement.getAttribute('data-cq')||document.activeElement.id);
    const msg=(page,re)=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('#csMsg')||{}).textContent||''),re.source);
    const noSideScroll=async(page,what)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),what+': مفيش سحب بالعرض');
    const y=new Date().getFullYear(),day=y+'-03-10';

    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // ---------------------------------------------------------------- تنبيه الفتح زي فارما فلاي (ولمستنا: «قرب ميعادها»)
    await page.waitForSelector('#welcomeChecks .ag-chqwarn');
    const warn=await page.textContent('#welcomeChecks .ag-chqwarn');
    assert.match(warn,/يوجد شيك لصالح: مورد تجربة قيمة الشيك: 1,600\.00 بتاريخ: 14\/01\/2031/);
    assert.match(warn,/اتصرفت واتكتبت في «قائمة المهام»/);
    assert.match(warn,/قرب ميعادها:[\s\S]*شيك من: عميل تجربة قيمة الشيك: 300\.00 بتاريخ: 17\/01\/2031/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-welcome-1366.png')});
    await page.click('.ag-chqgo');
    await page.waitForSelector('#chkCal');
    assert.equal(await kind(page),'cash-checks');

    // ---------------------------------------------------------------- «نتيجة الشيكات الشهرية»: مجموع اليوم، والدوسة بتفتح «الشيكات»
    await page.selectOption('#chkM','2');
    await page.waitForSelector(`.cs-day.has[data-day="${day}"]`);
    assert.deepEqual(last('cheques_month').body,{p:{y,m:3}});
    assert.equal(await page.textContent(`.cs-day.has[data-day="${day}"] em`),'2 شيك');
    assert.equal(await page.textContent(`.cs-day.has[data-day="${day}"] small`),'1,800.00');
    assert.equal(await page.textContent('#chkSum'),'1,800.00');
    assert.match(await page.textContent('#chkSplit'),/2 شيك \(لموردين 1,500\.00 · من عملاء 300\.00\)/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-month-1366.png')});
    await page.click(`.cs-day.has[data-day="${day}"]`);
    await page.waitForSelector('.sa-pop[data-name="chqday"] tbody tr[data-i="1"]');
    assert.deepEqual(last('cheques_day').body,{p:{day}});
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="chqday"] thead th',t=>t.map(x=>x.textContent)),['م','رقم الشيك','النوع','الاسم','القيمة','البنك','الحساب','الحالة','البيان']);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="chqday"] tbody tr[data-i="1"] td',t=>t.slice(1,8).map(x=>x.textContent)),
      ['55','من عميل','عميل تجربة','300.00','بنك عميل تجربة','بنك تجربة','لسه']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-day-1366.png')});
    // «طباعة الشيك»: التصميم الافتراضى ومعاينة بالمبلغ كتابة، وشيك العميل مابيتطبعش
    await page.click('.sa-pop[data-name="chqday"] tbody tr[data-i="1"]');
    assert.equal(await page.$eval('.sa-pop[data-name="chqday"] [data-d="chq"]',b=>b.disabled),true,'شيك العميل مش بتاعنا نطبعه');
    await page.click('.sa-pop[data-name="chqday"] tbody tr[data-i="0"]');
    await page.click('.sa-pop[data-name="chqday"] [data-d="chq"]');
    await page.waitForSelector('.sa-pop[data-name="chqprint"] .cq-pv .el');
    assert.equal(await page.$eval('.sa-pop[data-name="chqprint"] [data-pd="design"]',s=>s.selectedOptions[0].textContent),'شيك (17.5 × 8 سم) (الافتراضى)');
    const pv=await page.textContent('.sa-pop[data-name="chqprint"] .cq-pv');
    assert.match(pv,/مورد تجربة/);assert.match(pv,/#1,500\.00#/);assert.match(pv,/فقط ألف وخمسمائة جنيه لا غير/);assert.match(pv,new RegExp('10/03/'+y));
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-print-1366.png')});
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="chqprint"]',{state:'detached'});
    await msg(page,/الشيك رقم 000777 راح للطباعة/);
    const sheet=await page.evaluate(()=>{const d=document.querySelector('iframe.ag-labels').contentDocument;return {css:d.querySelector('style').textContent,txt:d.body.textContent}});
    assert.match(sheet.css,/@page\{size:17\.5cm 8cm;margin:0\}/);assert.match(sheet.txt,/فقط ألف وخمسمائة جنيه لا غير/);
    // «اتصرف» قبل ميعاده
    await page.click('.sa-pop[data-name="chqday"] [data-d="collect"]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'الشيك رقم 000777 بـ 1,500.00 اتصرف؟ هيتخصم من «بنك تجربة»');
    await page.keyboard.press('KeyY');
    await msg(page,/الشيك رقم 000777 اتصرف/);
    assert.deepEqual(last('cheque_collect').body,{p_id:1});
    await page.waitForFunction(()=>/اتصرف/.test(document.querySelector('.sa-pop[data-name="chqday"] tr[data-i="0"] td:nth-child(8)').textContent));
    assert.equal(await page.$eval('.sa-pop[data-name="chqday"] [data-d="collect"]',b=>b.disabled),true,'اللي اتصرف مايتصرفش تاني');
    assert.equal(await page.$eval('.sa-pop[data-name="chqday"] [data-d="cancel"]',b=>b.disabled),true,'ومايتلغيش');
    // «تعديل بيانات الشيك» بعد الصرف: القيمة مقفولة
    await page.click('.sa-pop[data-name="chqday"] [data-d="edit"]');
    await page.waitForSelector('.sa-pop[data-name="chqedit"]');
    assert.equal(await page.$eval('.sa-pop[data-name="chqedit"] [data-e="amount"]',b=>b.disabled),true);
    assert.match(await page.textContent('.sa-pop[data-name="chqedit"]'),/الشيك اتصرف: القيمة والمستفيد مايتغيروش/);
    await page.fill('.sa-pop[data-name="chqedit"] [data-e="note"]','بيان تجربة');
    await page.click('.sa-pop[data-name="chqedit"] [data-ok]');
    await page.waitForSelector('.sa-pop[data-name="chqedit"]',{state:'detached'});
    assert.deepEqual(last('cheque_update').body,{p:{id:1,amount:1500,due:day,cheque_no:'000777',party_id:3,bank_id:null,note:'بيان تجربة'}});
    // شيك العميل: «الغاء الشيك» (اترفض)
    await page.click('.sa-pop[data-name="chqday"] tbody tr[data-i="1"]');
    await page.click('.sa-pop[data-name="chqday"] [data-d="cancel"]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/الغاء الشيك رقم 55 \(اترفض أو اترجع\)؟ 300\.00 هترجع على «عميل تجربة» في كشف حسابه/);
    await page.keyboard.press('KeyY');
    await msg(page,/الشيك رقم 55 اتلغى ورجع على «عميل تجربة»/);
    assert.deepEqual(last('cheque_cancel').body,{p_id:2});
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="chqday"] tr[data-i="1"]').classList.contains('st-cancelled'));
    await page.waitForFunction(()=>document.querySelector('#chkSum').textContent==='1,500.00');
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));

    // ---------------------------------------------------------------- «تصفية مشتريات» بشيك ([F3] الشيكات)
    await menu(page,'4.2');
    await page.fill('#cpQ','مورد');await page.waitForSelector('#cpHits:not(.hidden) button');await page.press('#cpQ','Enter');
    await page.waitForSelector('#cpRows tr[data-k]');
    await page.waitForFunction(()=>document.querySelector('#cpAcc').value==='8');
    await page.fill('#cpPaid','500');
    await page.click('#cpAcc');await page.waitForSelector('.sa-pop[data-name="acc"]');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="acc"] [data-tab]',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['النقدية F2','الشيكات F3','البنوك F4']);
    await page.keyboard.press('F3');
    assert.equal(await focused(page),'no','F3 = الشيكات، والمؤشر في «رقم الشيك»');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="acc"] tbody tr td:nth-child(2)',t=>t.map(x=>x.textContent)),['بنك تجربة'],'حسابات البنوك بس');
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] tbody tr td:nth-child(4)'),'-1,200.00','«تحت الصرف» جنب البنك');
    await page.keyboard.press('Enter');
    assert.equal(await focused(page),'due','Enter = الخانة اللي بعدها');
    await page.click('.sa-pop[data-name="acc"] [data-ok]');
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] .sa-err'),'ادخل رقم الشيك');
    assert.equal(await focused(page),'no');
    await page.keyboard.type('000123');await page.keyboard.press('Enter');
    assert.equal(await focused(page),'due');
    await page.fill('.sa-pop[data-name="acc"] [data-cq="due"]','2031-02-01');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-pick-1366.png')});
    await page.click('.sa-pop[data-name="acc"] [data-ok]');
    await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});
    assert.equal(await page.textContent('#cpAccName'),'🧾 شيك رقم 000123 · يستحق 01/02/2031 · بنك تجربة');
    assert.equal(await page.getAttribute('#cpAcc','value'),'9');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/تصفية «مورد تجربة»: شيك رقم 000123 بـ 500\.00 من «بنك تجربة» يستحق 01\/02\/2031/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتسجل PY-2031-000001: اتدفع 500\.00 لـ «مورد تجربة» بشيك رقم 000123 \(CQ-2031-000003\)/);
    const ps=last('pay_supplier').body.p;
    assert.equal(ps.account_id,9);assert.deepEqual(ps.cheque,{no:'000123',due:'2031-02-01'});
    await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyN');
    // من غير شيك: الحساب العادي (مفيش cheque)
    await page.waitForFunction(()=>!document.querySelector('.ag-win[data-kind="cash-supplier"]')||document.querySelector('#cpAcc').value==='8');

    // ---------------------------------------------------------------- «تصفية مبيعات أجلة» بشيك من عميل، و«اختيار البنك المسحوب عليه الشيك»
    await menu(page,'4.4');
    await page.fill('#ccQ','عميل');await page.waitForSelector('#ccHits:not(.hidden) button');await page.press('#ccQ','Enter');
    await page.waitForSelector('#ccRows tr[data-k]');
    await page.waitForFunction(()=>document.querySelector('#ccAcc').value==='7');
    await page.fill('#ccPaid','100');
    await page.click('#ccAcc');await page.waitForSelector('.sa-pop[data-name="acc"]');
    await page.keyboard.press('F3');
    assert.match(await page.textContent('.sa-pop[data-name="acc"] .cs-chqf'),/البنك المسحوب عليه الشيك/);
    await page.keyboard.type('88');await page.keyboard.press('Enter');
    await page.fill('.sa-pop[data-name="acc"] [data-cq="due"]','2031-02-05');
    await page.click('.sa-pop[data-name="acc"] [data-ok]');
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] .sa-err'),'اختار البنك المسحوب عليه الشيك');
    await page.focus('.sa-pop[data-name="acc"] [data-cq="due"]');await page.keyboard.press('Enter');   // Enter في الاستحقاق من غير بنك = شباك البنوك
    await page.waitForSelector('.sa-pop[data-name="chqbank"] tbody tr[data-i="0"]');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="chqbank"] .sa-acts button',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['اختيار Enter','اضافة','تعديل','حذف','خروج']);
    await page.click('.sa-pop[data-name="chqbank"] [data-b="add"]');
    await page.waitForSelector('.sa-pop[data-name="chqbankname"]');
    assert.match(await page.textContent('.sa-pop[data-name="chqbankname"]'),/ادخل اسم البنك/);
    await page.keyboard.type('بنك جديد تجربة');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="chqbankname"]',{state:'detached'});
    assert.deepEqual(last('cheque_bank_save').body,{p:{name:'بنك جديد تجربة'}});
    await page.waitForFunction(()=>(document.querySelector('.sa-pop[data-name="chqbank"] tr.sel td')||{}).textContent==='بنك جديد تجربة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-banks-1366.png')});
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="chqbank"]',{state:'detached'});
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] [data-cq="bankname"]'),'بنك جديد تجربة');
    await page.click('.sa-pop[data-name="acc"] [data-ok]');
    await page.waitForSelector('.sa-pop[data-name="acc"]',{state:'detached'});
    assert.equal(await page.textContent('#ccAccName'),'🧾 شيك رقم 88 · بنك جديد تجربة · يستحق 05/02/2031 · بنك تجربة');
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/شيك رقم 88 \(بنك جديد تجربة\) بـ 100\.00 يتودع في «بنك تجربة» يستحق 05\/02\/2031/);
    await page.keyboard.press('KeyY');
    await msg(page,/اتحصّل 100\.00 من «عميل تجربة» بشيك رقم 88 \(CQ-2031-000004\)/);
    const cc=last('collect_customer').body.p;
    assert.equal(cc.account_id,9);assert.deepEqual(cc.cheque,{no:'88',due:'2031-02-05',bank_id:2});

    // ---------------------------------------------------------------- التحويل: رسالة فارما فلاي
    await menu(page,'4.7');
    await page.waitForSelector('#ctFrom');
    await page.waitForFunction(()=>document.querySelector('#ctFrom').value!=='');
    await page.click('#ctFrom');await page.waitForSelector('.sa-pop[data-name="acc"]');
    await page.keyboard.press('F3');
    assert.equal(await page.textContent('.sa-pop[data-name="acc"] .cs-chqf'),'البرنامج لا يسمح بتحويل شيكات');
    assert.equal(await page.$eval('.sa-pop[data-name="acc"] [data-ok]',b=>b.disabled),true);
    await page.keyboard.press('F2');
    assert.equal(await page.$eval('.sa-pop[data-name="acc"] [data-ok]',b=>b.disabled),false);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));

    // ---------------------------------------------------------------- «تصميم شيكات» (ملفات): نفس مصمم اللواصق بعناصر الشيك
    await page.click('.ag-menu[data-menu="0"] .ag-menu-btn');
    await page.click('.ag-menu[data-menu="0"] .ag-item[data-path="0.4"]');
    await page.waitForSelector('.ld-list tr[data-k="0"]');
    assert.equal(await kind(page),'chequedesign');
    assert.equal(await page.textContent('.ld-list thead th'),'تصميمات الشيكات');
    assert.match(await page.textContent('.ld-list tr[data-k="0"]'),/شيك \(17\.5 × 8 سم\)\s*\(الافتراضى\)/);
    assert.match(await page.textContent('.ld-info'),/الشيك 17\.5 × 8 سم · الصفحة 17\.5 × 8 سم · المسافة بالأعلى 0 وعاليسار 0 سم · 4 عنصر/);
    assert.match(await page.textContent('.ld-stage'),/فقط ألف ومئتان وخمسون جنيه وخمسون قرش لا غير/,'المعاينة بعينة بيانات');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cheques-design-1366.png')});
    // «اضافة»: عرض وطول الشيك والمسافات من غير أعمدة وصفوف
    await page.click('[data-act="add"]');await page.waitForSelector('.sa-pop [data-d="name"]');
    assert.match(await page.textContent('.sa-pop .sa-popbar'),/تصميم شيك جديد/);
    assert.match(await page.textContent('.sa-pop'),/عرض الشيك[\s\S]*طول الشيك/);
    assert.equal(await page.isVisible('.sa-pop [data-d="cols"]'),false);
    await page.fill('.sa-pop [data-d="name"]','شيك بنك تجربة');await page.fill('.sa-pop [data-d="top_margin"]','0.3');
    await page.click('.sa-pop [data-ok]');await page.waitForSelector('.sa-pop',{state:'detached'});
    const sv=last('save_label_design').body.p;
    assert.deepEqual(sv,{name:'شيك بنك تجربة',label_w:17.5,label_h:8,cols:1,rows:1,h_gap:0,v_gap:0,top_margin:0.3,left_margin:0,page_w:17.5,page_h:8,kind:'cheque'});
    // «العناصر»: أنواع الشيك بس
    await page.click('[data-act="els"]');await page.waitForSelector('.ld-epop');
    assert.deepEqual(await page.$$eval('.ld-epop [data-k="type"] option',o=>o.map(x=>x.textContent)),
      ['تاريخ الاستحقاق','اسم المستفيد','المبلغ رقما','المبلغ كتابة','رقم الشيك','البيان','اسم الصيدلية','رسالة ثابتة 1','رسالة ثابتة 2','رسالة ثابتة 3','رسالة ثابتة 4','رسالة ثابتة 5']);
    await page.click('.ld-epop [data-ea="add"]');
    assert.equal(await page.inputValue('.ld-epop [data-k="type"]'),'12','أول نوع: تاريخ الاستحقاق');
    await page.fill('.ld-epop [data-k="x"]','12');await page.fill('.ld-epop [data-k="y"]','1');
    await page.click('.ld-epop [data-ea="save"]');
    await page.waitForFunction(()=>/اتحفظ/.test(document.querySelector('.ld-emsg').textContent));
    assert.deepEqual(last('save_label_design').body.p.elements,[{type:12,x:12,y:1,size:8,bold:false,align:0,angle:0}]);
    await page.click('.ld-epop [data-ea="exit"]');await page.waitForSelector('.ld-epop',{state:'detached'});
    await page.click('[data-act="exit"]');

    // ---------------------------------------------------------------- الكاشير: مفيش تنبيه شيكات
    const ctxC=await newCtx(),pc=front(await ctxC.newPage());pc.on('pageerror',e=>errs.push(e.message));
    const nDue=db.calls.filter(c=>c.fn==='cheques_due').length;
    await login(pc,'cash','test-pass-2');
    await pc.waitForTimeout(300);
    assert.equal(await pc.innerHTML('#welcomeChecks'),'');
    assert.equal(db.calls.filter(c=>c.fn==='cheques_due').length,nDue,'الكاشير مابيسألش عن الشيكات');
    await ctxC.close();

    // ---------------------------------------------------------------- الموبايل 412
    const ctxM=await newCtx(412,860),pm=front(await ctxM.newPage());pm.on('pageerror',e=>errs.push(e.message));
    await login(pm,'taher','test-pass-1');
    await pm.waitForSelector('#welcomeChecks .ag-chqwarn');
    await noSideScroll(pm,'تنبيه الشيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-welcome-412.png'),fullPage:true});
    await menu(pm,'4.8');await pm.selectOption('#chkM','2');
    await pm.waitForSelector(`.cs-day.has[data-day="${day}"]`);
    await noSideScroll(pm,'نتيجة الشيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-month-412.png'),fullPage:true});
    await pm.click(`.cs-day.has[data-day="${day}"]`);await pm.waitForSelector('.sa-pop[data-name="chqday"] tbody tr[data-i="0"]');
    await noSideScroll(pm,'الشيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-day-412.png')});
    await pm.click('.sa-pop[data-name="chqday"] [data-d="chq"]');await pm.waitForSelector('.sa-pop[data-name="chqprint"] .cq-pv .el');
    await noSideScroll(pm,'طباعة الشيك');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-print-412.png')});
    await pm.keyboard.press('Escape');await pm.keyboard.press('Escape');await pm.waitForFunction(()=>!document.querySelector('.sa-pop'));
    await menu(pm,'0.4');await pm.waitForSelector('.ld-list tr[data-k="0"]');
    await noSideScroll(pm,'تصميم شيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-design-412.png'),fullPage:true});
    await menu(pm,'4.2');await pm.fill('#cpQ','مورد');await pm.waitForSelector('#cpHits:not(.hidden) button');await pm.press('#cpQ','Enter');
    await pm.waitForSelector('#cpRows tr[data-k]');await pm.waitForFunction(()=>document.querySelector('#cpAcc').value==='8');
    await pm.click('#cpAcc');await pm.waitForSelector('.sa-pop[data-name="acc"]');await pm.keyboard.press('F3');
    await noSideScroll(pm,'اختيار الحساب: الشيكات');
    if(shots)await pm.screenshot({path:path.join(shots,'agza-cheques-pick-412.png')});
    await ctxM.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('agza-cheques OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
