// «أجزا» (2026-12-08): قايمة «أدوات»: «مفكرة الأحوال»، «قائمة المهام»، «دليل التليفونات»، «ملاحظات تقرير النواقص».
// الدفتر (/rest/v1) مزيّف ببيانات مصنوعة. بيجرب: اضافة/تعديل/مسح بالزرار وبالكيبورد، مربع «خلصت» و«انهاء الكل» والطباعة،
// البحث والبيانات وإضافة أرقام (Shift+Ctrl+F7)، الملاحظات في عنوان تقرير النواقص، الكاشير، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[],next:50,
    shift:[{id:2,body:'مذكرة أحدث',at:'2026-11-01T10:00:00+02:00'},{id:1,body:'مذكرة تجربة',at:'2026-10-01T10:00:00+02:00'}],
    reorder:[],
    tasks:[{id:12,body:'Expiry logic error for [EXAMPLOL 500 20TAB]',item:201},{id:11,body:'Negative sales for [SAMPLEX 250 SYRUP]',item:202},{id:10,body:'مهمة قديمة',item:null},{id:9,body:'خلصت من أيام',item:null,done:true,old:true}],
    kinds:[{id:1,name:'mob'},{id:2,name:'tel'}],
    people:[{id:1,no:1,name:'سيد التجربة',numbers:[{kind:1,tel:'01000000001'}]},{id:2,no:2,name:'ورشة المثال',numbers:[{kind:2,tel:'0400000002'},{kind:1,tel:'01000000003'}]}]};
  const book=()=>JSON.parse(JSON.stringify({kinds:db.kinds,people:db.people}));
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/note_list')return json(200,db[body.p_kind]);
    if(p==='/rpc/note_save'){
      db.calls.push(['note',body]);
      let id=body.p_id;
      if(id==null){id=db.next++;db[body.p_kind].unshift({id,body:body.p_body.trim(),at:'2026-12-08T09:00:00+02:00'})}
      else db[body.p_kind].find(n=>n.id===id).body=body.p_body.trim();
      return json(200,{id,list:db[body.p_kind]});
    }
    if(p==='/rpc/note_delete'){db.calls.push(['ndel',body]);const k=db.shift.some(n=>n.id===body.p_id)?'shift':'reorder';db[k]=db[k].filter(n=>n.id!==body.p_id);return json(200,db[k])}
    // زي الدفتر: المفتوحة وبعدها اللي خلصت النهارده (القديمة لأ)
    // المفتوحة: اللي ليها ميعاد بالأقرب، وبعدها الأحدث؛ و«المخزن» باسمه (فاضي = كل المخازن)
    const LOCS={1:'مخزن تجربة 1',2:'مخزن تجربة 2'},out=({id,body,item,done,due,loc})=>({id,body,item,done:!!done,due:due||null,loc:loc||null,loc_name:loc?LOCS[loc]:null});
    if(p==='/locations')return json(200,[{id:1,name:LOCS[1]},{id:2,name:LOCS[2]}]);
    if(p==='/rpc/task_list')return json(200,db.tasks.filter(t=>!t.old).sort((a,b)=>(!!a.done-!!b.done)||((a.due?0:1)-(b.due?0:1))||String(a.due||'').localeCompare(String(b.due||''))||(b.id-a.id)).map(out));
    if(p==='/rpc/task_add'){db.calls.push(['tadd',body]);const t={id:db.next++,body:body.p_body.trim(),item:null,due:body.p_due,loc:body.p_loc};db.tasks.unshift(t);return json(200,out(t))}
    if(p==='/rpc/task_edit'){db.calls.push(['tedit',body]);const t=db.tasks.find(x=>x.id===body.p_id);Object.assign(t,{body:body.p_body.trim(),due:body.p_due,loc:body.p_loc});return json(200,out(t))}
    if(p==='/rpc/task_done'){db.calls.push(['tdone',body]);db.tasks.find(t=>t.id===body.p_id).done=body.p_done;return json(200,body.p_done)}
    if(p==='/rpc/task_done_all'){db.calls.push(['tall',body]);const open=db.tasks.filter(t=>!t.done&&t.id<=body.p_upto);open.forEach(t=>{t.done=true});return json(200,open.length)}
    if(p==='/rpc/phone_list')return json(200,book());
    if(p==='/rpc/phone_save'){
      db.calls.push(['psave',body]);
      const numbers=body.p_numbers.filter(n=>n.tel);
      let id=body.p_id;
      if(id==null){id=db.next++;db.people.push({id,no:db.people.length+1,name:body.p_name.trim(),numbers})}
      else Object.assign(db.people.find(x=>x.id===id),{name:body.p_name.trim(),numbers});
      return json(200,{id,list:book()});
    }
    if(p==='/rpc/phone_kind_save'){db.calls.push(['kind',body]);const n=(body.p_name||'').trim();
      if(!n)return json(400,{message:'ادخل اسم لنوع التليفون'});
      if(db.kinds.some(k=>k.name.toLowerCase()===n.toLowerCase()&&k.id!==body.p_id))return json(400,{message:'تم ادراج هذا الاسم من قبل'});
      if(body.p_id==null)db.kinds.push({id:db.next++,name:n});else db.kinds.find(k=>k.id===body.p_id).name=n;return json(200,book())}
    if(p==='/rpc/phone_kind_delete'){db.calls.push(['kdel',body]);
      if(db.people.some(x=>x.numbers.some(n=>n.kind===body.p_id)))return json(400,{message:'لا يجوز الغاء هذه الفئة حيث انها مستخدمة فى بعض البيانات'});
      db.kinds=db.kinds.filter(k=>k.id!==body.p_id);return json(200,book())}
    if(p==='/rpc/phone_delete'){db.calls.push(['pdel',body]);db.people=db.people.filter(x=>x.id!==body.p_id);return json(200,book())}
    if(p==='/rpc/shortages')return json(200,{day:'2026-12-08',list:'all',rows:[]});
    if(p==='/categories')return json(200,[]);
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
    const menu=(page,text,m=5)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name)})};
    // المهام: عمود Task Description (بعده الميعاد والمخزن)؛ الباقي: آخر عمود
    const cells=()=>page.$$eval('.tl-list tbody tr[data-k]',r=>r.map(x=>(x.closest('.tl-tasks')?x.children[1]:x.lastElementChild).textContent));
    const msg=t=>page.waitForFunction(x=>((document.querySelector('#tlMsg')||{}).textContent||'').includes(x),t);
    const noPop=()=>page.waitForSelector('.sa-pop',{state:'detached'});
    await login(page,'taher','test-pass-1');

    // ---------------- مفكرة الأحوال: «اضافة» عليها المؤشر من الأول
    await menu(page,'مفكرة الأحوال');
    await page.waitForSelector('.tl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'مفكرة الأحوال');
    assert.equal(await page.textContent('.tl-list th'),'الموضوع');
    assert.deepEqual(await cells(),['مذكرة أحدث','مذكرة تجربة']);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-box]');
    assert.equal(await page.getAttribute('[data-box]','maxlength'),'255','الموضوع لحد 255 حرف زي فارما فلاي');
    await page.keyboard.press('Enter');
    assert.match(await page.textContent('.sa-pop .sa-err'),/اكتب/,'الفاضية ماتتحفظش');
    await page.keyboard.type('كلّم المندوب');await page.keyboard.press('Enter');
    await msg('اتحفظت');await noPop();
    assert.deepEqual(db.calls.at(-1),['note',{p_kind:'shift',p_id:null,p_body:'كلّم المندوب'}]);
    assert.deepEqual(await cells(),['كلّم المندوب','مذكرة أحدث','مذكرة تجربة']);
    await page.keyboard.press('ArrowDown');
    await page.click('[data-act="edit"]');
    assert.equal(await page.inputValue('[data-box]'),'مذكرة أحدث');
    await page.fill('[data-box]','مذكرة اتعدلت');await page.keyboard.press('Enter');
    await msg('اتحفظت');await noPop();
    assert.equal(await page.textContent('.tl-list tr.on td'),'مذكرة اتعدلت');
    await shot('agza-notes-1366.png');
    await page.click('[data-act="del"]');await page.keyboard.press('KeyN');   // «نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N
    await noPop();
    assert.equal(db.calls.filter(c=>c[0]==='ndel').length,0);
    await page.click('[data-act="del"]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من مسح الملاحظة «مذكرة اتعدلت»؟','نص فارما فلاي');
    await page.keyboard.press('KeyY');
    await msg('اتمسحت');
    assert.deepEqual(await cells(),['كلّم المندوب','مذكرة تجربة']);
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-win',{state:'detached'});

    // ---------------- ملاحظات تقرير النواقص: بتظهر في عنوان التقرير
    await menu(page,'ملاحظات لتقرير النواقص');
    await page.waitForSelector('.tl-list .sc-empty');
    assert.equal(await page.textContent('.tl-list th'),'المذكرة');
    assert.equal(await page.textContent('[data-act="del"]'),'حذف');
    await page.click('[data-act="add"]');await page.keyboard.type('اطلب قبل الخميس');await page.keyboard.press('Enter');
    await msg('اتحفظت');
    await menu(page,'تقرير النواقص',6);
    await page.waitForSelector('.sh-gen');await page.keyboard.press('F2');
    await page.waitForFunction(()=>/ملاحظات التقرير: اطلب قبل الخميس/.test((document.querySelector('.sh-info')||{}).textContent||''));

    // ---------------- قائمة المهام
    await menu(page,'قائمة المهام');
    await page.waitForSelector('.tl-list tbody tr[data-k]');
    assert.match(await page.textContent('.tl-new'),/دبل كليك هنا لإضافة مهمة جديدة/);
    assert.equal((await cells()).length,3);
    assert.equal(await page.locator('.tl-list .ph').count(),2,'صورة الصنف جنب مهمته');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-box]');
    await page.keyboard.type('راجع التلاجة');await page.keyboard.press('Enter');
    await msg('اتضافت');await noPop();
    assert.equal((await cells())[0],'راجع التلاجة');
    await page.keyboard.press('Insert');await page.waitForSelector('[data-box]');   // Insert = مهمة جديدة زي باقي القوايم
    await page.keyboard.press('Escape');await noPop();
    await page.check('.tl-list tr[data-k="1"] input');
    assert.deepEqual(db.calls.at(-1),['tdone',{p_id:12,p_done:true}]);
    await page.waitForSelector('.tl-list tr[data-k="1"].done');
    assert.equal(await page.textContent('.tl-count'),'3 مهمة مفتوحة');
    // زي فارما فلاي: شيل العلامة بيرجّع المهمة، وبعدين نعلّم تاني
    await page.uncheck('.tl-list tr[data-k="1"] input');
    assert.deepEqual(db.calls.at(-1),['tdone',{p_id:12,p_done:false}]);
    await page.waitForSelector('.tl-list tr[data-k="1"]:not(.done)');assert.equal(await page.textContent('.tl-count'),'4 مهمة مفتوحة');
    await page.check('.tl-list tr[data-k="1"] input');await page.waitForSelector('.tl-list tr[data-k="1"].done');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');   // السطر المتعلّم عليه من الكيبورد
    await shot('agza-tasks-1366.png');
    await page.click('[data-act="print"]');
    await page.waitForSelector('.rg-table tbody td');
    assert.equal(await page.textContent('#rgCount'),'Showing 3 out of 3','المطبوع = المفتوح بس');
    await page.click('[data-g="back"]');
    await page.waitForSelector('.tl-list tbody tr[data-k]');
    // بعد الرجوع (القايمة من الدفتر تاني): اللي خلصت النهارده تحت متشطوبة، والقديمة اللي خلصت مش ظاهرة
    assert.deepEqual(await page.$$eval('.tl-list tr[data-k]',t=>t.map(r=>[r.querySelector('span').textContent,r.classList.contains('done')])),
      [['راجع التلاجة',false],['Negative sales for [SAMPLEX 250 SYRUP]',false],['مهمة قديمة',false],['Expiry logic error for [EXAMPLOL 500 20TAB]',true]]);
    assert.equal(await page.textContent('.tl-count'),'3 مهمة مفتوحة');
    await page.click('[data-act="all"]');await page.keyboard.press('KeyY');
    await msg('3 مهمة خلصت');
    assert.deepEqual(db.calls.at(-1),['tall',{p_upto:db.tasks.find(t=>t.body==='راجع التلاجة').id}],'اللي كانت قدامه بس');
    await page.waitForFunction(()=>{const r=[...document.querySelectorAll('.tl-list tr[data-k]')];return r.length===4&&r.every(x=>x.classList.contains('done'))});
    assert.equal(await page.textContent('.tl-count'),'0 مهمة مفتوحة');
    assert.equal(await page.isDisabled('[data-act="all"]'),true);
    // «تاريخ الاستحقاق» و«المخزن» (فارما فلاي TaskData: «كل المخازن / مخزن واحد»): مهمة ميعادها امبارح في «مخزن تجربة 2» = «متأخرة» وفوق،
    // فلتر المخزن، وضغطتين على المهمة = «تعديل» (والتاريخ يتشال)
    const yday=await page.evaluate(()=>{const d=new Date(Date.now()-864e5),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())});
    await page.waitForSelector('.tl-taskbar:not(.hidden)');
    assert.equal(await page.isDisabled('[data-act="edit"]'),true,'«تعديل» محتاج مهمة متعلّمة');
    await page.dblclick('.tl-new');await page.waitForSelector('[data-box]');
    await page.fill('[data-box]','اطلب من المخزن');await page.fill('[data-due]',yday);await page.selectOption('[data-locin]','2');
    await page.click('[data-ok]');await msg('اتضافت');await noPop();
    assert.deepEqual(db.calls.filter(c=>c[0]==='tadd').at(-1),['tadd',{p_body:'اطلب من المخزن',p_due:yday,p_loc:2}]);
    await page.waitForFunction(()=>{const r=document.querySelector('.tl-list tr[data-k]');return r&&/متأخرة/.test(r.querySelector('td.tl-due').textContent)});
    assert.equal(await page.textContent('.tl-list tr[data-k] td.tl-lc'),'مخزن تجربة 2');
    assert.equal(await page.textContent('.tl-count'),'1 مهمة مفتوحة · 1 متأخرة');
    await shot('agza-tasks-due-1366.png');
    await page.selectOption('[data-loc]','1');
    await page.waitForFunction(()=>![...document.querySelectorAll('.tl-list tr[data-k] span')].some(s=>s.textContent==='اطلب من المخزن'));
    assert.equal(await page.textContent('.tl-count'),'0 مهمة مفتوحة في المخزن ده');
    await page.selectOption('[data-loc]','2');
    await page.waitForFunction(()=>[...document.querySelectorAll('.tl-list tr[data-k] span')].some(s=>s.textContent==='اطلب من المخزن'));
    await page.dblclick('.tl-list tr[data-k] span:text-is("اطلب من المخزن")');await page.waitForSelector('[data-box]');
    assert.equal(await page.inputValue('[data-box]'),'اطلب من المخزن');assert.equal(await page.inputValue('[data-due]'),yday);assert.equal(await page.inputValue('[data-locin]'),'2');
    await page.fill('[data-due]','');await page.fill('[data-box]','اطلب من المخزن بكره');await page.keyboard.press('Enter');
    await msg('اتعدّلت');await noPop();
    const tid=db.tasks.find(x=>x.body==='اطلب من المخزن بكره').id;
    assert.deepEqual(db.calls.at(-1),['tedit',{p_body:'اطلب من المخزن بكره',p_due:null,p_loc:2,p_id:tid}]);
    await page.waitForFunction(()=>{const r=document.querySelector('.tl-list tr[data-k]');return r&&r.querySelector('span').textContent==='اطلب من المخزن بكره'&&r.querySelector('td.tl-due').textContent===''});
    await page.selectOption('[data-loc]','');

    // ---------------- دليل التليفونات: Shift+Ctrl+F7
    await page.keyboard.press('Control+Shift+F7');
    await page.waitForSelector('.tl-phones .tl-list tbody tr[data-k]');
    const names=()=>page.$$eval('.tl-list tbody tr[data-k] td:first-child',c=>c.map(x=>x.textContent));
    assert.deepEqual(await names(),['سيد التجربة','ورشة المثال']);
    await page.keyboard.type('ورشه');
    assert.deepEqual(await names(),['ورشة المثال'],'البحث بجزء من الاسم (ة = ه)');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.tl-tels tbody tr');
    assert.deepEqual(await page.$$eval('.tl-tels tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent))),[['tel','0400000002'],['mob','01000000003']]);
    await shot('agza-phones-data-1366.png');
    await page.keyboard.press('Escape');await noPop();
    assert.equal(await page.locator('.ag-win').count(),1,'Esc قفل الشباك الصغير بس');
    await page.fill('#tlFind','0100000000');
    assert.equal((await names()).length,2,'البحث بالرقم');
    await page.fill('#tlFind','');
    await page.click('[data-act="add"]');
    await page.keyboard.type('كهربائى تجربة');
    await page.fill('.tl-tel input','01100000004');
    await page.click('[data-more]');
    await page.selectOption('.tl-tel:nth-child(2) select','2');
    await page.fill('.tl-tel:nth-child(2) input','0400000005');
    await page.press('.tl-tel:nth-child(2) input','Enter');
    await msg('اتحفظ');await noPop();
    assert.deepEqual(db.calls.at(-1),['psave',{p_id:null,p_name:'كهربائى تجربة',p_numbers:[{kind:1,tel:'01100000004'},{kind:2,tel:'0400000005'}]}]);
    assert.equal(await page.textContent('.tl-list tr.on td'),'كهربائى تجربة');
    await shot('agza-phones-1366.png');
    await page.click('[data-act="edit"]');
    assert.equal(await page.locator('.tl-tel').count(),2);
    await page.keyboard.press('Escape');await noPop();   // من غير تغيير: بيقفل على طول
    await page.click('[data-act="edit"]');
    // زي فارما فلاي: حذف رقم بيسأل، والخروج وفيه تغيير بيسأل، والاسم لازم
    await page.click('.tl-tel:nth-child(2) [data-telx]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من حذف هذا الرقم');
    await page.keyboard.press('KeyN');
    assert.equal(await page.locator('.tl-tel').count(),2,'«لا» = الرقم فاضل');
    await page.click('.tl-tel:nth-child(2) [data-telx]');await page.keyboard.press('KeyY');
    assert.equal(await page.locator('.tl-tel').count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await page.textContent('.sa-qtext'),'يوجد تغيير فى البيانات لم يتم حفظه، هل تريد الخروج بدون حفظ؟');
    await page.keyboard.press('KeyN');
    assert.equal(await page.locator('.tl-tel').count(),1,'«لا» = التعديل فاضل');
    await page.fill('[data-name]','');await page.press('[data-name]','Enter');
    assert.equal(await page.textContent('.sa-pop .sa-err'),'يجب ادخال اسم');
    await page.fill('[data-name]','كهربائى المثال');await page.press('[data-name]','Enter');
    await msg('اتحفظ');await noPop();
    assert.equal(await page.textContent('.tl-list tr.on td'),'كهربائى المثال');
    await page.click('[data-act="del"]');await page.keyboard.press('KeyY');
    await msg('اتحذف');
    assert.deepEqual(await names(),['سيد التجربة','ورشة المثال']);
    // ---------------- «انواع التليفون» زي شاشة فارما فلاي: اضافة / تعديل / حذف برسايله، والنوع اللي عليه أرقام مايتحذفش
    const kinds=()=>page.$$eval('.tl-kinds tbody tr[data-k] td',c=>c.map(x=>x.textContent));
    const topErr=()=>page.textContent('.sa-pops > .sa-shade:last-child .sa-err');
    const kindsErr=()=>page.evaluate(()=>document.querySelector('.tl-kinds').closest('.sa-pop').querySelector('.sa-err').textContent);
    await page.click('[data-act="kinds"]');await page.waitForSelector('.tl-kinds tbody tr[data-k]');
    assert.equal(await page.textContent('.sa-pops > .sa-shade:last-child .sa-popbar b'),'انواع التليفون');
    assert.deepEqual(await kinds(),['mob','tel']);
    await page.click('[data-kadd]');await page.waitForSelector('[data-box]');
    await page.keyboard.press('Enter');assert.equal(await topErr(),'ادخل اسم لنوع التليفون');
    await page.keyboard.type('MOB');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/تم ادراج هذا الاسم من قبل/.test(document.querySelector('.sa-pops > .sa-shade:last-child .sa-err').textContent));
    await page.fill('[data-box]','fax');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.tl-kinds tbody tr[data-k]').length===3);
    assert.equal(await page.textContent('.tl-kinds tr.on td'),'fax');assert.equal(await page.locator('[data-box]').count(),0);
    await page.keyboard.press('Enter');await page.waitForSelector('[data-box]');   // Enter = تعديل اللي عليه العلامة
    assert.equal(await page.inputValue('[data-box]'),'fax');
    await page.fill('[data-box]','fax 2');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>(document.querySelector('.tl-kinds tr.on td')||{}).textContent==='fax 2');
    await shot('agza-phone-kinds-1366.png');
    await page.click('.tl-kinds tr[data-k="1"]');await page.keyboard.press('Delete');
    assert.equal(await page.textContent('.sa-pops > .sa-shade:last-child .sa-qtext'),'متأكد من حذف النوع «tel»؟');
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>/لا يجوز الغاء هذه الفئة حيث انها مستخدمة فى بعض البيانات/.test(document.querySelector('.tl-kinds').closest('.sa-pop').querySelector('.sa-err').textContent));
    assert.deepEqual(await kinds(),['mob','tel','fax 2']);
    await page.click('.tl-kinds tr[data-k="2"]');await page.keyboard.press('Delete');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.querySelectorAll('.tl-kinds tbody tr[data-k]').length===2);
    assert.equal(await kindsErr(),'');
    await page.keyboard.press('Escape');await noPop();
    // من جوه «تعديل»: نوع جديد بيظهر في قايمة الرقم، والرقم فاضل على نوعه
    await page.click('[data-act="edit"]');await page.waitForSelector('.tl-tel');
    await page.click('[data-kinds]');await page.waitForSelector('.tl-kinds');
    await page.click('[data-kadd]');await page.keyboard.type('work');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.tl-kinds tbody tr[data-k]').length===3);
    await page.keyboard.press('Escape');await page.waitForSelector('.tl-kinds',{state:'detached'});
    assert.deepEqual(await page.$$eval('.tl-tel:first-child select option',o=>o.map(x=>x.textContent)),['mob','tel','work']);
    assert.equal(await page.$eval('.tl-tel:first-child select',s=>s.selectedOptions[0].textContent),'tel','ورشة المثال: أول رقم «tel» وفضل عليه');
    await page.keyboard.press('Escape');await noPop();
    assert.deepEqual(db.calls.filter(c=>c[0]==='kind'||c[0]==='kdel').map(c=>c[0]+':'+(c[1].p_name||c[1].p_id)),['kind:MOB','kind:fax','kind:fax 2','kdel:2','kdel:'+db.calls.find(c=>c[0]==='kind'&&c[1].p_name==='fax 2')[1].p_id,'kind:work']);
    await page.click('[data-act="print"]');
    await page.waitForSelector('.rg-table tbody td');
    assert.equal(await page.textContent('#rgCount'),'Showing 3 out of 3','سطر لكل رقم');
    await ctx.close();

    // ---------------- الكاشير: يضيف مذكرة ومهمة، ومايعدلش
    const c2=await newCtx(),p2=front(await c2.newPage());p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'cash','test-pass-2');
    const off=()=>p2.$$eval('.tl [data-act]',b=>b.map(x=>x.dataset.act+':'+(x.disabled?0:1)).join(' '));
    await menu(p2,'مفكرة الأحوال');await p2.waitForSelector('.tl-list tbody tr[data-k]');
    assert.equal(await off(),'add:1 edit:0 del:0 exit:1');
    db.tasks.push({id:99,body:'مهمة للكاشير',item:null});
    await menu(p2,'قائمة المهام');await p2.waitForSelector('.tl-list tbody tr[data-k]');
    assert.equal(await off(),'edit:0 print:1 all:0 exit:1');
    await menu(p2,'دليل التليفونات');await p2.waitForSelector('.tl-list tbody tr[data-k]');
    assert.equal(await off(),'add:0 edit:0 del:0 data:1 kinds:0 print:1 exit:1');
    await c2.close();

    // ---------------- الموبايل: من غير سحب بالعرض
    const c3=await newCtx(412,860),p3=front(await c3.newPage());p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');
    db.tasks.push({id:100,body:'Non registered ExpiryDate for [A VERY LONG SAMPLE ITEM NAME 500 MG 30 TABLETS]',item:201});
    const fits=()=>p3.evaluate(()=>document.documentElement.scrollWidth<=412&&[...document.querySelectorAll('.ag-win-body, .sa-list')].every(b=>b.scrollWidth<=b.clientWidth+1));
    for(const [item,name] of [['مفكرة الأحوال','notes'],['قائمة المهام','tasks'],['دليل التليفونات','phones']]){
      await menu(p3,item);await p3.waitForSelector('.tl-list tbody tr[data-k]');
      assert.equal(await fits(),true,name+' داخل العرض');
      if(shots)await p3.screenshot({path:path.join(shots,`agza-${name}-412.png`),fullPage:true});
    }
    await p3.click('[data-act="edit"]');await p3.waitForSelector('.tl-tel');
    assert.equal(await fits(),true,'شباك التعديل داخل العرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-phones-edit-412.png'),fullPage:true});
    await p3.click('[data-kinds]');await p3.waitForSelector('.tl-kinds tbody tr[data-k]');
    assert.equal(await fits(),true,'انواع التليفون داخل العرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-phone-kinds-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html tools menu: shift notebook, shortage notes (in the report), task list, phone directory + phone types, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
