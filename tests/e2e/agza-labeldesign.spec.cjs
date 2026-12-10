// «أجزا» (2026-12-10): «تصميم لواصق» (ملفات) زي فارما فلاي frmLabelDesigner. الدفتر (/rest/v1) مزيّف في الذاكرة بتصميمات مصنوعة: مفيش PostgreSQL
// ولا أي طلب بره. بيجرب: التصميمات و«(الافتراضى)»، «نسبة التكبير» والمسطرة والمعاينة، «اضافة» برسايل فارما فلاي (اسم فاضي، اسم موجود،
// اللاصق أعرض من الصفحة)، «العناصر» (اضافة / حفظ / الغاء / حذف، الرسالة الثابتة لازم كلامها، السحب على المعاينة بيكتب X و Y)،
// «افتراضى»، «حذف» (الافتراضى مايتمسحش)، «حفظ» في ملف .fld و«تحميل» منه، الصيدلي مايفتحهاش، وعرض 412. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const EL=[{type:5,x:0.4,y:0.9,size:6,bold:true,align:0,angle:90},{type:6,x:0.23,y:0.9,size:5,bold:true,align:0,angle:90},{type:2,x:0,y:0.04,size:7,bold:true,align:1,angle:0},
  {type:1,x:0,y:0.355,size:12,bold:false,align:1,angle:0},{type:3,x:3.3,y:0.9,size:6,bold:true,align:0,angle:90},{type:4,x:3.2,y:0.76,size:3.5,bold:false,align:0,angle:90},
  {type:0,x:0,y:1.0,size:5,bold:true,align:1,angle:0}];
