// «أجزا» (2026-12-11): «جدولة المديونية» زي فارما فلاي (خيارات عميل ← جدولة المديونية: الأقساط بتاريخ الاستحقاق والقيمة والحالة، «بيانات قسط»،
// اضافة / تعديل / حذف «متأكد من حذف هذا القسط؟»، «مجموع الاقساط»)، ولمستنا: «تقسيط تلقائي» بمعاينة، «اتحصل» بدوسة، المتأخر بالأيام و«من غير جدولة»؛
// و«اقساط مستحقة على العملاء حتى تاريخ» (لكل العملاء ولعميل واحد)، و«عليه قسط مستحق» في شباك «مبيعات آجلة»، والصيدلي للعرض بس.
// الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// النهارده بتوقيت القاهرة (زي الصفحة)
const TODAY=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const shift=(s,days)=>{const p=s.split('-').map(Number);return iso(new Date(p[0],p[1]-1,p[2]+days))};
const addMonths=(s,n)=>{const p=s.split('-').map(Number),d=new Date(p[0],p[1]-1+n,1),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(p[2],last));return iso(d)};
const between=(a,b)=>Math.round((Date.UTC(...b.split('-').map((x,i)=>i===1?x-1:+x))-Date.UTC(...a.split('-').map((x,i)=>i===1?x-1:+x)))/864e5);
const dmy=s=>s.split('-').reverse().join('/');

