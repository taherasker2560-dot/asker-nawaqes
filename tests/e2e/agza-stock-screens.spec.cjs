// «أجزا» (2026-12-08): «تحويل بضائع من مخزن الى آخر» (Shift+F12) و«جرد المخزون» (Ctrl+U). الدفتر (/rest/v1) مزيّف في الذاكرة ببيانات مصنوعة.
// التحويل: «جديد» ← من ← الى (من غير الأول)، الكود ← اختيار الصلاحية ← عبوة ← وحدة، أكتر من الموجود، المحجوز في سطور فوق، M ملاحظة، Del،
// «خيارات» (فاتورة مشتريات / صلاحية قبل تاريخ)، السطور بتفضل بعد قفل الشباك، الحفظ والطباعة، «خروج» ← «حفظ؟»، وزرار «بيانات المخازن».
// «رواكد» (12-18): للمالك بس، المباع وآخر بيع، مفيش حاجة متعلّمة، «علّم اللي ما اتباعش خالص»، والمعلّم بس بيتشال بعد «نعم».
// الجرد: Step 0 (التاريخ + الأرصدة السالبة) ← الفئات ← أول صنف ← آخر صنف ← النتيجة، الكتابة في «الكمية بعد»، ☐، [X]، «تعديل الكمية»،
// اللي اتكتب بيفضل، الطباعة. الأدوار وعرض 412. «جرد مؤجل» (الصيدلي بيجرد، والمالك بيوافق أو يمسح من «تعديل المخزون ← تعديلات تحتاج
// موافقة المشرف»، والصنف اللي عليه تعديل مستني). AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS={
  '201':{id:201,name_en:'EXAMPLOL 500 20TAB',name_ar:'اكزامبلول',price:25,pack_parts:2,active:true,track_stock:true,batches:[{expiry:'2026-10',qty:3},{expiry:'2027-05',qty:11}]},
  '202':{id:202,name_en:'SAMPLEX 250 SYRUP',name_ar:'سامبلكس',price:18,pack_parts:1,active:true,track_stock:true,batches:[{expiry:null,qty:4}]},
  '209':{id:209,name_en:'EMPTY DEMO CREAM',name_ar:'',price:40,pack_parts:1,active:true,track_stock:true,batches:[]},
  '1':{id:1,name_en:'MISC ITEMS',name_ar:'أصناف متنوعة',price:0,pack_parts:1,active:true,track_stock:false,batches:[]}};
const NAMES=[{id:201,name:'EXAMPLOL 500 20TAB'},{id:206,name:'FAKEDRINE 10 TAB'},{id:207,name:'MOCKAZOLE 20 CAP'},{id:208,name:'TESTOVIR 400 TAB'}];
// «جدول تعديل الكمية»: صلاحيات الصنف في المخزن (item:store)
const MONTHS={'207:1':[{month:'2029-01',units:-2,neg:true},{month:'2031-01',units:1,neg:false}],
  '206:1':[{month:'2026-11',units:0,neg:false},{month:'2027-05',units:5,neg:false},{month:'2028-01',units:2,neg:false}]};   // التاريخ اللي بصفر بيظهر زي فارما فلاي (12-18)