const clone=x=>JSON.parse(JSON.stringify(x));
function fakeBooks(){
  const db={next:10,saves:[],designs:[
    {id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:clone(EL)},
    {id:2,name:'عريض',default:false,page_w:4.1,page_h:2.8,label_w:3.8,label_h:2.5,cols:1,rows:1,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[]}]};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'sami':['test-pass-2','tok-sami','pharmacist','صيدلى تجربة']};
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
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:clone(db.designs),bag:[]});
    if(who[2]!=='owner')return json(403,{message:'مش مسموح'});
    if(p==='/rpc/save_label_design'){
      const b=body.p;db.saves.push(clone(b));
      let d=b.id?db.designs.find(x=>x.id===b.id):null;
      if(b.id==null||'name' in b){
        if(db.designs.some(x=>x.name.toLowerCase()===String(b.name).toLowerCase()&&x!==d))return json(400,{message:'تم استخدام هذا الاسم من قبل يجب ادخال اسم جديد'});
        if(!d){d={id:db.next++,default:false,elements:[]};db.designs.push(d)}
        ['name','page_w','page_h','label_w','label_h','cols','rows','left_margin','top_margin','h_gap','v_gap'].forEach(k=>{d[k]=b[k]});
      }
      if(b.elements)d.elements=clone(b.elements);
      return json(200,{id:d.id,designs:clone(db.designs)});
    }
    if(p==='/rpc/label_design_default'){db.designs.forEach(x=>{x.default=x.id===body.p_id});return json(200,{id:body.p_id,designs:clone(db.designs)})}
    if(p==='/rpc/delete_label_design'){const d=db.designs.find(x=>x.id===body.p_id);if(d.default)return json(400,{message:'انت تقوم بمسح اللاصق الافتراضى'});
      db.designs=db.designs.filter(x=>x!==d);return json(200,{id:null,designs:clone(db.designs)})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo',acceptDownloads:true});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(text,m=0)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const W='.ag-win[data-kind="labeldesign"]';
    const rows=()=>page.$$eval(W+' .ld-list tbody tr[data-k]',r=>r.map(x=>(x.classList.contains('on')?'>':'')+x.querySelector('td').childNodes[0].textContent.trim()+(x.querySelector('.ld-def')?' (الافتراضى)':'')));
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('#flMsg')||{}).textContent||''),re.source);
    const act=a=>page.click(W+` .tl-acts [data-act="${a}"]`);
    const pop=W+' .sa-pop:not([aria-label="تأكيد"])';
    const errHas=re=>page.waitForFunction(s=>{const e=[...document.querySelectorAll('.ag-win[data-kind="labeldesign"] .sa-pop .sa-err')].pop();return new RegExp(s).test((e||{}).textContent||'')},re.source);
    const ask=async re=>{await page.waitForSelector(W+' .sa-pop[aria-label="تأكيد"]');assert.match(await page.textContent(W+' .sa-pop[aria-label="تأكيد"] .sa-qtext'),re)};
    const sel=W+' .ld-elist tbody tr[data-r]';
    const elRows=()=>page.$$eval(sel,r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const ea=a=>page.click(W+` .sa-pop [data-ea="${a}"]`);
    const setF=async(k,v)=>{await page.fill(W+` .sa-pop [data-k="${k}"]`,String(v))};

    await login('taher','test-pass-1');
    await menu('تصميم لواصق');
    await page.waitForSelector(W+' .ld-list tbody tr[data-k]');
    assert.deepEqual(await rows(),['>zebra2 (الافتراضى)','عريض'],'التصميمات والافتراضى معلّم ومتختار');
    assert.equal(await page.$$eval(W+' .ld-stage .ld-lbl .el',e=>e.length),7,'المعاينة فيها العناصر السبعة');
    assert.ok(await page.$(W+' .ld-stage .ld-lbl svg'),'والباركود');
    assert.match(await page.textContent(W+' .ld-stage .ld-lbl'),/صيدلية تجربة/,'اسم الصيدلية في المعاينة');
    assert.match(await page.textContent(W+' .ld-info'),/اللاصق 3\.8 × 1\.25 سم · الصفحة 4\.1 × 2\.8 سم · 1 عمود × 2 صف · 7 عنصر/);
    assert.equal(await page.$$eval(W+' .ld-rh i',e=>e.length),4,'المسطرة: 0 لـ 3 سم');
    // «نسبة التكبير»: 400% أول مرة، و200% بتصغّر المعاينة وبتتفتكر
    const wide=()=>page.$eval(W+' .ld-lblw',e=>e.getBoundingClientRect().width);
    assert.ok(Math.abs(await wide()-3.8*4*96/2.54)<2,'400%');
    await page.selectOption(W+' #ldZoom','2');
    assert.ok(Math.abs(await wide()-3.8*2*96/2.54)<2,'200%');
    assert.equal(await page.evaluate(()=>localStorage.getItem('agza.ld.zoom')),'2');
    await shot('agza-labeldesign-1366');

    // «اضافة»: رسايل فارما فلاي
    await act('add');await page.waitForSelector(pop+' [data-d="name"]');
    assert.equal(await page.inputValue(pop+' [data-d="label_w"]'),'3.8','المقاسات من التصميم المتختار');
    await page.click(pop+' [data-ok]');await errHas(/^لم تدخل اسم مناسب$/);
    await page.fill(pop+' [data-d="name"]','ZEBRA2');await page.click(pop+' [data-ok]');await errHas(/تم استخدام هذا الاسم من قبل يجب ادخال اسم جديد/);
    await page.fill(pop+' [data-d="name"]','لاصق تجربة');await page.fill(pop+' [data-d="label_w"]','5');await page.click(pop+' [data-ok]');await errHas(/^عرض اللاصق اكبر من عرض الصفحة$/);
    await page.fill(pop+' [data-d="label_w"]','3.8');await page.fill(pop+' [data-d="label_h"]','2.5');await page.fill(pop+' [data-d="rows"]','1');
    await page.fill(pop+' [data-d="cols"]','x');await page.click(pop+' [data-ok]');await errHas(/^يجب ادخال قيمة رقمية فى هذا المجال$/);
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-d')),'cols','المؤشر على الخانة الغلط');
    await page.fill(pop+' [data-d="cols"]','1');await page.press(pop+' [data-d="cols"]','Enter');
    await msgHas(/اتعمل لاصق «لاصق تجربة»/);
    assert.deepEqual(db.saves.at(-1),{name:'لاصق تجربة',label_w:3.8,label_h:2.5,cols:1,rows:1,h_gap:0,v_gap:0,top_margin:0,left_margin:0.2,page_w:4.1,page_h:2.8});
    assert.deepEqual(await rows(),['zebra2 (الافتراضى)','عريض','>لاصق تجربة']);

    // «العناصر»
    await act('els');await page.waitForSelector(W+' .sa-pop.ld-epop');
    assert.match(await page.textContent(W+' .ld-elist tbody'),/اللاصق مالوش عناصر/);
    assert.ok(await page.$eval(W+' .sa-pop [data-k="x"]',e=>e.disabled),'الخانات مقفولة لحد «اضافة»');
    await ea('add');assert.equal(await page.inputValue(W+' .sa-pop [data-k="type"]'),'0','أول نوع مش مستخدم: اسم الصنف');
    await setF('y','1.2');await page.check(W+' .sa-pop [data-k="align"][value="1"]');await page.check(W+' .sa-pop [data-k="bold"]');await setF('size','7');
    assert.equal(await page.$$eval(W+' .ld-pv .el',e=>e.length),1,'المعاينة بتتحدث وانت بتكتب');
    await ea('save');await errHas(/^اتحفظ$/);
    assert.deepEqual(db.saves.at(-1),{id:10,elements:[{type:0,x:0,y:1.2,size:7,bold:true,align:1,angle:0}]});
    assert.deepEqual(await elRows(),['اسم الصنف | 0 | 1.2 | للوسط | 7 | ✓ | 0 | ']);
    // رسالة ثابتة: لازم كلامها
    await ea('add');await page.selectOption(W+' .sa-pop [data-k="type"]','7');await setF('x','0.3');await setF('y','0.2');
    await ea('save');await errHas(/^يجب ادخال قيمة فى عينة البيانات$/);
    await setF('example','رسالة تجربة');await page.check(W+' .sa-pop [data-k="align"][value="2"]');await setF('x','3.6');
    await page.press(W+' .sa-pop [data-k="x"]','Enter');await errHas(/^اتحفظ$/);
    assert.deepEqual(db.saves.at(-1).elements[1],{type:7,x:3.6,y:0.2,size:8,bold:false,align:2,angle:0,example:'رسالة تجربة'});
    assert.match(await page.textContent(W+' .ld-pv .ld-lbl'),/رسالة تجربة/,'الرسالة الثابتة بتتطبع بكلامها');
    // النوع اللي موجود مايتكررش
    await ea('add');await page.selectOption(W+' .sa-pop [data-k="type"]','0');await ea('save');await errHas(/العنصر ده موجود في اللاصق قبل كده/);await ea('cancel');
    // تعديل بالسحب على المعاينة: Y بيتكتب لوحده، و«الغاء» بيرجّعه
    await page.click(sel+'[data-r="0"]');await ea('edit');
    const box=await page.$eval(W+' .ld-pv .el[data-e="0"]',e=>{const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}});
    await page.mouse.move(box.x,box.y);await page.mouse.down();await page.mouse.move(box.x,box.y+31,{steps:4});await page.mouse.up();
    const y=Number(await page.inputValue(W+' .sa-pop [data-k="y"]'));
    const zz=await page.$eval(W+' .ld-pv .ld-lbl',e=>Number(/scale\(([\d.]+)\)/.exec(e.style.transform)[1]));
    assert.ok(Math.abs(y-(1.2+31/(zz*96/2.54)))<0.03,'السحب نزّل العنصر: '+y+' بتكبير '+zz);
    await shot('agza-labeldesign-els-1366');
    await ea('cancel');assert.equal(await page.inputValue(W+' .sa-pop [data-k="y"]'),'1.2','«الغاء» رجّع المكان');
    // دوسة على العنصر في المعاينة بتختاره، و«حذف» بيسأل
    await page.click(W+' .ld-pv .el[data-e="1"]');assert.equal(await page.$eval(sel+'.on',e=>e.getAttribute('data-r')),'1');
    await ea('del');await ask(/متأكد من الغاء «رسالة ثابتة 1»؟/);await page.keyboard.press('KeyY');await errHas(/^اتشال$/);
    assert.equal(db.saves.at(-1).elements.length,1);
    await ea('exit');await page.waitForSelector(W+' .sa-pop.ld-epop',{state:'detached'});

    // «افتراضى» و«حذف»
    await act('def');await msgHas(/«لاصق تجربة» بقى الافتراضى/);
    assert.deepEqual(await rows(),['zebra2','عريض','>لاصق تجربة (الافتراضى)']);
    await act('del');await msgHas(/انت تقوم بمسح اللاصق الافتراضى/);
    await page.click(W+' .ld-list tr[data-k="0"]');await act('def');await msgHas(/«zebra2» بقى الافتراضى/);
    await page.click(W+' .ld-list tr[data-k="2"]');await page.keyboard.press('Delete');await ask(/متأكد من مسح اللاصق «لاصق تجربة»؟/);await page.keyboard.press('KeyY');
    await msgHas(/^اتمسح$/);assert.deepEqual(await rows(),['zebra2 (الافتراضى)','>عريض']);
    await page.keyboard.press('ArrowUp');assert.deepEqual(await rows(),['>zebra2 (الافتراضى)','عريض'],'الأسهم بتتنقل');

    // «حفظ» في ملف، و«تحميل» منه
    const [dl]=await Promise.all([page.waitForEvent('download'),act('exp')]);
    assert.equal(dl.suggestedFilename(),'zebra2.fld');
    const file=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
    assert.equal(file.agza,'label-design');assert.equal(file.elements.length,7);assert.equal(file.label_h,1.25);
    await msgHas(/اتحفظ في الملف «zebra2\.fld»/);
    await page.setInputFiles(W+' #ldFile',{name:'x.fld',mimeType:'application/json',buffer:Buffer.from('مش json')});await msgHas(/الملف ده مش تصميم لاصق من أجزا/);
    await page.setInputFiles(W+' #ldFile',{name:'c.fld',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(Object.assign({},file,{type:'check'})))});
    await msgHas(/انت تحاول تحميل تصميم شيك فى تصاميم اللواصق/);
    await page.setInputFiles(W+' #ldFile',{name:'zebra2.fld',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
    await page.waitForSelector(pop+' [data-d="name"]');assert.match(await page.textContent(pop),/7 عنصر هيتحفظوا مع اللاصق/);
    await page.press(pop+' [data-d="name"]','Enter');await errHas(/تم استخدام هذا الاسم من قبل/);
    await page.fill(pop+' [data-d="name"]','zebra2 نسخة');await page.press(pop+' [data-d="name"]','Enter');
    await msgHas(/اتحمّل التصميم «zebra2 نسخة»/);
    assert.equal(db.saves.at(-1).elements.length,7);assert.equal(db.saves.at(-1).label_h,1.25);
    assert.deepEqual(await rows(),['zebra2 (الافتراضى)','عريض','>zebra2 نسخة']);

    // الموبايل (412): مفيش سكرول بالعرض، ولا في «العناصر»
    await page.setViewportSize({width:412,height:860});
    await page.click(W+' .ld-list tr[data-k="0"]');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-labeldesign-412');
    await act('els');await page.waitForSelector(W+' .sa-pop.ld-epop');
    assert.equal((await elRows()).length,7);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'«العناصر» على الموبايل');
    await shot('agza-labeldesign-els-412');
    await page.keyboard.press('Escape');await page.waitForSelector(W+' .sa-pop.ld-epop',{state:'detached'});
    await page.setViewportSize({width:1366,height:768});

    // الصيدلي: الشاشة للمالك والمشرف
    const p2=await ctx.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await p2.goto(base+'agza.html');await p2.waitForSelector('#login:not(.hidden),#app:not(.hidden)');
    if(await p2.$('#app:not(.hidden)')){await p2.evaluate(()=>{localStorage.clear();sessionStorage.clear()});await p2.reload();await p2.waitForSelector('#login:not(.hidden)')}
    await p2.fill('#loginUser','sami');await p2.fill('#loginPass','test-pass-2');await p2.click('#loginForm button[type=submit]');await p2.waitForSelector('#app:not(.hidden)');
    await p2.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();[...document.querySelectorAll('.ag-menu[data-menu="0"] .ag-item')].find(b=>b.textContent.includes('تصميم لواصق')).click()});
    await p2.waitForSelector('.ag-win[data-kind="labeldesign-denied"]');
    assert.match(await p2.textContent('.ag-win[data-kind="labeldesign-denied"]'),/الشاشة دي للمالك والمشرف/);

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «تصميم لواصق» like PharmaFly: designs + default, zoom + ruler + preview, add/edit with PF messages, elements (add/save/cancel/delete, fixed text, drag), default, delete, .fld save/load, pharmacist denied');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