function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',price:40,onhand:20,batches:[{batch_id:71,expiry:'2028-04-30',qty:20}]}],
    customers:[{id:8001,legacy_id:'81',name:'عميل أقساط تجربة',phone:'201001112223',balance:300,unsettled:300},
      {id:8002,legacy_id:'82',name:'عميل آجل تاني',phone:'201005556667',balance:0,unsettled:0}],
    inst:[],nextId:1,saves:[],dels:[],splits:[],due:[],posted:[],calls:[],miss:[]};
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  const open=id=>db.inst.filter(x=>x.customer_id===Number(id)&&!x.collected);
  const lateOf=id=>open(id).filter(x=>x.due_on<=TODAY);
  const sched=(id,role)=>{const c=cust(id),tot=open(id).reduce((a,x)=>a+x.amount,0),done=db.inst.filter(x=>x.customer_id===c.id&&x.collected).reduce((a,x)=>a+x.amount,0);
    return {id:c.id,name:c.name,code:c.legacy_id,phone:'0'+c.phone.slice(2),unsettled:c.unsettled,account:c.unsettled-c.balance,balance:c.balance,total:tot,collected_total:done,
      unscheduled:Math.max(c.balance-tot,0),today:TODAY,can_edit:role==='owner',
      rows:db.inst.filter(x=>x.customer_id===c.id).sort((a,b)=>a.due_on<b.due_on?-1:a.due_on>b.due_on?1:a.id-b.id)
        .map(x=>({id:x.id,due_on:x.due_on,amount:x.amount,collected:x.collected,paid_on:x.paid_on,late_days:!x.collected&&x.due_on<TODAY?between(x.due_on,TODAY):null}))}};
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
    const owner=role==='owner';
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:3,pay_methods:[],coupons:false,cash_customers:false,cash_customer_must:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(['/rpc/my_access','/rpc/gap_alert','/rpc/cheques_due','/rpc/backup_state'].includes(p))return json(200,null);
    if(p==='/rpc/pos_item'){const it=db.items.find(i=>String(i.id)===String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/customer_subs_list')return json(200,{has_subs:false,rows:[]});
    if(p==='/v_customer_pick'){let r=db.customers.slice();
      assert.match(sp.get('select'),/inst_late,inst_late_amount,inst_first_due/,'الاختيار بيجيب الأقساط المستحقة');
      const or=sp.get('or');if(or){const x=/legacy_id\.eq\.(\d+),id\.eq\.(\d+)/.exec(or);r=r.filter(c=>c.legacy_id===x[1]||String(c.id)===x[2])}
      return json(200,r.map(c=>{const l=lateOf(c.id);return {id:c.id,name:c.name,phone:c.phone,credit_limit:0,balance:c.balance,active:true,legacy_id:c.legacy_id,max_ticket:0,discount_pct:0,
        has_subs:false,inst_late:l.length,inst_late_amount:l.length?l.reduce((a,x)=>a+x.amount,0):null,inst_first_due:l.length?l.map(x=>x.due_on).sort()[0]:null}}))}
    if(p==='/customers'){assert.equal(sp.get('is_credit'),'eq.true');return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:[],active:true})))}
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,{id:c.id,code:c.legacy_id,name:c.name,phones:['0'+c.phone.slice(2)],credit_limit:0,max_ticket:0,discount_pct:0,is_credit:true,active:true,balance:c.balance,has_subs:false,subs_n:0})}
    // «مديونية التبادل» (الدفعة 134): عملية مفتوحة وعملية اتقفلت
    if(p==='/rpc/customer_exchange_debt')return json(200,owner?{customer_id:body.p_id,debt:25,ops:[{id:7,name:'آجل مع الاستبدال: عميل أقساط تجربة',settled:false,settled_at:null,out_total:40,in_total:15,docs:3},
      {id:6,name:'آجل مع الاستبدال: عميل أقساط تجربة',settled:true,settled_at:'2031-01-05T10:00:00+02:00',out_total:20,in_total:20,docs:2}]}:null);
    if(p==='/rpc/customer_money')return json(200,owner?(()=>{const c=cust(body.p_id);return {unsettled:c.unsettled,account:c.unsettled-c.balance,balance:c.balance}})():null);
    if(p==='/rpc/customer_schedule')return json(200,sched(body.p_customer,role));
    if(p==='/rpc/save_installment'){if(!owner)return json(400,{message:'مش مسموح'});const x=body.p;db.saves.push(x);
      let r=x.id?db.inst.find(y=>y.id===x.id):null;
      const due=x.due_on!==undefined?x.due_on:r.due_on,amt=x.amount!==undefined?x.amount:r.amount;
      if(!due)return json(400,{message:'اكتب تاريخ الاستحقاق'});if(!(amt>0))return json(400,{message:'قيمة القسط لازم أكبر من صفر'});
      const col=x.collected!==undefined?x.collected:(r?r.collected:false);
      if(!r){r={id:db.nextId++,customer_id:x.customer_id};db.inst.push(r)}
      Object.assign(r,{due_on:due,amount:amt,collected:col,paid_on:col?(x.paid_on||r.paid_on||TODAY):null});
      return json(200,{id:r.id,due_on:r.due_on,amount:r.amount,collected:r.collected,paid_on:r.paid_on})}
    if(p==='/rpc/delete_installment'){if(!owner)return json(400,{message:'مش مسموح'});db.dels.push(body.p_id);db.inst=db.inst.filter(x=>x.id!==body.p_id);return json(200,{id:body.p_id})}
    if(p==='/rpc/split_installments'){const x=body.p;db.splits.push(x);
      if(!x.preview&&!owner)return json(400,{message:'مش مسموح'});
      if(!(x.count>=1&&x.count<=120))return json(400,{message:'عدد الأقساط من 1 لـ 120'});
      const c=cust(x.customer_id),total=x.total!==''&&x.total!=null?x.total:Math.max(c.balance-open(c.id).reduce((a,y)=>a+y.amount,0),0);
      if(!(total>0))return json(400,{message:'مفيش مديونية من غير جدولة على العميل ده: اكتب القيمة'});
      const one=Math.floor(total*100/x.count)/100,rows=[];
      for(let i=0;i<x.count;i++){const due=x.every==='week'?shift(x.first_due,7*i):x.every==='2weeks'?shift(x.first_due,14*i):addMonths(x.first_due,i);
        const amount=i===x.count-1?Math.round((total-one*(x.count-1))*100)/100:one;rows.push({due_on:due,amount});
        if(!x.preview)db.inst.push({id:db.nextId++,customer_id:c.id,due_on:due,amount,collected:false,paid_on:null})}
      return json(200,{n:x.count,total,saved:!x.preview,rows})}
    if(p==='/rpc/installments_due'){const x=body.p||{};db.due.push(x);const to=x.to||TODAY;
      const rows=db.inst.filter(i=>!i.collected&&i.due_on<=to&&(!x.customer_id||i.customer_id===x.customer_id)).sort((a,b)=>a.due_on<b.due_on?-1:1)
        .map(i=>{const c=cust(i.customer_id);return {id:i.id,customer_id:c.id,code:c.legacy_id,name:c.name,phone:'0'+c.phone.slice(2),due_on:i.due_on,amount:i.amount,late_days:i.due_on<TODAY?between(i.due_on,TODAY):0}});
      return json(200,{to,today:TODAY,n:rows.length,total:rows.reduce((a,i)=>a+i.amount,0),rows})}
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
    const SL='.cd-layer[data-layer="sched"]',IL='.cd-layer[data-layer="inst"]',PL='.cd-layer[data-layer="split"]';
    const rows=page=>page.$$eval(SL+' .cd-schrows tr[data-i]',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | ')));
    const msg=(page,re)=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.cd-layer[data-layer="sched"] .cd-schmsg').textContent),re.source);
    const mval=(page,k)=>page.textContent(SL+` [data-m="${k}"]`);
    const openSched=async page=>{await menu(page,'آجلون',2);await page.waitForSelector('.ag-win[data-kind="creditcards"] #cdRows tr');
      await page.click('#cdRows tr:has-text("عميل أقساط تجربة")');await page.click('[data-act="copts"]');await page.waitForSelector('.cd-layer[data-layer="copts"] [data-copt="sched"]');
      await page.click('[data-copt="sched"]');await page.waitForSelector(SL+' .cd-schmoney dt')};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) «خيارات عميل ← جدولة المديونية»: فاضية، والمديونية كلها «من غير جدولة»
    await openSched(page);
    assert.match(await page.textContent(SL+' .cd-who'),/عميل أقساط تجربة · كود 81/);
    assert.deepEqual([await mval(page,'balance'),await mval(page,'total'),await mval(page,'unscheduled')],['300.00','0.00','300.00']);
    assert.match(await page.textContent(SL+' .cd-schrows'),/مفيش أقساط/);
    assert.equal(await page.isDisabled(SL+' [data-s="edit"]'),true,'مفيش قسط مختار');

    // 2) «تقسيط تلقائي»: القيمة = اللي من غير جدولة، معاينة، وتغيير العدد بيحسب تاني، وF10 = حفظ
    await page.click(SL+' [data-s="split"]');await page.waitForSelector(PL+' .cd-splitrows tr');
    assert.equal(await page.inputValue(PL+' [data-f="total"]'),'300.00');
    assert.equal(await page.inputValue(PL+' [data-f="first_due"]'),addMonths(TODAY,1));
    assert.deepEqual(await page.$$eval(PL+' .cd-splitrows tr td:nth-child(3)',t=>t.map(x=>x.textContent)),['100.00','100.00','100.00']);
    await page.fill(PL+' [data-f="count"]','4');
    await page.waitForFunction(()=>document.querySelectorAll('.cd-layer[data-layer="split"] .cd-splitrows tr').length===4);
    assert.deepEqual(await page.$$eval(PL+' .cd-splitrows tr td:nth-child(2)',t=>t.map(x=>x.textContent)),[0,1,2,3].map(i=>dmy(addMonths(addMonths(TODAY,1),i))));
    assert.match(await page.textContent(PL+' .cd-splitmsg'),/4 قسط · المجموع 300\.00/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-inst-split-1366.png')});
    const nSplit=db.splits.length;
    await page.keyboard.press('F10');await page.waitForSelector(PL,{state:'detached'});
    assert.deepEqual(db.splits.slice(nSplit).filter(x=>!x.preview),[{customer_id:8001,total:300,count:4,first_due:addMonths(TODAY,1),every:'month'}]);
    await msg(page,/4 قسط اتحفظوا · المجموع 300\.00/);
    assert.equal((await rows(page)).length,4);
    assert.deepEqual([await mval(page,'total'),await mval(page,'unscheduled')],['300.00','0.00']);

    // 3) «بيانات قسط» (Ins): قسط فات ميعاده بـ 50، والمتأخر بالأيام والأحمر
    await page.keyboard.press('Insert');await page.waitForSelector(IL+' [data-f="due_on"]');
    assert.equal(await page.inputValue(IL+' [data-f="due_on"]'),addMonths(addMonths(addMonths(TODAY,1),3),1),'بعد آخر قسط بشهر');
    await page.fill(IL+' [data-f="due_on"]',shift(TODAY,-5));await page.fill(IL+' [data-f="amount"]','');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/قيمة القسط لازم أكبر من صفر/.test(document.querySelector('.cd-layer[data-layer="inst"] .cd-instmsg').textContent));
    await page.fill(IL+' [data-f="amount"]','50');await page.focus(IL+' [data-f="amount"]');await page.keyboard.press('Enter');
    await page.waitForSelector(IL,{state:'detached'});await msg(page,/القسط اتحفظ/);
    assert.deepEqual(db.saves.at(-1),{due_on:shift(TODAY,-5),amount:50,customer_id:8001});
    let r=await rows(page);
    assert.equal(r[0],'1 | '+dmy(shift(TODAY,-5))+' | 50.00 | متأخر 5 يوم');
    assert.equal(await page.getAttribute(SL+' .cd-schrows tr[data-i="0"]','class'),'sel cd-late');
    assert.deepEqual([await mval(page,'total'),await mval(page,'late')],['350.00','50.00']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-inst-sched-1366.png')});

    // 4) «اتحصل» بدوسة ويرجع
    await page.click(SL+' [data-s="paid"]');await msg(page,/اتعلّم «اتحصل»/);
    assert.deepEqual(db.saves.at(-1),{id:5,collected:true});
    assert.match((await rows(page))[0],new RegExp('اتحصل يوم '+dmy(TODAY).replace(/\//g,'\\/')));
    assert.equal((await page.textContent(SL+' [data-s="paid"]')).trim(),'رجّعه لسه');
    await page.click(SL+' [data-s="paid"]');await msg(page,/رجع «لسه»/);
    assert.match((await rows(page))[0],/متأخر 5 يوم/);

    // 5) حذف (Del): «متأكد من حذف هذا القسط؟»، و«لا» مابتمسحش
    await page.keyboard.press('ArrowDown');assert.equal(await page.getAttribute(SL+' .cd-schrows tr[data-i="1"]','class'),'sel');
    await page.keyboard.press('Delete');await page.waitForSelector(SL+' .cd-schask [data-yes]');
    assert.match(await page.textContent(SL+' .cd-schask'),/متأكد من حذف هذا القسط؟/);
    await page.click(SL+' .cd-schask [data-no]');assert.equal(db.dels.length,0);
    await page.keyboard.press('Delete');await page.click(SL+' .cd-schask [data-yes]');await msg(page,/القسط اتحذف/);
    assert.deepEqual(db.dels,[1]);assert.equal((await rows(page)).length,4);

    // 6) تعديل (Enter): القيمة
    await page.click(SL+' .cd-schrows tr[data-i="1"]');await page.keyboard.press('Enter');await page.waitForSelector(IL+' [data-f="amount"]');
    assert.equal(await page.inputValue(IL+' [data-f="amount"]'),'75.00');
    await page.fill(IL+' [data-f="amount"]','80');await page.keyboard.press('F10');await page.waitForSelector(IL,{state:'detached'});
    assert.deepEqual(db.saves.at(-1),{due_on:addMonths(addMonths(TODAY,1),1),amount:80,id:2,collected:false});
    // الجدول بيترسم تاني بعد الحفظ: استنى السطر (على CI البطيء الحفظ بيرجع قبل الرسم)
    await page.waitForFunction(s=>{const r=document.querySelectorAll(s)[1];return !!r&&/80\.00/.test(r.textContent)},SL+' .cd-schrows tr[data-i]');
    await page.keyboard.press('Escape');await page.waitForSelector(SL,{state:'detached'});

    // 6ب) «مديونية التبادل» (مبيعات آجلة مع الاستبدال): عملياته، والمديونية من المفتوحة بس
    await page.click('[data-copt="xdebt"]');await page.waitForSelector('.cd-layer[data-layer="cxdebt"] tbody tr');
    assert.match(await page.textContent('.cd-layer[data-layer="cxdebt"] .it-cardbar b'),/مديونية عميل تبادل: عميل أقساط تجربة/);
    assert.match(await page.textContent('.cd-layer[data-layer="cxdebt"] .cd-who'),/مديونية التبادل: 25\.00/);
    assert.deepEqual(await page.$$eval('.cd-layer[data-layer="cxdebt"] tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['آجل مع الاستبدال: عميل أقساط تجربة | مفتوحة | 40.00 | 15.00 | 25.00','آجل مع الاستبدال: عميل أقساط تجربة | اتقفلت 05/01/2031 | 20.00 | 20.00 | 0.00']);
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer[data-layer="cxdebt"]',{state:'detached'});

    // 7) «اقساط مستحقة على العملاء» من «خيارات عميل» (العميل ده بس) وبتاريخ
    await page.click('[data-copt="due"]');await page.waitForSelector('.cd-layer[data-layer="instdue"] tbody tr');
    assert.match(await page.textContent('.cd-layer[data-layer="instdue"] .it-cardbar b'),/اقساط مستحقة على العميل عميل أقساط تجربة حتى تاريخ/);
    assert.deepEqual(db.due.at(-1),{to:TODAY,customer_id:8001});
    assert.equal(await page.$$eval('.cd-layer[data-layer="instdue"] tbody tr',t=>t.length),1);
    const far=addMonths(TODAY,3);await page.fill('.cd-layer[data-layer="instdue"] .cd-to',far);await page.dispatchEvent('.cd-layer[data-layer="instdue"] .cd-to','change');
    await page.waitForFunction(()=>document.querySelectorAll('.cd-layer[data-layer="instdue"] tbody tr').length>1);
    assert.deepEqual(db.due.at(-1),{to:far,customer_id:8001});
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('.cd-layer'));
    // و«الاقساط المستحقة على كل العملاء» من القايمة
    await page.click('[data-act="instdue"]');await page.waitForSelector('.cd-layer[data-layer="instdue"] tbody tr');
    assert.deepEqual(db.due.at(-1),{to:TODAY});
    const dueRow=await page.$eval('.cd-layer[data-layer="instdue"] tbody tr',r=>[...r.cells].map(c=>c.textContent.trim()).join(' | '));
    assert.equal(dueRow,'81 | عميل أقساط تجربة 01001112223 | '+dmy(shift(TODAY,-5))+' | 50.00 | 5');
    if(shots)await page.screenshot({path:path.join(shots,'agza-inst-due-1366.png')});
    await page.keyboard.press('Escape');

    // 8) شباك «مبيعات آجلة»: «عليه قسط مستحق»، والعميل التاني مالوش
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.focus('#saCode');await page.keyboard.type('301');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.keyboard.press('KeyR');await page.waitForSelector('.sa-pop[data-name="credit"] [data-code]');
    await page.keyboard.type('81');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="credit"] [data-inst]').classList.contains('hidden'));
    assert.equal(await page.textContent('.sa-pop[data-name="credit"] [data-inst]'),'عليه قسط مستحق (50.00) من يوم '+dmy(shift(TODAY,-5))+' · «جدولة المديونية»');
    if(shots)await page.screenshot({path:path.join(shots,'agza-inst-sale-1366.png')});
    await page.fill('.sa-pop[data-name="credit"] [data-code]','82');await page.focus('.sa-pop[data-name="credit"] [data-code]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] input[data-name]').value==='عميل آجل تاني');
    assert.equal(await page.isHidden('.sa-pop[data-name="credit"] [data-inst]'),true);
    await page.keyboard.press('Escape');
    await ctx.close();

    // 9) الصيدلي على الموبايل (412): الجدولة للعرض بس
    const ctx2=await newCtx(412,860),pg=await ctx2.newPage();pg.on('pageerror',e=>errs.push(e.message));
    await login(pg,'saydaly','test-pass-2');
    await openSched(pg);
    for(const k of ['add','edit','del','paid','split'])assert.equal(await pg.isDisabled(SL+` [data-s="${k}"]`),true,'مقفول للصيدلي: '+k);
    await pg.waitForFunction(()=>/الجدولة للعرض/.test(document.querySelector('.cd-layer[data-layer="sched"] .cd-schmsg').textContent));
    assert.equal((await rows(pg)).length,4);
    const out=await pg.evaluate(()=>{const c=document.querySelector('.cd-layer[data-layer="sched"] .cd-card').getBoundingClientRect();return c.left<-1||c.right>window.innerWidth+1});
    assert.equal(out,false,'«جدولة المديونية» جوه 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-inst-sched-412.png')});
    await pg.keyboard.press('Insert');assert.equal(await pg.$(IL),null,'Ins مابيفتحش للصيدلي');
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «جدولة المديونية»: schedule panel, auto split with preview, add/edit/delete/collected, late days, due report (one customer + all, by date), «عليه قسط مستحق» in the credit window, pharmacist read-only, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