function fakeBooks(){
  const db={calls:[],dead:[],saves:[],counts:[],marks:[],bag:[],bagAdds:[],stockAdds:[],deferred:false,pending:[],approves:[],deletes:[],
    stores:[{id:1,no:1,name:'المخزن الرئيسي',expired:false,default:true},{id:2,no:2,name:'مخزن الهالك',expired:true,default:false},{id:3,no:3,name:'مخزن الدور التاني',expired:false,default:false}],
    sheet:[{item_id:206,name:'FAKEDRINE 10 TAB',parts:3,price:30,location_id:1,store:'المخزن الرئيسي',units:7,x:false,last_counted:'2026/11/20 14:05'},
      {item_id:206,name:'FAKEDRINE 10 TAB',parts:3,price:30,location_id:3,store:'مخزن الدور التاني',units:2,x:false},
      {item_id:207,name:'MOCKAZOLE 20 CAP',parts:1,price:12.5,location_id:1,store:'المخزن الرئيسي',units:-1,x:true}]};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/store_list'){if(db.slowStores)await new Promise(r=>setTimeout(r,db.slowStores));if(db.failStores){db.failStores-=1;return json(500,{message:'الدفتر مشغول'})}return json(200,db.stores.map(s=>({...s})))}
    if(p==='/rpc/store_value')return json(200,[]);
    if(p==='/rpc/transfer_item'){db.calls.push(['item',body]);return json(200,ITEMS[body.q]||null)}
    // «صورة الصنف» من الدفتر: رسمة علبة مصنوعة للصنف 201 و202 (203 من غير صورة)
    if(p==='/item_pics'){const pic='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect x="6" y="14" width="52" height="36" rx="6" fill="#e8f1f7" stroke="#217bab" stroke-width="3"/><rect x="14" y="27" width="36" height="7" fill="#217bab"/></svg>').toString('base64');
      return json(200,u.searchParams.has('id')?[{id:1,data:pic},{id:2,data:pic}]:[{item_id:201,id:1},{item_id:202,id:2}])}
    // «رواكد»: 201 اتباع (7 وحدات = 3 علب ووحدة)، 202 ما اتباعش وفي النواقص، 203 بيعه قديم ومش في النواقص (مصنوعة)
    if(p==='/rpc/dead_items_check'){db.calls.push(['deadcheck',body]);const S={201:{parts:2,sold:7,last_sale:'2026-11-30',listed:true},202:{parts:1,sold:0,last_sale:null,listed:true},203:{parts:1,sold:0,last_sale:'2024-03-05',listed:false}};
      return json(200,{since:'2025-06-10',rows:body.p.ids.slice().sort((a,b)=>a-b).map(id=>({item_id:id,...S[id]}))})}
    if(p==='/rpc/dead_items_remove'){db.dead.push(body.p);return json(200,{n:body.p.ids.length})}
    if(p==='/v_item_list'){
      const word=(/name_en\.ilike\.\*?([^*,)]+)\*/.exec(decodeURIComponent(u.searchParams.get('and')||''))||[])[1]||'';
      return json(200,Object.values(ITEMS).filter(i=>word&&i.name_en.toLowerCase().includes(word.toLowerCase())).map(i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,public_price:i.price,onhand_units:0})));
    }
    if(p==='/rpc/transfer_from_invoice'){
      db.calls.push(['inv',body]);
      if(body.p_no!=='T-1')return json(400,{message:'مفيش فاتورة مشتريات متسجلة بالرقم ده'});
      return json(200,{no:'T-1',supplier:'مورد تجربة',location_id:2,location:'مخزن الهالك',lines:[
        {item_id:203,name_en:'DEMOCAINE GEL',price:30,pack_parts:1,expiry:'2028-01',units:5,have:3},
        {item_id:204,name_en:'PLACEBO DROPS',price:15,pack_parts:1,expiry:null,units:2,have:0},
        {item_id:201,name_en:'EXAMPLOL 500 20TAB',price:25,pack_parts:2,expiry:'2027-05',units:4,have:11}]});
    }
    if(p==='/rpc/transfer_store_all'){db.calls.push(['all',body]);return json(200,[{item_id:203,name_en:'DEMOCAINE GEL',price:30,pack_parts:1,expiry:null,units:2,have:2},{item_id:201,name_en:'EXAMPLOL 500 20TAB',price:25,pack_parts:2,expiry:'2027-05',units:7,have:7}])}
    if(p==='/rpc/transfer_expiring'){db.calls.push(['exp',body]);return json(200,[{item_id:201,name_en:'EXAMPLOL 500 20TAB',price:25,pack_parts:2,expiry:'2026-10',units:3,have:3}])}
    // «اختار العملية المراد طباعتها»: المحفوظ، الأحدث الأول، والورقة بسطورها
    if(p==='/rpc/transfer_list'){const q=body.p_q||'';return json(200,db.saves.map((s,i)=>({id:i+1,no:'TR-'+(i+1),at:'2026-12-09T10:0'+i+':00Z',from:'S'+s.from,to:'S'+s.to,lines:s.lines.length,note:s.note})).filter(x=>!q||x.no.includes(q)||(x.note||'').includes(q)).reverse())}
    if(p==='/rpc/transfer_view'){const s=db.saves[body.p_id-1];return json(200,{id:body.p_id,no:'TR-'+body.p_id,at:'2026-12-09T10:00:00Z',from:s.from,to:s.to,from_name:null,to_name:null,note:s.note,
      lines:s.lines.map(l=>({item_id:l.item_id,name:'DEMO '+l.item_id,price:10,parts:1,expiry:l.expiry,units:l.units,memo:l.memo,drop:!!l.drop}))})}    if(p==='/rpc/save_transfer'){
      if(body.p.from===body.p.to)return json(400,{message:'المخزن المنقول منه هو نفسه المنقول اليه'});
      db.saves.push(body.p);return json(200,{no:'TR-'+db.saves.length,lines:body.p.lines.length,repeat:false,dropped:body.p.lines.filter(l=>l.drop).length});
    }
    // «حقيبة اللواصق» (labels.js)
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:[{id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[{type:0,x:0.1,y:0.05,size:7},{type:5,x:2.7,y:0.9,size:7},{type:1,x:0.5,y:0.4,size:12,align:1}]}],bag:db.bag});
    if(p==='/rpc/labels_bag_add'){db.bagAdds.push(body.p);body.p.lines.forEach(l=>db.bag.push({id:db.bag.length+1,item_id:l.item_id,name:'DEMO '+l.item_id,expiry:l.expiry,packs:l.packs,price:10,vendor:'DEMO',src:body.p.src,barcode:String(l.item_id)}));return json(200,{added:body.p.lines.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_add_stock'){db.stockAdds.push(body.p);if(db.noStock)return json(200,{added:0,in_bag:db.bag.length});body.p.rows.forEach(r=>db.bag.push({id:db.bag.length+1,item_id:r.item_id,name:'DEMO '+r.item_id,expiry:'2028-01',packs:2,price:10,vendor:'DEMO',src:body.p.src,barcode:String(r.item_id)}));return json(200,{added:body.p.rows.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_clear'){const k=db.bag.length;db.bag=[];return json(200,{removed:k,in_bag:0})}    if(p==='/rpc/cat_list')return json(200,[{id:1,no:2,name:'DROPS',active:true,items:1},{id:2,no:3,name:'TABLETS',active:true,items:3},{id:3,no:8,name:'فئة قديمة',active:false,items:0}]);
    if(p==='/rpc/count_names'){db.calls.push(['names',body]);return json(200,NAMES)}
    if(p==='/rpc/count_sheet'){db.calls.push(['sheet',body]);return json(200,db.sheet.map(r=>({...r})))}
    if(p==='/rpc/count_months'){db.calls.push(['months',body]);return json(200,(MONTHS[body.p_item+':'+body.p_store]||[]).map(m=>({...m})))}
    if(p==='/rpc/count_negative')return json(200,[{item_id:207,name:'MOCKAZOLE 20 CAP',parts:1,price:12.5,cat:'TABLETS',store:'المخزن الرئيسي',units:-2,expiry:'01/2029'}]);
    if(p==='/rpc/count_mark'){db.marks.push(body.p_items);return json(200,body.p_items.length)}
    // «جرد مؤجل»: المالك على طول، والصيدلي/الكاشير لو الإعداد مفتوح
    if(p==='/rpc/count_access'){const own=auth==='Bearer tok-owner';return json(200,{mode:own?'direct':(db.deferred?'deferred':null),deferred_on:db.deferred,pending:own?db.pending.length:null})}
    if(p==='/rpc/pending_count_clear'){db.calls.push(['clear',body]);const s=db.sheet.find(x=>x.item_id===body.p_item&&x.location_id===body.p_store);if(s)s.pending=false;return json(200,1)}
    if(p==='/rpc/pending_counts_list')return json(200,db.pending.map(x=>({...x})));
    if(p==='/rpc/pending_count_approve'){db.approves.push(body.p);db.pending=db.pending.filter(x=>!body.p.ids.includes(x.id));return json(200,{approved:body.p.ids.length,nos:['CNT-9'],counted:body.p.ids.length,changed:1,repeat:false})}
    if(p==='/rpc/pending_count_delete'){db.deletes.push(body.p_ids);db.pending=db.pending.filter(x=>!body.p_ids.includes(x.id));return json(200,{deleted:body.p_ids.length,left:db.pending.length})}
    if(p==='/rpc/save_stock_count'&&auth!=='Bearer tok-owner'){
      db.counts.push(body.p);
      body.p.rows.forEach(r=>{const s=db.sheet.find(x=>x.item_id===r.item_id&&x.location_id===r.location_id);s.pending=true});
      return json(200,{deferred:true,pending:body.p.rows.length,same:0,counted:body.p.rows.length,changed:0,nos:[],repeat:false});
    }
    if(p==='/rpc/save_stock_count'){
      db.counts.push(body.p);
      let changed=0;
      body.p.rows.forEach(r=>{const s=db.sheet.find(x=>x.item_id===r.item_id&&x.location_id===r.location_id);if(s.units!==r.units)changed++;s.units=r.units;if(r.months)s.x=false});
      return json(200,{nos:changed?['CNT-'+db.counts.length]:[],counted:body.p.rows.length,changed,repeat:false});
    }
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
    const menu=(page,text)=>page.evaluate(t=>{document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>!b.classList.contains('ag-has-sub')&&b.textContent.includes(t)).click()},text);
    const helpers=page=>({
      lbAsk:re=>page.waitForFunction(s=>new RegExp(s).test([...document.querySelectorAll('.ag-lbl .lb-ask .sa-qtext')].map(x=>x.textContent).join('|')),re.source),
      lbGone:()=>page.waitForSelector('.ag-lbl',{state:'detached'}),
      shot:async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})},
      step:s=>page.waitForFunction(x=>document.activeElement&&document.activeElement.getAttribute('data-step')===x,s),
      pop:name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`),
      noPop:()=>page.waitForSelector('.sa-pop',{state:'detached'}),
      msg:(id,re)=>page.waitForFunction(([i,s])=>new RegExp(s).test((document.querySelector(i)||{}).textContent||''),[id,re.source]),
      popRows:()=>page.$$eval('.sa-pop tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim())))});
    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const {shot,step,pop,noPop,msg,popRows,lbAsk,lbGone}=helpers(page);
    const type=async(s,v)=>{await step(s);await page.keyboard.type(v);await page.keyboard.press('Enter')};
    const lines=()=>page.$$eval('.tr-grid tr[data-i]',t=>t.map(r=>[1,4,5,6,7].map(i=>r.children[i].textContent.trim())));
    const out=k=>page.textContent(`[data-s="${k}"]`);
    await page.addInitScript(()=>{window.__printed=0;window.print=()=>{window.__printed++}});
    await login(page,'taher','test-pass-1');

    // ================= التحويل: Shift+F12، فاضية لحد «جديد»
    await page.keyboard.press('Shift+F12');
    await page.waitForSelector('.tr');
    assert.equal(await page.textContent('.ag-win-bar b'),'تحويل بضائع من مخزن الى آخر');
    await msg('#trMsg',/اضغط «جديد»/);
    assert.deepEqual(await page.$$eval('.tr-grid th',t=>t.map(x=>x.textContent)),['م','الكود*','اسم الصنف','سعر البيع','الصلاحية','عبوة','وحدة','M']);
    assert.equal(await page.isHidden('[data-act="save"]'),true,'«حفظ» مستخبي لحد ما يبقى فيه سطور');
    await page.click('[data-act="dead"]');await msg('#trMsg',/^حط أصناف في التحويل الأول$/);
    await page.click('[data-act="new"]');
    await pop('store');
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'المخزن المنقول منه');
    assert.deepEqual(await popRows(),[['المخزن الرئيسي','1'],['مخزن الهالك منتهى الصلاحية','2'],['مخزن الدور التاني','3']]);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
    assert.deepEqual((await popRows()).map(r=>r[1]),['2','3'],'المنقول اليه من غير الأول');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await step('code');
    assert.deepEqual([await out('from'),await out('to')],['المخزن الرئيسي','مخزن الدور التاني']);

    // كود مش موجود، صنف مالوش رصيد، وصنف رصيده صفر في المنقول منه
    await type('code','999');await msg('#trMsg',/مفيش صنف/);
    await page.fill('.aj-in','1');await page.keyboard.press('Enter');await msg('#trMsg',/مالوش رصيد في المخزن/);
    await page.fill('.aj-in','209');await page.keyboard.press('Enter');await msg('#trMsg',/مفيش رصيد في المخزن الرئيسي/);
    assert.deepEqual(db.calls.find(c=>c[0]==='item'),['item',{q:'999',p_from:1}]);
    await page.keyboard.press('Escape');await step('code');
    // رقم وهو شباك الصلاحية مفتوح مابينزلش في الخانة اللي وراه (2026-12-23)

    // صلاحيتين: الاختيار ← عبوة ← وحدة، وأكتر من الموجود بيترفض
    await page.fill('.aj-in','201');await page.keyboard.press('Enter');await pop('expiry');
    assert.deepEqual(await popRows(),[['10/2026','1','1'],['05/2027','5','1']],'المنتهي كمان بيبان');
    await shot('agza-transfer-expiry-1366');
    await page.waitForFunction(()=>!!document.activeElement.closest('.sa-pop[data-name="expiry"]'));await page.keyboard.type('7');
    assert.equal(await page.$$eval('.aj-in',b=>b.map(x=>x.value).join()),'201','رقم والشباك مفتوح مانزلش وراه');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await type('qty','6');await type('parts','0');await msg('#trMsg',/الكمية المدخلة اكبر من الكمية الموجودة/);
    await type('qty','5');await type('parts','1');
    await page.waitForSelector('.tr-grid tr[data-i="0"]');
    // نفس الصنف تاني: 05/2027 اتحجزت كلها فوق، فبيدخل على 10/2026 على طول
    await page.fill('.aj-in','201');await page.keyboard.press('Enter');
    await type('qty','1');await type('parts','1');
    await page.waitForSelector('.tr-grid tr[data-i="1"]');
    await page.fill('.aj-in','202');await page.keyboard.press('Enter');await type('qty','2');
    await page.waitForSelector('.tr-grid tr[data-i="2"]');
    assert.deepEqual(await lines(),[['201','05/2027','5','1',''],['201','10/2026','1','1',''],['202','من غير تاريخ','2','','']]);
    assert.equal(await page.$('.tr-grid th.tr-drop'),null,'تحويل لمخزن عادي: مفيش عمود «النواقص»');

    // M = ملاحظة على السطر المختار، وDel يمسحه
    await step('code');await page.keyboard.press('KeyM');await pop('memo');
    await page.keyboard.type('رف 2');await page.keyboard.press('Enter');await noPop();
    assert.equal((await lines())[2][4],'رف 2');
    await step('code');await page.keyboard.press('ArrowUp');await page.keyboard.press('Delete');
    await page.waitForFunction(()=>document.querySelectorAll('.tr-grid tr[data-i]').length===2);
    assert.deepEqual((await lines()).map(l=>l[1]),['05/2027','من غير تاريخ']);

    // «خيارات» ← فاتورة مشتريات: لحد الموجود، واللي مالوش رصيد بيتساب
    await page.click('[data-act="opts"]');await pop('opts');await page.keyboard.press('1');await pop('inv');
    await page.keyboard.type('X-9');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/مفيش فاتورة/.test((document.querySelector('.sa-pop .sa-err')||{}).textContent||''));
    await page.fill('[data-no]','T-1');await page.keyboard.press('Enter');await noPop();
    await msg('#trMsg',/فاتورة T-1 مورد تجربة \(الفاتورة كانت على مخزن الهالك\): اتحمّل 1 سطر، و1 سطر على قد الموجود، و2 سطر مالهوش رصيد في المخزن الرئيسي/);
    assert.deepEqual((await lines())[2],['203','01/2028','3','','']);
    assert.equal(await page.inputValue('#trNote'),'تم تحميل بيانات هذا التحويل من فاتورة مشتريات رقم T-1','الملاحظات بتقول الفاتورة (زي فارما فلاي)');
    await page.fill('#trNote','تحويل للرف');
    await shot('agza-transfer-1366');

    // «رواكد» (فارما فلاي): أصناف التحويل بالمباع في 18 شهر، مفيش حاجة متعلّمة من الأول، والمعلّم بس بيتشال بعد «نعم»
    const deadRows=()=>page.$$eval('.sa-pop[data-name="dead"] tbody tr',t=>t.map(r=>[...r.cells].slice(1).map(c=>c.textContent.trim())));
    const ticks=()=>page.$$eval('.sa-pop[data-name="dead"] tbody input',t=>t.map(x=>x.checked));
    const dcount=re=>msg('.sa-pop[data-name="dead"] .sa-count',re);
    await page.click('[data-act="dead"]');await pop('dead');
    assert.deepEqual(db.calls.filter(c=>c[0]==='deadcheck').at(-1),['deadcheck',{p:{ids:[201,202,203]}}]);
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'رواكد: أصناف مايتطلبوش تاني');
    assert.match(await page.textContent('.tr-dead-note'),/المباع من 10\/06\/2025 \(آخر 18 شهر\)/);
    assert.deepEqual(await deadRows(),[['EXAMPLOL 500 20TAB','3 : 1','30/11/2026','في النواقص'],['SAMPLEX 250 SYRUP','0','مفيش','في النواقص'],['DEMOCAINE GEL','0','05/03/2024','مش في النواقص']]);
    assert.equal(await page.$$eval('.sa-pop[data-name="dead"] tbody i.ph',t=>t.length),3,'مكان صورة لكل صنف');
    await page.waitForFunction(()=>[...document.querySelectorAll('.sa-pop[data-name="dead"] tbody i.ph img')].filter(x=>x.complete&&x.naturalWidth>0).length===2);
    assert.deepEqual(await ticks(),[false,false,false],'مفيش حاجة متعلّمة من الأول');
    assert.equal(await page.isDisabled('.sa-pop[data-name="dead"] tr[data-k="2"] input'),true,'اللي مش في النواقص مايتعلّمش');
    await page.click('.sa-pop[data-name="dead"] [data-take]');await dcount(/^علّم صنف واحد على الأقل$/);
    await page.click('.sa-pop[data-name="dead"] [data-zero]');
    assert.deepEqual(await ticks(),[false,true,false],'«ما اتباعش خالص» = اللي مباعه صفر وفي النواقص');
    await page.click('.sa-pop[data-name="dead"] tr[data-k="0"] td:nth-child(3)');assert.deepEqual(await ticks(),[true,true,false]);
    await page.click('.sa-pop[data-name="dead"] tr[data-k="0"] input');assert.deepEqual(await ticks(),[false,true,false]);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Space');assert.deepEqual(await ticks(),[false,false,false]);
    await page.keyboard.press('Space');assert.deepEqual(await ticks(),[false,true,false]);await dcount(/^متعلّم: 1 من 3$/);
    await shot('agza-transfer-dead-1366');
    await page.keyboard.press('Enter');await pop('ask');
    assert.equal(await page.textContent('.sa-qtext'),'تشيل صنف واحد من النواقص؟');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'«نعم» عليها المؤشر');
    await page.keyboard.press('KeyN');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});
    assert.equal(db.dead.length,0,'«لا» = مفيش حاجة اتشالت');
    await page.keyboard.press('Enter');await pop('ask');await page.keyboard.press('Enter');
    await msg('#trMsg',/^اتشال من النواقص صنف واحد \(بيرجع بإيدك لو اتطلب\)$/);await noPop();
    assert.deepEqual(db.dead,[{ids:[202]}],'المعلّم بس');
    assert.equal((await lines()).length,3,'سطور التحويل زي ما هي');
    // Esc بيقفل من غير ما يشيل حاجة، والفتح تاني مفيهوش علامات قديمة
    await page.click('[data-act="dead"]');await pop('dead');assert.deepEqual(await ticks(),[false,false,false]);
    await page.keyboard.press('Escape');await noPop();await step('code');assert.equal(db.dead.length,1);

    // قفل الشباك من ×: السطور والملاحظة بتفضل
    await page.click('.ag-win-bar .ag-close');await page.keyboard.press('Shift+F12');
    await msg('#trMsg',/3 سطر لسه ماتحفظوش/);
    assert.equal((await lines()).length,3);
    assert.equal(await page.inputValue('#trNote'),'تحويل للرف');

    // الحفظ
    await page.click('[data-act="save"]');await page.waitForSelector('.sa-pop[data-name="ask"]');   // «هل تريد اتمام عملية الحفظ» (زي فارما فلاي)
    assert.equal(await page.textContent('.sa-qtext'),'هل تريد اتمام عملية الحفظ');await page.keyboard.press('Enter');
    await msg('#trMsg',/اتحفظ التحويل TR-1 \(3 سطر\)/);
    // زي فارما فلاي: «ارسال الأصناف الى حقيبة اللواصق؟» (نعم) بالعلب (الأجزاء الفاضلة علبة) ← شباك «طباعة لواصق» ← Esc ← «تفريغ؟» نعم
    await lbAsk(/^ارسال الأصناف الى حقيبة اللواصق؟$/);await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="2"]');
    assert.deepEqual(db.bagAdds,[{src:'تحويل بضائع TR-1',supplier_id:null,lines:[{item_id:201,expiry:'2027-05',packs:6},{item_id:202,expiry:null,packs:2},{item_id:203,expiry:'2028-01',packs:3}]}]);
    await page.keyboard.press('Escape');await lbAsk(/^تفريغ حقيبة الملصقات؟$/);await page.keyboard.press('KeyY');await lbGone();
    assert.equal(db.bag.length,0);
    const s1=db.saves[0];
    assert.match(s1.client_uuid,/^[0-9a-f-]{36}$/);
    assert.deepEqual({...s1,client_uuid:0},{client_uuid:0,from:1,to:3,note:'تحويل للرف',lines:[
      {item_id:201,expiry:'2027-05',units:11,memo:''},{item_id:202,expiry:null,units:2,memo:'رف 2'},{item_id:203,expiry:'2028-01',units:3,memo:''}]});
    assert.equal((await lines()).length,0);
    assert.equal(await page.isHidden('[data-act="save"]'),true);
    assert.equal(await out('from'),'','بعد الحفظ بتبدأ من الأول');
    // «طباعة» والشاشة فاضية = «اختار العملية المراد طباعتها» من المحفوظ (الأحدث الأول)، وEnter يطبعه بسطوره
    await page.click('[data-act="print"]');await page.waitForSelector('.sa-pop[data-name="prn"] tbody tr');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="prn"] tbody tr td:first-child',t=>t.map(x=>x.textContent)),['TR-1']);
    assert.match(await page.textContent('.sa-pop[data-name="prn"] tbody tr'),/تحويل للرف/);
    if(shots)await page.screenshot({path:path.join(shots,'transfer-print-pick-1366.png')});
    await page.keyboard.press('Enter');await page.waitForFunction(()=>window.__printed===1);
    assert.equal(await page.$('.sa-pop[data-name="prn"]'),null);
    assert.match(await page.textContent('.tr-sheet'),/تحويل بضائع من المخزن الرئيسي الى مخزن الدور التاني.*رقم TR-1/);
    assert.equal(await page.$$eval('.tr-sheet tbody tr',t=>t.length),3);

    // «خيارات» ← صلاحية قبل تاريخ، والحفظ من «خروج» ← «حفظ هذا التحويل؟» (نعم عليها المؤشر)
    await page.click('[data-act="new"]');await pop('store');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
    await page.keyboard.press('Enter');await step('code');
    await page.click('[data-act="opts"]');await pop('opts');await page.keyboard.press('2');await pop('exp');
    await page.fill('[data-d]','2027-01-01');await page.keyboard.press('Enter');await noPop();
    await msg('#trMsg',/صلاحيته قبل 2027-01-01: اتحمّل 1 سطر/);
    assert.deepEqual(db.calls.find(c=>c[0]==='exp'),['exp',{p_from:1,p_before:'2027-01-01'}]);
    // المنقول اليه مخزن الهالك (المالك): السطر نازل «يتشال» من تقرير النواقص، وR تلغي ودوسة تانية ترجّع (فارما فلاي RemoveFromReorder)
    const dropCells=()=>page.$$eval('.tr-grid tr[data-i]',t=>t.map(r=>(r.children[8]||{}).textContent));
    assert.equal(await page.textContent('.tr-grid th.tr-drop'),'النواقص');
    assert.deepEqual(await dropCells(),['يتشال']);
    assert.match(await page.textContent('.tr-notes'),/الغاء حذف الصنف من تقرير النواقص - R/);
    await shot('agza-transfer-drop-1366');
    await step('code');await page.keyboard.press('KeyR');
    await msg('#trMsg',/«EXAMPLOL 500 20TAB» مش هيتشال من تقرير النواقص/);
    assert.deepEqual(await dropCells(),['']);
    await page.keyboard.press('KeyR');await msg('#trMsg',/هيتشال من تقرير النواقص بعد الحفظ/);
    assert.deepEqual(await dropCells(),['يتشال']);
    await step('code');await page.keyboard.press('Escape');await pop('ask');
    assert.match(await page.textContent('.sa-qtext'),/^حفظ هذا التحويل؟ — وصنف واحد هيتشال من تقرير النواقص \(R على السطر تلغي\)$/);
    await page.keyboard.press('Enter');
    await msg('#trMsg',/اتحفظ التحويل TR-2 \(1 سطر\)، واتشال من تقرير النواقص صنف واحد \(بيرجع بإيدك لو اتطلب\)/);
    await lbAsk(/حقيبة اللواصق/);await page.keyboard.press('KeyN');await lbGone();   // «لا» والحقيبة فاضية: مفيش شباك
    assert.equal(db.bagAdds.length,1);
    assert.deepEqual({...db.saves[1],client_uuid:0},{client_uuid:0,from:1,to:2,note:'',lines:[{item_id:201,expiry:'2026-10',units:3,memo:'',drop:true}]});
    // ورقة التحويل المحفوظ فيها عمود «النواقص»: «اتشال»
    await page.click('[data-act="print"]');await page.waitForSelector('.sa-pop[data-name="prn"] tbody tr');
    await page.keyboard.press('Enter');await page.waitForFunction(()=>window.__printed===2);
    assert.deepEqual(await page.$$eval('.tr-sheet tr',t=>t.map(r=>r.lastElementChild.textContent)),['النواقص','اتشال']);
    assert.notEqual(db.saves[1].client_uuid,s1.client_uuid);

    // «خروج» ← «لا» ← «الغاء المدخلات؟» ← «نعم» = اتلغى من غير حفظ
    await page.click('[data-act="new"]');await pop('store');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
    await page.keyboard.press('Enter');
    await type('code','202');await type('qty','1');await page.waitForSelector('.tr-grid tr[data-i="0"]');
    await page.click('[data-act="exit"]');await pop('ask');await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>/الغاء المدخلات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyY');await msg('#trMsg',/اتلغى/);
    assert.equal(db.saves.length,2);assert.equal((await lines()).length,0);

    // «بيانات المخازن» ← «تحويل بضائع المخزن الى آخر»: المخزن المختار هو المنقول منه
    await page.keyboard.press('Shift+F11');
    await page.waitForSelector('.st-list tbody tr[data-k]');
    await page.click('.st-list tbody tr[data-k="1"]');
    assert.equal(await page.isDisabled('[data-act="move"]'),false);
    // زي فارما فلاي: سؤال الأول، و«لا» مابيفتحش حاجة
    await page.click('[data-act="move"]');
    await page.waitForFunction(()=>/متأكد من نقل محتويات هذا المخزن الى مخزن آخر؟/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyN');
    assert.equal(await page.$('.tr'),null,'«لا» = مفيش تحويل');
    await page.click('[data-act="move"]');
    await page.waitForFunction(()=>/متأكد من نقل محتويات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
    assert.equal(await out('from'),'مخزن الهالك');
    assert.deepEqual((await popRows()).map(r=>r[1]),['1','3']);
    await page.keyboard.press('Enter');
    // كل محتويات المخزن بصلاحياتها نزلت سطور (والتشغيلة اللي مالهاش تاريخ كمان)
    await msg('#trMsg',/كل محتويات مخزن الهالك: اتحمّل 2 سطر/);
    assert.equal(await out('to'),'المخزن الرئيسي');
    assert.deepEqual(db.calls.filter(c=>c[0]==='all').map(c=>c[1]),[{p_from:2}]);
    assert.equal((await lines()).length,2);
    await shot('agza-transfer-all-1366');
    await page.keyboard.press('Escape');await pop('ask');await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>/الغاء المدخلات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyY');await msg('#trMsg',/اتلغى/);
    await page.keyboard.press('Escape');await page.waitForSelector('.tr',{state:'detached'});

    // ================= الجرد: Ctrl+U
    const cmsg=re=>msg('#cnMsg',re);
    await page.keyboard.press('Control+KeyU');
    await page.waitForSelector('#cnSince');
    assert.equal(await page.textContent('.ag-win-bar b'),'جرد المخزون');
    assert.equal(await page.textContent('.cn-step'),'Step 0');
    await page.click('[data-act="neg"]');
    await page.waitForFunction(()=>/2029\/01/.test((document.querySelector('.cn-neg tbody')||{}).textContent||''));
    // زي فارما فلاي: «قائمة بأصناف لها ارصدة سالبة»: سطر لكل تاريخ صلاحية سالب، بأسامي أعمدته وعداده (شفناها 12-18)
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'قائمة بأصناف لها ارصدة سالبة');
    assert.equal(await page.textContent('.cn-neg-n'),'Showing 1 out of 1');
    assert.deepEqual(await page.$$eval('.cn-neg th',t=>t.map(x=>x.textContent)),['كود الصنف','اسم الصنف','سعر البيع','العبوات','الوحدات','الصلاحية','الفئة','المخزن']);
    assert.deepEqual(await page.$$eval('.cn-neg tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()))),[['207','MOCKAZOLE 20 CAP','12.50','-2','','2029/01','TABLETS','المخزن الرئيسي']]);
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop',{state:'detached'});
    await page.fill('#cnSince','2026-11-01');
    // زي فارما فلاي عند المالك (شفناه 12-17): Step 0 تاريخ + زرار السالب بس، من غير سؤال «كل المخازن / مخزن معين»
    assert.equal(await page.$('.cn-box .cn-q'),null);assert.equal(await page.$('#cnStore'),null);assert.equal(await page.$('#cnAllStores'),null);
    assert.equal(await page.inputValue('#cnSince'),'2026-11-01');
    await shot('agza-count-step0-1366');
    await page.click('[data-act="next"]');
    await page.waitForSelector('[data-cat]');
    assert.deepEqual(await page.$$eval('.cn-cat',l=>l.map(x=>x.textContent.trim().replace(/\s+/g,' '))),['DROPS 1','TABLETS 3'],'الفئة القديمة الفاضية مابتبانش');
    // زي فارما فلاي: مفيش فئة متعلّمة من الأول، و«التالى» من غير فئة بيقول الرسالة
    assert.equal(await page.isChecked('#cnAll'),false);
    assert.deepEqual(await page.$$eval('[data-cat]',l=>l.map(x=>x.checked)),[false,false]);
    await page.click('[data-act="next"]');
    await cmsg(/^يجب اختيار فئة الأصناف التى سوف يتم جردها$/);
    await page.check('#cnAll');
    assert.deepEqual(await page.$$eval('[data-cat]',l=>l.map(x=>x.checked)),[true,true]);
    await page.uncheck('[data-cat="1"]');
    assert.equal(await page.isChecked('#cnAll'),false);
    // والأسهم بتتنقل بين الفئات وSpace بيعلّم
    await page.uncheck('[data-cat="2"]');await page.click('[data-act="next"]');
    await cmsg(/^يجب اختيار فئة الأصناف التى سوف يتم جردها$/);
    await page.focus('#cnAll');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-cat')),'2');
    await page.keyboard.press('Space');
    assert.equal(await page.isChecked('[data-cat="2"]'),true);
    assert.equal(await page.isChecked('[data-cat="1"]'),false);
    await page.click('[data-act="next"]');
    await page.waitForSelector('.cn-names tr[data-n]');
    assert.deepEqual(db.calls.find(c=>c[0]==='names'),['names',{p_since:'2026-11-01',p_cats:[2],p_store:null}]);
    assert.equal(await page.textContent('.cn-q'),'إختار الصنف الذى ستبدأ به الجرد');
    await page.keyboard.type('fake');
    await cmsg(/3 صنف من 4 — البداية: FAKEDRINE 10 TAB/);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>(document.querySelector('.cn-q')||{}).textContent==='إختار الصنف الذي ستنتهي به الجرد');
    // زي فارما فلاي (12-18): Step 3 بيبدأ على الصنف اللي اخترته، والقايمة من البداية لتحت
    await cmsg(/1 صنف من 4 — النهاية: FAKEDRINE 10 TAB/);
    assert.equal(await page.$$eval('.cn-names tr[data-n]',t=>t.length),3,'النهاية من البداية وانت نازل');
    await page.keyboard.press('ArrowDown');
    await cmsg(/2 صنف من 4 — النهاية: MOCKAZOLE 20 CAP/);
    await shot('agza-count-step3-1366');
    await page.keyboard.press('Enter');

    // «نتيجة البحث لجرد المخزون»
    await page.waitForSelector('.cn-grid tr[data-i]');
    assert.deepEqual(db.calls.filter(c=>c[0]==='sheet').at(-1),['sheet',{p_since:'2026-11-01',p_cats:[2],p_from:'FAKEDRINE 10 TAB',p_to:'MOCKAZOLE 20 CAP',p_store:null}]);
    const grid=()=>page.$$eval('.cn-grid tr[data-i]',t=>t.map(r=>[...r.cells].slice(0,10).map(c=>c.textContent.trim())));
    assert.deepEqual(await page.$$eval('.cn-grid th',t=>t.map(x=>x.textContent)),['كود','اسم الصنف','الكمية قبل','الأجزاء','سعر البيع','القيمة البيعية','الكمية بعد','الأجزاء','X','المخزن','☐']);
    assert.deepEqual(await grid(),[
      ['206','FAKEDRINE 10 TAB','2','1','30.00','70.00','','','','المخزن الرئيسي'],
      ['206','FAKEDRINE 10 TAB','0','2','30.00','20.00','','','','مخزن الدور التاني'],
      ['207','MOCKAZOLE 20 CAP','-1','','12.50','-12.50','','','X','المخزن الرئيسي']]);
    const totals=()=>page.textContent('.cn-totals');
    assert.match(await totals(),/قبل الجرد 77\.50.*بعد الجرد 77\.50.*3 سطر، اتعدل 0، متعلّم مطابق 0/);
    // زي فارما فلاي: 4 أزرار بس
    assert.deepEqual(await page.$$eval('.cn .it-bottom button',b=>b.map(x=>x.textContent.trim())),['تعديل الكمية','طباعة الاصناف','طباعة لواصق','خروج']);
    // «اخر جرد مسجل تم لهذا الصنف» للسطر اللي عليه المؤشر (زي فارما فلاي)
    assert.equal(await page.textContent('.cn-last'),'اخر جرد مسجل تم لهذا الصنف: 2026/11/20 14:05');
    // مفيش كتابة في السطر: رقم (أو Enter أو «تعديل الكمية») بيفتح «جدول تعديل الكمية» للسطر، والرقم في أول تاريخ
    const mrows=()=>page.$$eval('.cn-mtab tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.querySelector('input')?c.querySelector('input').value:c.textContent.trim())));
    await page.keyboard.press('6');
    await page.waitForSelector('.cn-mtab tbody tr[data-m]');
    assert.deepEqual(db.calls.filter(c=>c[0]==='months').at(-1),['months',{p_item:206,p_store:1}]);
    assert.equal(await page.textContent('.sa-pop .sa-popbar b'),'جدول تعديل الكمية');
    assert.deepEqual(await page.$$eval('.sa-pop .sa-acts button',b=>b.map(x=>x.textContent.trim())),['حفظ و خروج','إضافة تاريخ','خروج']);
    assert.deepEqual(await mrows(),[['11/2026','0 : 0','0','0',''],['05/2027','1 : 2','6','2',''],['01/2028','0 : 2','0','2','']],'التاريخ اللي بصفر ظاهر، والرقم اللي اتكتب في أول تاريخ رصيده مش صفر');
    // Enter من خانة للي بعدها، وبعد آخر خانة «حفظ و خروج»
    await page.keyboard.press('Enter');await page.keyboard.type('0');await page.keyboard.press('Enter');await page.keyboard.type('0');
    await page.keyboard.press('Enter');await page.keyboard.type('1');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-save')),true,'بعد آخر خانة: «حفظ و خروج»');
    assert.match(await page.textContent('.cn-mtab tfoot'),/المجموع2 : 16 : 1/);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.cn-mtab',{state:'detached'});
    // زي فارما فلاي: الصنف بيتحفظ على طول (صنف صنف)، من غير سؤال
    await cmsg(/^اتعدل «FAKEDRINE 10 TAB» \(CNT-1\)$/);
    const c1=db.counts[0];
    assert.match(c1.client_uuid,/^[0-9a-f-]{36}$/);
    assert.deepEqual({...c1,client_uuid:0},{client_uuid:0,scope:'جرد المخزون: FAKEDRINE 10 TAB ← MOCKAZOLE 20 CAP',
      rows:[{item_id:206,location_id:1,units:19,months:[{month:'2026-11',units:0},{month:'2027-05',units:18},{month:'2028-01',units:1}]}]});
    assert.deepEqual((await grid())[0].slice(6,8),['6','1'],'«الكمية بعد» على السطر');
    assert.equal(await page.isChecked('.cn-grid tr[data-i="0"] [data-tick]'),true);
    await page.waitForSelector('.cn-grid tr[data-i="1"].on');
    assert.equal(await page.textContent('.cn-last'),'لم يتم تسجيل تاريخ للجرد من قبل لهذا الصنف');
    assert.match(await totals(),/بعد الجرد 197\.50.*اتعدل 1، متعلّم مطابق 0/);
    // ☐ (Space) = اتعدّ ومطابق، من غير ما يتكتب حاجة
    await page.keyboard.press('Space');
    assert.equal(await page.isChecked('.cn-grid tr[data-i="1"] [data-tick]'),true);
    assert.match(await totals(),/اتعدل 1، متعلّم مطابق 1/);
    // صاحب [X] مايتعلّمش مطابق: بيتصلح من «جدول تعديل الكمية» (كمية لكل تاريخ صلاحية)
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Space');
    await cmsg(/«MOCKAZOLE 20 CAP» عليه \[X\]/);
    assert.equal(await page.isChecked('.cn-grid tr[data-i="2"] [data-tick]'),false);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.cn-mtab tbody tr[data-m]');
    assert.deepEqual(db.calls.filter(c=>c[0]==='months').at(-1),['months',{p_item:207,p_store:1}]);
    assert.deepEqual(await page.$$eval('.cn-mtab th',t=>t.map(x=>x.textContent)),['الصلاحية','الكمية قبل','الكمية','']);
    assert.deepEqual(await mrows(),[['01/2029','-2','0','X'],['01/2031','1','1','']],'السالب بيبدأ صفر');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-part')),'p','المؤشر على أول تاريخ');
    // «إضافة تاريخ» (Insert): «ادخل تاريخ صلاحية مناسب على هيئة 12/…» و«التاريخ المدخل موجود، يجب اختيار تاريخ مختلف»
    await page.keyboard.press('Insert');await page.waitForSelector('.cn-mnew');
    assert.match(await page.textContent('.sa-pop:last-of-type .sa-f span'),/^ادخل تاريخ صلاحية مناسب على هيئة 12\/20\d\d$/);
    await page.keyboard.type('1/2031');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/التاريخ المدخل موجود، يجب اختيار تاريخ مختلف/.test([...document.querySelectorAll('.sa-pop .sa-err')].map(e=>e.textContent).join('|')));
    await page.fill('.cn-mnew','13/2031');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/ادخل تاريخ صلاحية مناسب/.test([...document.querySelectorAll('.sa-pop .sa-err')].map(e=>e.textContent).join('|')));
    await page.fill('.cn-mnew','٦/٣٢');await page.keyboard.press('Enter');
    await page.waitForSelector('.cn-mnew',{state:'detached'});
    assert.deepEqual(await mrows(),[['01/2029','-2','0','X'],['01/2031','1','1',''],['06/2032','0','0','']],'التاريخ الجديد اتضاف بالترتيب');
    await page.keyboard.type('2');
    assert.match(await page.textContent('.cn-mtab tfoot'),/المجموع-13/);
    await shot('agza-count-months-1366');
    // F10 = «حفظ و خروج»
    await page.keyboard.press('F10');
    await page.waitForSelector('.cn-mtab',{state:'detached'});
    await cmsg(/^اتعدل «MOCKAZOLE 20 CAP» \(CNT-2\)$/);
    assert.deepEqual(db.counts[1].rows,[{item_id:207,location_id:1,units:3,months:[{month:'2029-01',units:0},{month:'2031-01',units:1},{month:'2032-06',units:2}]}],'صاحب [X] بيتحفظ بالتواريخ');
    assert.deepEqual((await grid())[2].slice(6,9),['3','',''],'«الكمية بعد» على السطر، وعلامة [X] راحت');
    // «تعديل الكمية» على نفس السطر: الجدول بيفتح، و«خروج» (Esc) مابيحفظش
    await page.click('[data-act="apply"]');await page.waitForSelector('.cn-mtab tbody tr[data-m]');
    await page.keyboard.press('Escape');await page.waitForSelector('.cn-mtab',{state:'detached'});
    assert.equal(db.counts.length,2);
    await shot('agza-count-1366');
    // «طباعة لواصق» زي فارما فلاي: الأصناف الظاهرة بتواريخها المسجلة ← الحقيبة ← شباك «طباعة لواصق»
    await page.click('[data-act="labels"]');
    await lbAsk(/^متأكد من ارسال الأصناف الظاهرة الى حقيبة اللواصق مع استخدام تواريخ الصلاحية المسجلة بالنظام؟$/);await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="2"]');
    assert.deepEqual(db.stockAdds,[{src:'جرد المخزون',rows:[{item_id:206,location_id:1},{item_id:206,location_id:3},{item_id:207,location_id:1}]}]);
    await page.keyboard.press('Escape');await lbAsk(/^تفريغ حقيبة الملصقات؟$/);await page.keyboard.press('KeyY');await lbGone();
    await cmsg(/اتبعت 3 سطر لحقيبة اللواصق/);
    // «طباعة الاصناف» = «تقرير جرد المخزون» زي قالب فارما فلاي: اسم المنشأة، و«كود | اسم الصنف | العد الفعلى | سعر البيع | الكمية»،
    // العد الفعلى للي اتحفظ وللمعلّم مطابق، و«----:----» للي ماتعدّش
    await page.click('[data-act="print"]');
    assert.equal(await page.evaluate(()=>window.__printed),3);
    assert.equal(await page.$$eval('.cn-sheet tbody tr',t=>t.length),3);
    assert.equal(await page.textContent('.cn-sheet h1'),'صيدلية تجربة');
    assert.equal(await page.textContent('.cn-sheet h2'),'تقرير جرد المخزون');
    assert.deepEqual(await page.$$eval('.cn-sheet th',t=>t.map(x=>x.textContent)),['كود','اسم الصنف','العد الفعلى','سعر البيع','الكمية']);
    assert.deepEqual(await page.$$eval('.cn-sheet tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent))),[
      ['206','FAKEDRINE 10 TAB — المخزن الرئيسي','6:1','30.00','2:1'],
      ['206','FAKEDRINE 10 TAB — مخزن الدور التاني','0:2','30.00','0:2'],
      ['207','MOCKAZOLE 20 CAP — المخزن الرئيسي','3','12.50','-1']]);
    if(shots){await page.evaluate(()=>{document.body.classList.add('cd-printing');document.querySelector('.cn-sheet').classList.add('cd-print')});
      await page.emulateMedia({media:'print'});await page.locator('.cn-sheet').screenshot({path:path.join(shots,'agza-count-print-1366.png')});await page.emulateMedia({media:'screen'});
      await page.evaluate(()=>{document.body.classList.remove('cd-printing');document.querySelector('.cn-sheet').classList.remove('cd-print')})}
    // الخروج: «آخر جرد» للمعلّم ☐ بس (زي فارما فلاي)، من غير سؤال
    await page.keyboard.press('Escape');await page.waitForSelector('.cn',{state:'detached'});
    assert.deepEqual(db.marks,[[206]],'«آخر جرد» للصنف المعلّم مطابق');
    // مفيش مسودة ولا «تكمّله؟»: الجرد اتحفظ صنف صنف
    await menu(page,'جرد المخزون');await page.waitForSelector('#cnSince');
    assert.equal(await page.$('.sa-qtext'),null,'مفيش «تكمّله؟»');
    await ctx.close();

    // طلب المخازن فشل: «جديد» بيطلبها تاني. والمخازن لسه بتوصل وفيه تحويل محفوظ: «جديد» بيسأل أول ما توصل (كانت الدوسة بتضيع) (2026-12-25)
    {const cx=await newCtx(),pg=front(await cx.newPage()),h=helpers(pg);pg.on('pageerror',e=>errs.push(e.message));await login(pg,'taher','test-pass-1');
      db.failStores=1;await pg.keyboard.press('Shift+F12');await pg.waitForSelector('.tr');await h.msg('#trMsg',/الدفتر مشغول/);
      await pg.click('[data-act="new"]');await h.pop('store');await pg.keyboard.press('Enter');
      await pg.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
      await pg.keyboard.press('Enter');await h.step('code');await pg.keyboard.type('202');await pg.keyboard.press('Enter');await h.step('qty');await pg.keyboard.type('1');await pg.keyboard.press('Enter');
      await pg.waitForSelector('.tr-grid tr[data-i="0"]');
      await pg.reload();await pg.waitForSelector('.ag-top');db.slowStores=600;await pg.keyboard.press('Shift+F12');await pg.waitForSelector('[data-act="new"]');await pg.click('[data-act="new"]');
      await h.pop('ask');assert.equal(await pg.textContent('.sa-qtext'),'الغاء التحويل الحالي وعدم حفظه؟');await pg.keyboard.press('KeyN');
      assert.equal(await pg.$$eval('.tr-grid tr[data-i]',t=>t.length),1,'«لا»: السطر زي ما هو');
      // وكود اتكتب قبل ما المخازن توصل بيفضل في الخانة
      await pg.reload();await pg.waitForSelector('.ag-top');await pg.keyboard.press('Shift+F12');await pg.waitForSelector('.aj-in[data-step="code"]');await pg.keyboard.type('20');
      await h.msg('#trMsg',/فيه 1 سطر/);assert.equal(await pg.inputValue('.aj-in[data-step="code"]'),'20');db.slowStores=0;await cx.close()}

    // ================= الأدوار: الصيدلي يحوّل ومايجردش، والكاشير ولا ده ولا ده
    const c2=await newCtx(),p2=front(await c2.newPage());p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');
    await p2.keyboard.press('Shift+F12');await p2.waitForSelector('.tr');
    // الصيدلي يحوّل للهالك بس مايشيلش من النواقص: مفيش علامة ولا عمود، وR بتقول للمالك بس
    {const h=helpers(p2);
      assert.doesNotMatch(await p2.textContent('.tr-notes'),/تقرير النواقص/);
      assert.equal(await p2.$('[data-act="dead"]'),null,'«رواكد» للمالك بس');
      await p2.click('[data-act="new"]');await h.pop('store');await p2.keyboard.press('Enter');
      await p2.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
      await p2.keyboard.press('Enter');await h.step('code');
      assert.equal(await p2.textContent('[data-s="to"]'),'مخزن الهالك');
      await p2.keyboard.type('202');await p2.keyboard.press('Enter');await h.step('qty');await p2.keyboard.type('1');await p2.keyboard.press('Enter');
      await p2.waitForSelector('.tr-grid tr[data-i="0"]');
      assert.equal(await p2.$('.tr-grid th.tr-drop'),null);
      await h.step('code');await p2.keyboard.press('KeyR');await h.msg('#trMsg',/^شيل صنف من النواقص للمالك بس$/);
      await p2.keyboard.press('Escape');await h.pop('ask');assert.equal(await p2.textContent('.sa-qtext'),'حفظ هذا التحويل؟');
      await p2.keyboard.press('KeyN');await p2.waitForFunction(()=>/الغاء المدخلات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
      await p2.keyboard.press('KeyY');await h.msg('#trMsg',/اتلغى/)}
    await p2.keyboard.press('Control+KeyU');await p2.waitForSelector('.ag-soon-h');
    assert.match(await p2.textContent('.ag-soon-h'),/الشاشة دي للمالك والمدير$/);
    assert.match(await p2.textContent('.ag-soon p:last-child'),/إلا لو المالك فتح «جرد مؤجل» من «اعدادات فلاى ← خيارات التشغيل»/);
    await c2.close();
    const c3=await newCtx(),p3=front(await c3.newPage());p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'cash','test-pass-2');
    await p3.keyboard.press('Shift+F12');await p3.waitForSelector('.ag-soon-h');
    assert.match(await p3.textContent('.ag-soon-h'),/للمالك والمدير والصيدلي/);
    await c3.close();

    // ================= «جرد مؤجل» (اعدادات فلاى): الصيدلي بيجرد والكميات بتستنى موافقة المشرف، والصنف اللي عليه تعديل مستني
    db.deferred=true;db.sheet[0].pending=true;
    const c5=await newCtx(),p5=front(await c5.newPage());p5.on('pageerror',e=>errs.push(e.message));
    const s5=helpers(p5).shot,cm5=re=>p5.waitForFunction(s=>new RegExp(s).test((document.querySelector('#cnMsg')||{}).textContent||''),re.source);
    await login(p5,'phar','test-pass-3');
    await p5.keyboard.press('Control+KeyU');await p5.waitForSelector('#cnSince');
    assert.match(await p5.textContent('.cn-defer'),/^جرد مؤجل: الكميات اللي هتكتبها هتستنى موافقة المشرف/);
    await p5.click('[data-act="next"]');await p5.waitForSelector('[data-cat]');
    await p5.check('#cnAll');
    await p5.click('[data-act="next"]');await p5.waitForSelector('.cn-names tr[data-n]');
    await p5.click('[data-act="next"]');await p5.click('[data-act="next"]');await p5.waitForSelector('.cn-grid tr[data-i]');
    assert.match(await p5.textContent('.cn-grid tr[data-i="0"] td:nth-child(2)'),/FAKEDRINE 10 TAB مستني موافقة/);
    assert.match(await p5.textContent('.cn-defer'),/جرد مؤجل: «حفظ و خروج» بيبعت كمية الصنف لموافقة المشرف/);
    // زي فارما فلاي: الصنف ده بيسأل الأول
    await p5.keyboard.press('5');await p5.waitForSelector('.sa-qtext');
    assert.equal(await p5.innerText('.sa-qtext'),'يوجد لهذا الصنف بعض عمليات تعديل الرصيد لم يتم الموافقة عليها بعد\nهل تود ازالة هذه التعديلات للبدء من جديد؟');
    await s5('agza-count-pending-ask-1366');
    await p5.keyboard.press('KeyY');
    await p5.waitForSelector('.cn-mtab tbody tr[data-m]');
    assert.deepEqual(db.calls.filter(c=>c[0]==='clear').at(-1),['clear',{p_item:206,p_store:1}]);
    assert.equal(await p5.inputValue('.cn-mtab tr[data-m="1"] [data-part="p"]'),'5','الرقم اللي اتكتب بيفضل بعد «نعم»، على أول تاريخ رصيده مش صفر');
    await cm5(/اتشالت التعديلات اللي كانت مستنية على «FAKEDRINE 10 TAB»/);
    assert.doesNotMatch(await p5.textContent('.cn-grid tr[data-i="0"]'),/مستني موافقة/);
    // «حفظ و خروج» (F10): الصنف بيروح لموافقة المشرف على طول
    await p5.keyboard.press('F10');
    await cm5(/^اتبعت «FAKEDRINE 10 TAB» لموافقة المشرف$/);
    assert.deepEqual(db.counts.at(-1).rows,[{item_id:206,location_id:1,units:19,months:[{month:'2026-11',units:0},{month:'2027-05',units:17},{month:'2028-01',units:2}]}]);
    assert.match(await p5.textContent('.cn-grid tr[data-i="0"]'),/مستني موافقة/,'بعد الإرسال: عليه علامة');
    await s5('agza-count-deferred-1366');
    await c5.close();
    // المالك: «فيه … تعديل جرد مستني موافقتك» في الجرد ← «تعديل المخزون ← تعديلات تحتاج موافقة المشرف»
    db.pending=[{id:11,item_id:206,name:'FAKEDRINE 10 TAB',parts:3,price:30,location_id:1,store:'المخزن الرئيسي',op:'جرد المخزون',units:16,before:20,now:18,months:null,stale:false,apply:14,by:'صيدلي',at:'2026/12/11 13:05'},
      {id:12,item_id:207,name:'MOCKAZOLE 20 CAP',parts:1,price:12.5,location_id:1,store:'المخزن الرئيسي',op:'جرد المخزون',units:3,before:3,now:2,months:[{month:'2031-01',units:3}],stale:true,apply:3,by:'كاشير',at:'2026/12/11 13:20'}];
    const c6=await newCtx(),p6=front(await c6.newPage());p6.on('pageerror',e=>errs.push(e.message));
    const s6=helpers(p6).shot,am6=re=>p6.waitForFunction(s=>new RegExp(s).test((document.querySelector('#ajMsg')||{}).textContent||''),re.source);
    const perr=re=>p6.waitForFunction(s=>new RegExp(s).test((document.querySelector('.sa-pop[data-name="pending"] .sa-err')||{}).textContent||''),re.source);
    await login(p6,'taher','test-pass-1');
    await p6.keyboard.press('Control+KeyU');await p6.waitForSelector('.cn-defer [data-act="pending"]');
    assert.match(await p6.textContent('.cn-defer'),/^فيه 2 تعديل جرد مستني موافقتك/);
    await p6.click('.cn-defer [data-act="pending"]');
    await p6.waitForSelector('.sa-pop[data-name="pending"] tbody tr');
    assert.equal(await p6.textContent('.sa-pop[data-name="pending"] .sa-popbar b'),'تعديلات للأصناف تحتاج لموافقة مشرف');
    assert.equal((await p6.textContent('.aj [data-act="pending"]')).replace(/\s+/g,' ').trim(),'تعديلات تحتاج موافقة المشرف (2)');
    assert.deepEqual(await p6.$$eval('.aj-pn-grid th',t=>t.map(x=>x.textContent)),['☐','المخزن','العملية','الكود','اسم الصنف','الكمية قبل','الكمية بعد','الفرق','الرصيد دلوقتي','هتبقى','بواسطة','الوقت']);
    assert.equal(await p6.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),w=r('.ag-win[data-kind="adjust"]'),p=r('.aj-pnpop'),g=document.querySelector('.aj-pn-grid');return p.left>=w.left&&p.right<=w.right&&g.scrollWidth<=g.clientWidth+1}),true,'الشباك جوه شاشته ومفيش عمود مقصوص');
    const prow=()=>p6.$$eval('.aj-pn-grid tbody tr',t=>t.map(r=>[...r.cells].slice(1).map(c=>c.textContent.trim())));
    assert.deepEqual(await prow(),[
      ['المخزن الرئيسي','جرد المخزون','206','FAKEDRINE 10 TAB','6 : 2','5 : 1','-1 : 1','6 : 0','4 : 2','صيدلي','2026/12/11 13:05'],
      ['المخزن الرئيسي','جرد المخزون (بالتواريخ)','207','MOCKAZOLE 20 CAP','3','3','0','2','اتغير','كاشير','2026/12/11 13:20']],'«هتبقى» = 16 + (18 − 20) = 14 = 4 : 2');
    await s6('agza-pending-1366');
    // «حفظ» من غير اختيار، والجرد بالتواريخ اللي اتغير رصيده مايتوافقش عليه
    await p6.keyboard.press('F10');await perr(/^لم يتم اختيار اى صنف$/);
    await p6.keyboard.press('Space');await p6.keyboard.press('ArrowDown');await p6.keyboard.press('Space');
    assert.deepEqual(await p6.$$eval('.aj-pn-grid [data-pick]',t=>t.map(x=>x.checked)),[true,true]);
    await p6.keyboard.press('F10');await perr(/«MOCKAZOLE 20 CAP» رصيده اتغير من وقت الجرد/);
    await p6.keyboard.press('Space');
    await p6.keyboard.press('F10');await p6.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await p6.textContent('.sa-pop[data-name="ask"] .sa-qtext'),'موافقة على تعديل 1 صنف؟ المخزون هيتعدل دلوقتي');
    await p6.keyboard.press('Enter');
    await p6.waitForFunction(()=>/اتعدل 1 صنف \(CNT-9\)/.test((document.querySelector('.aj-pn-msg')||{}).textContent||''));
    assert.deepEqual(db.approves.map(a=>a.ids),[[11]]);assert.match(db.approves[0].client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal((await prow()).length,1);
    assert.equal((await p6.textContent('.aj [data-act="pending"]')).replace(/\s+/g,' ').trim(),'تعديلات تحتاج موافقة المشرف (1)');
    // «الكل» ← «حذف» ← «متأكد من حذف هذه العملية؟»: القايمة فضيت والشباك اتقفل
    await p6.click('.sa-pop[data-name="pending"] [data-all]');await p6.click('.sa-pop[data-name="pending"] [data-del]');
    await p6.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await p6.textContent('.sa-pop[data-name="ask"] .sa-qtext'),'متأكد من حذف هذه العملية؟');
    await p6.keyboard.press('KeyY');
    await p6.waitForSelector('.sa-pop[data-name="pending"]',{state:'detached'});
    assert.deepEqual(db.deletes,[[12]]);
    await am6(/^اتشال 1 تعديل من غير ما المخزون يتغير — لا توجد اصناف تحتاج الى موافقة مشرف$/);
    assert.equal((await p6.textContent('.aj [data-act="pending"]')).replace(/\s+/g,' ').trim(),'تعديلات تحتاج موافقة المشرف');
    await p6.click('.aj [data-act="pending"]');await am6(/^لا توجد اصناف تحتاج الى موافقة مشرف$/);
    await c6.close();
    db.deferred=false;db.sheet.forEach(r=>{delete r.pending});
    db.pending=[{id:13,item_id:206,name:'FAKEDRINE 10 TAB',parts:3,price:30,location_id:1,store:'المخزن الرئيسي',op:'جرد المخزون',units:16,before:20,now:20,months:null,stale:false,apply:16,by:'صيدلي',at:'2026/12/11 13:05'}];

    // ================= الموبايل (412): مفيش سحب للصفحة بالعرض، وخانة الكتابة باينة
    const c4=await newCtx(412,860),pm=front(await c4.newPage());pm.on('pageerror',e=>errs.push(e.message));
    const m=helpers(pm);
    await pm.addInitScript(()=>{window.print=()=>{}});
    await login(pm,'taher','test-pass-1');
    const fits=async what=>{const r=await pm.evaluate(()=>{const a=document.activeElement.getBoundingClientRect();
      return {page:document.documentElement.scrollWidth-window.innerWidth,seen:!(document.activeElement.matches('input'))||(a.left>=0&&a.right<=window.innerWidth)}});
      assert.ok(r.page<=1,what+': مفيش سحب للصفحة بالعرض ('+r.page+')');assert.ok(r.seen,what+': خانة الكتابة باينة')};
    await pm.keyboard.press('Shift+F12');await pm.waitForSelector('.tr');
    await pm.click('[data-act="new"]');await m.pop('store');await pm.keyboard.press('Enter');
    await pm.waitForFunction(()=>(document.querySelector('.sa-pop .sa-popbar b')||{}).textContent==='المخزن المنقول اليه');
    await pm.keyboard.press('Enter');await m.step('code');
    await pm.keyboard.type('201');await pm.keyboard.press('Enter');await m.pop('expiry');
    await fits('اختيار الصلاحية');await m.shot('agza-transfer-expiry-412');
    await pm.keyboard.press('Enter');await m.step('qty');
    await fits('التحويل');
    const inner=await pm.evaluate(()=>{const g=document.querySelector('.tr-grid');return g.scrollWidth-g.clientWidth});
    assert.ok(inner<=1,'جدول التحويل من غير سحب بالعرض: '+inner);
    await m.shot('agza-transfer-412');
    // «رواكد» على الموبايل: الشباك جوه الشاشة من غير سحب بالعرض
    await pm.keyboard.type('1');await pm.keyboard.press('Enter');await m.step('parts');await pm.keyboard.press('Enter');await pm.waitForSelector('.tr-grid tr[data-i="0"]');
    await m.step('code');await pm.keyboard.type('202');await pm.keyboard.press('Enter');await m.step('qty');await pm.keyboard.type('1');await pm.keyboard.press('Enter');
    await pm.waitForSelector('.tr-grid tr[data-i="1"]');
    await pm.click('[data-act="dead"]');await m.pop('dead');await pm.click('.sa-pop[data-name="dead"] [data-zero]');
    await pm.evaluate(()=>document.fonts.ready.then(()=>0));
    assert.ok(await pm.evaluate(()=>{const g=document.querySelector('.tr-dead'),p=document.querySelector('.sa-pop[data-name="dead"]').getBoundingClientRect();
      return g.scrollWidth-g.clientWidth<=1&&p.left>=0&&p.right<=window.innerWidth&&document.documentElement.scrollWidth<=window.innerWidth+1}),'«رواكد» جوه الشاشة على 412');
    await m.shot('agza-transfer-dead-412');
    await pm.keyboard.press('Escape');await m.noPop();
    await pm.keyboard.press('Control+KeyU');await pm.waitForSelector('#cnSince');
    await fits('الجرد Step 0');await m.shot('agza-count-step0-412');
    await pm.click('[data-act="next"]');await pm.waitForSelector('[data-cat]');
    await fits('الفئات');await m.shot('agza-count-cats-412');
    await pm.check('#cnAll');
    await pm.click('[data-act="next"]');await pm.waitForSelector('.cn-names tr[data-n]');
    await fits('أول صنف');
    await pm.click('[data-act="next"]');await pm.click('[data-act="next"]');await pm.waitForSelector('.cn-grid tr[data-i]');
    await fits('نتيجة الجرد');
    await pm.evaluate(()=>{document.body.getBoundingClientRect();return document.fonts.ready.then(()=>0)});   // الخط («ريدكس») يكون نزل قبل القياس: من غيره العرض بيتغيّر بعد ما الخط يوصل (وقعت على CI)
    const inner2=await pm.evaluate(()=>{const g=document.querySelector('.cn-grid');return g.scrollWidth-g.clientWidth});
    assert.ok(inner2<=1,'جدول الجرد من غير سحب بالعرض: '+inner2);
    await m.shot('agza-count-412');
    await pm.click('[data-act="apply"]');await pm.waitForSelector('.cn-mtab tbody tr[data-m]');
    await fits('جدول تعديل الكمية');
    assert.ok(await pm.evaluate(()=>{const p=document.querySelector('.sa-pop').getBoundingClientRect();return p.left>=0&&p.right<=window.innerWidth}),'الشباك جوه الشاشة');
    await m.shot('agza-count-months-412');
    await pm.keyboard.press('Escape');await pm.keyboard.press('Control+KeyB');await pm.waitForSelector('.aj [data-act="pending"]');
    await pm.click('.aj [data-act="pending"]');await pm.waitForSelector('.sa-pop[data-name="pending"] tbody tr');
    await fits('تعديلات تحتاج موافقة المشرف');
    assert.ok(await pm.evaluate(()=>{const p=document.querySelector('.sa-pop[data-name="pending"]').getBoundingClientRect();return p.left>=0&&p.right<=window.innerWidth}),'شباك الموافقة جوه الشاشة');
    await m.shot('agza-pending-412');
    await c4.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html stock transfer (Shift+F12) and stock count (Ctrl+U): stores, expiry pick, limits, memo, options, kept drafts, save/print, dead-stock button, from stores screen, wizard, count entry, [X], apply, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
