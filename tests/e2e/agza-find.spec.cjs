// «أجزا» (2026-12-26): «بحث عن صنف» الواحد (find.js) في باقي الشاشات: تعديل المخزون، التحويل، التبادل، العروض، عرض أسعار، الحجز، الجملة، عرض أسعار الجملة.
// نفس بحث البيع: السعر من / الى، الفئة، المورد، والمشي بالكيبورد. الدفتر (/rest/v1) مزيّف بأصناف مصنوعة. بحث البيع والمشتريات نفسه في اختباراتهم.
// AGZA_SHOTS=<فولدر> للصور، وAGZA_FIND=<شاشة> لشاشة واحدة.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),front=require('./agza-front.cjs');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[];
for(let i=0;i<230;i++)ITEMS.push({id:9000+i,name_en:'SAMPLE '+String(i).padStart(3,'0')+(i%2?' DROPS':' TAB'),price:40+(i%20),parts:i%3?1:2,qty:i%7?5:0,category:i%2?'DROPS':'TABLETS + CAPSULES',supplier:i%5?'مخزن تجربة':'شركة تجربة'});
ITEMS.push({id:9302,name_en:'SAMPLE HALF',price:12.5,parts:2,qty:5,category:'herbs drink',supplier:'مخزن تجربة'});
const BARS={'6229000009015':9013};
const full=q=>{const it=ITEMS.find(i=>i.id===Number(BARS[q]||q));if(!it)return null;const b=[{batch_id:it.id*10,expiry:'2029-06',qty:it.qty||3}];
  return {id:it.id,name_en:it.name_en,name_ar:'',price:it.price,public_price:it.price,pack_parts:it.parts,unit_name:'شريط',active:true,track_stock:true,has_expiry:true,variable_price:false,pass_through:false,onhand:it.qty,batches:b,offer:0,disc:0}};
function fakeBooks(){
  const db={got:[],lists:0,slow:0};   // got = كود الصنف اللي الشاشة طلبته من الدفتر (الاسم بيتسأل عنه الأول في التعديل والتحويل: مش محسوب)
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login')return body.username==='taher'&&body.password==='test-pass-1'?json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'}):json(401,{error:'غلط'});
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/v_item_list'){db.lists+=1;if(db.slow)await new Promise(r=>setTimeout(r,db.slow));
      const ts=[...(sp.get('and')||'').matchAll(/name_en\.ilike\.(\*?)([^,*]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()}));
      let rows=ITEMS.filter(i=>ts.every(({mid,t})=>mid?i.name_en.toLowerCase().includes(t):i.name_en.toLowerCase().startsWith(t)));
      for(const f of sp.getAll('public_price')){const [,op,v]=/^(eq|gte|lte)\.(.+)$/.exec(f);rows=rows.filter(i=>op==='eq'?i.price===Number(v):op==='gte'?i.price>=Number(v):i.price<=Number(v))}
      for(const k of ['category','supplier']){const v=sp.get(k);if(v)rows=rows.filter(i=>'eq.'+i[k]===v)}
      rows=rows.slice().sort((a,b)=>a.name_en.localeCompare(b.name_en)).slice(Number(sp.get('offset')||0)).slice(0,Number(sp.get('limit')||1000));
      return json(200,rows.map(i=>({id:i.id,name_en:i.name_en,name_ar:'',public_price:i.price,pack_parts:i.parts,unit_name:'شريط',onhand_units:i.qty,supplier:i.supplier,category:i.category})))}
    if(p==='/categories')return json(200,[{id:1,no:3,name_ar:'TABLETS + CAPSULES'},{id:2,no:84,name_ar:'DROPS'},{id:3,no:101,name_ar:'herbs drink'}]);
    if(p==='/suppliers')return json(200,[{id:1,legacy_id:77,name:'مخزن تجربة'},{id:2,legacy_id:78,name:'شركة تجربة'}]);
    if(p==='/rpc/adjust_item'||p==='/rpc/transfer_item'||p==='/rpc/pos_item'){if(/^\d+$/.test(body.q))db.got.push(String(body.q));return json(200,full(body.q))}
    if(p==='/rpc/wholesale_line'){db.got.push(String(body.p_q));return json(200,full(body.p_q))}
    if(p==='/rpc/store_list')return json(200,[{id:1,no:1,name:'المخزن الرئيسي',expired:false,default:true},{id:2,no:2,name:'مخزن تاني',expired:false,default:false}]);
    if(p==='/rpc/count_access')return json(200,{mode:'direct',deferred_on:false,pending:0});
    if(p==='/rpc/exchange_list')return json(200,[{id:1,name:'صيدلية تجربة',settled:false,settled_at:null,out_total:0,in_total:0,docs:0,last_at:null}]);
    if(p==='/rpc/offer_list')return json(200,[]);
    if(p==='/rpc/wholesale_setup')return json(200,{pay_methods:[{code:'credit',name:'آجل'}],reps:[],locations:[{id:1,name:'المخزن الرئيسي',default:true}],tax_pct:14,next_code:'5'});
    if(p==='/customers')return json(200,[{id:7,legacy_id:'70',name:'عميل جملة تجربة',phone:'',city:'',area:'',pricing_type:1}]);
    if(p==='/rpc/customer_card')return json(200,{id:7,code:'70',name:'عميل جملة تجربة',is_wholesale:true,pricing_type:1,pay_method:'credit',balance:0,credit_limit:0});
    if(['/items','/item_pics','/item_code_changes'].includes(p))return json(200,[]);
    if(/^\/rpc\/(my_access|gap_alert|cheques_due|backup_state)$/.test(p))return json(200,null);
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[],shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');

    const S='.sa-pop[data-name="find"]',P='.sa-pop[data-name="fpick"]';
    const k=async(...x)=>{for(const y of x)await page.keyboard.press(y)};
    const on=()=>page.evaluate(()=>{const a=document.activeElement;return a.getAttribute('data-open')||(a.hasAttribute('data-p1')?'p1':a.hasAttribute('data-p2')?'p2':a.hasAttribute('data-q')?'q':a.closest('.sa-pop[data-name="find"] .sa-line')&&a.tagName==='INPUT'?'name':a.tagName)});
    const walk=async(...w)=>{for(const [x,f] of w){await k(x);assert.equal(await on(),f,x+' ← '+f)}};
    const count=n=>page.waitForFunction(n=>{const w=document.querySelector('.sa-pop[data-name="find"]');return w&&w.querySelector('.sa-count').textContent==='عدد أصناف نتيجة البحث: '+n},n);
    const list=()=>page.$$eval(S+' .sa-list tbody tr[data-k]',t=>t.map(r=>[r.children[0].textContent,Number(r.children[2].textContent),r.classList.contains('on')]));
    const picks=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===n,n);
    const gone=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="find"]'));
    const got=async(id,n,why)=>{await gone();for(let i=0;i<40&&db.got.length<n;i++)await page.waitForTimeout(50);await page.waitForTimeout(80);assert.deepEqual([db.got[db.got.length-1],db.got.length],[id,n],why)};

    // كل شاشة: بتتفتح إزاي لحد خانة الكود
    const store=async()=>{await page.waitForSelector('.sa-pop[data-name="store"]');await k('Enter');await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="store"]'),null,{timeout:500}).catch(()=>{})};
    const whole=async()=>{await page.focus('.aj-in[data-step="code"]');
      // من غير عميل: Enter على الخانة الفاضية بيقول بس، ومع كود بيفتح «اختيار عميل»
      await k('Enter');await page.waitForFunction(()=>/يجب اختيار عميل أولا/.test(document.querySelector('.ag-win').textContent));assert.ok(!(await page.$('.sa-pop')));
      await page.keyboard.type('9005');await k('Enter');await page.waitForSelector('.sa-pop[data-name="cust"] tbody tr');await k('Enter');await page.waitForFunction(()=>!document.querySelector('.sa-pop')&&/عميل جملة/.test(document.querySelector('.ag-win').textContent+[...document.querySelectorAll('.ag-win input')].map(i=>i.value).join()))};
    const AJ='.aj-in[data-step="code"]';
    const SCREENS=[
      ['adjust','تعديل المخزون',AJ],
      ['stocktransfer','تحويل بضائع',AJ,async()=>{await page.waitForSelector('[data-act="new"]');await page.click('[data-act="new"]');await store();await store()}],
      ['exchange','تبادل البضائع',AJ,async()=>{await page.waitForSelector('.xc-rows tr[data-i]');await page.click('.xc [data-act="in"]')}],
      ['offers','عروض وتخفيضات','#ofItem',async()=>{await page.click('[data-act="new"]');await page.waitForSelector('#ofItem')}],
      ['quotes','عرض أسعار',AJ],['reserve','حجز بضائع',AJ],['wholesale','مبيعات الجملة',AJ,whole],['wsquote','عرض أسعار جملة',AJ,whole]];
    for(const [kind,name,cell,ready] of SCREENS){
      if(process.env.AGZA_FIND&&process.env.AGZA_FIND!==kind)continue;
      assert.ok(await page.evaluate(x=>AgzaApp.open(x),kind),name+': اتفتحت');
      if(ready)await ready();
      await page.waitForSelector(cell);
      // بعد ما الصنف ينزل: نرجع لخانة الكود فاضية، أو لو الشاشة بتسأل (العملية، الكمية) نلغي السؤال
      const clear=async()=>{for(let i=0;i<6;i++){if(await page.$('.sa-pop')){await k('Escape');await page.waitForTimeout(60);continue}
        if(await page.$(cell)&&!(await page.$('.aj-in:not([data-step="code"])')))break;await k('Escape');await page.waitForTimeout(60)}await page.waitForSelector(cell);await page.fill(cell,'');await page.focus(cell)};
      const open=async()=>{await clear();await k('Enter');await page.waitForSelector(S);assert.equal(await on(),'name',name+': المؤشر في الاسم')};
      // Enter والخانة فاضية = البحث، وبعده ↓ ↑ وTab وF4 على الخانات بترتيب فارما فلاي
      await open();
      await walk(['ArrowDown','p1'],['ArrowDown','p2'],['ArrowDown','cat'],['ArrowDown','sup'],['ArrowUp','cat'],['ArrowUp','p2'],['ArrowUp','p1'],['ArrowUp','name'],['F4','p1'],['Tab','p2'],['Tab','cat'],['Tab','sup']);
      // السعر لوحده بالظبط، ومع «الى» من كذا لكذا
      await k('F4');await page.keyboard.type('45');await count('12');assert.deepEqual([...new Set((await list()).map(r=>r[1]))],[45],name+': السعر لوحده');
      await walk(['ArrowDown','p2']);await page.keyboard.type('50');await count('71');assert.deepEqual([...new Set((await list()).map(r=>r[1]))].sort(),[45,46,47,48,49,50],name+': من 45 لـ50');
      // الفئة بحرف على «..»، وEsc بيقفل القايمة بس، والمورد بالأسهم
      await walk(['ArrowDown','cat']);await k('Enter');await page.waitForSelector(P);await k('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="fpick"]'));assert.equal(await on(),'cat',name+': Esc بيقفل القايمة بس');assert.ok(await page.$(S));
      await page.keyboard.type('dr');await page.waitForSelector(P);await picks(2);await k('Enter');assert.equal(await on(),'sup',name+': بعد الفئة على المورد');await count('36');
      await k('Enter');await picks(3);await k('ArrowDown','ArrowDown');
      if(shots)await page.screenshot({path:path.join(shots,'find-'+kind+'-pick.png')});
      await k('Enter');await count('12');await page.waitForSelector(S+' tbody tr.on');
      let l=await list();assert.equal(l.findIndex(r=>r[2]),0,name+': أول صنف متعلّم');
      if(shots)await page.screenshot({path:path.join(shots,'find-'+kind+'-1366.png')});
      // الموبايل: «اختيار» باين ومفيش حاجة مغطياه (أسماء الشاشات المفتوحة تحت)
      if(shots||kind==='exchange'){await page.setViewportSize({width:412,height:860});await page.waitForTimeout(150);
        assert.ok(await page.evaluate(()=>{const b=document.querySelector('.sa-pop[data-name="find"] [data-pick]');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('[data-pick]')}),name+': زرار اختيار مش متغطي على الموبايل');
        if(shots)await page.screenshot({path:path.join(shots,'find-'+kind+'-412.png')});await page.setViewportSize({width:1366,height:768});await page.waitForTimeout(150)}
      // ↑ من أول صنف بيرجع للخانات، وEnter يدخل تاني وياخد الصنف: الشاشة بتطلبه بكوده مرة واحدة
      await k('ArrowUp');assert.equal((await list()).filter(r=>r[2]).length,0);await k('Enter','ArrowDown');l=await list();assert.ok(l[1][2]);
      let n=db.got.length+1;await k('Enter');if(kind!=='offers')await k('Enter');await got(l[1][0],n,name+': الصنف المختار نزل مرة واحدة');
      // الاسم في خانة الكود + Enter: اللي بيبدأ بيه، وأول صنف متعلّم. وصنف واحد بينزل لوحده
      await clear();await page.fill(cell,'sample 00');await k('Enter');await count('12');assert.equal(await page.$$eval(S+' tbody tr.on',t=>t.length),1);
      await page.click(S+' [data-close].it-btn');await gone();
      await clear();n=db.got.length+1;await page.fill(cell,'sample half');await k('Enter');await got('9302',n,name+': صنف واحد بالاسم بينزل لوحده');
      // «وسط الاسم» [F3]، وEnter على «خروج» بيقفل
      await open();await page.keyboard.type('half');await page.waitForFunction(()=>/: 0$/.test(document.querySelector('.sa-pop[data-name="find"] .sa-count').textContent));await k('F3');await count('1');
      await page.focus(S+' [data-close].it-btn');await k('Enter');await gone();
      // الباركود: اتكتب في خانة السعر أو في الاسم، والماوس دوستين، و«اختيار»
      await open();await k('F4');await page.keyboard.type('6229000009015');n=db.got.length+1;await k('Enter');await got('6229000009015',n,name+': باركود في خانة السعر');
      await open();await page.keyboard.type('9007');n=db.got.length+1;await k('Enter');await got('9007',n,name+': كود في خانة الاسم');
      // ملصق العلبة في شباك البحث: الرقم كامل، وبعده رقم الملصق، وبعده كود الصنف
      await open();await page.keyboard.type('1090070729');n=db.got.length+3;await k('Enter');await got('9007',n,name+': ملصق العلبة');assert.deepEqual(db.got.slice(-3),['1090070729','109007','9007'],name);
      await open();await k('F4');await page.keyboard.type('12,5');await count('1');n=db.got.length+1;await page.dblclick(S+' tbody tr[data-k="0"]');await got('9302',n,name+': دوستين بالماوس');
      await open();await k('F4');await page.keyboard.type('12.5');await count('1');n=db.got.length+1;await page.click(S+' [data-pick]');await got('9302',n,name+': زرار اختيار');
      // القايمة الطويلة بتكمّل وهو نازل، وEsc بيقفل البحث والشاشة فاضلة
      await open();await k('ArrowDown','ArrowDown','ArrowDown');await page.keyboard.type('drops');await picks(1);await k('Enter');await count('100+');await k('PageDown');for(let i=0;i<14;i++){await k('PageDown');await page.waitForTimeout(30)}await count('115');
      await k('Escape');await gone();assert.ok(await page.$(cell),name+': الشاشة فاضلة');
      // Enter ورا Enter على طول بيفتح البحث (كلامه 26-12: كده بينزّل الصنف اللي بعده بالاسم)، والمفتاح المدوس مش دوسة جديدة
      await clear();await k('Enter');await page.waitForSelector(S);await k('Escape');await gone();await page.focus(cell);await k('Enter');await page.waitForSelector(S);await k('Escape');await gone();
      await page.focus(cell);await page.evaluate(c=>document.querySelector(c).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',repeat:true,bubbles:true,cancelable:true})),cell);await page.waitForTimeout(120);assert.ok(!(await page.$(S)),name+': Enter مدوس');
      // رقم مش متسجل: كلمة، مش بحث
      await clear();await page.fill(cell,'9999999');await k('Enter');await page.waitForFunction(()=>/مفيش صنف بالكود أو الباركود ده/.test(document.querySelector('.ag-win').textContent));assert.ok(!(await page.$(S)));
      // «اختيار» وفيه اسم جديد لسه بيتدوّر عليه: ياخد الجديد مش القديم. وF3 وF10 في القايمة مايروحوش للمتصفح
      await open();await page.keyboard.type('sample half');await count('1');n=db.got.length+1;
      await page.evaluate(()=>{const w=document.querySelector('.sa-pop[data-name="find"]'),i=w.querySelector('.sa-line input');i.value='sample 001';i.dispatchEvent(new Event('input',{bubbles:true}));w.querySelector('[data-pick]').click()});await got('9001',n,name+': اختيار بعد اسم جديد');
      // وصنف اتعلّم بالماوس بعد الكتابة: هو اللي ينزل، حتى لو البحث الجديد لسه مارجعش
      await open();await page.keyboard.type('sample 00');await count('12');n=db.got.length+1;db.slow=3000;   // أطول من اللاب وهو زحمة: البحث الجديد لازم يفضل مارجعش
      await page.evaluate(()=>{const w=document.querySelector('.sa-pop[data-name="find"]'),i=w.querySelector('.sa-line input');i.value='sample half';i.dispatchEvent(new Event('input',{bubbles:true}))});await page.waitForTimeout(260);
      await page.click(S+' tbody tr[data-k="3"]');await page.click(S+' [data-pick]');db.slow=0;await got('9003',n,name+': الصنف المتعلّم هو اللي نزل');
      await open();await walk(['F4','p1'],['ArrowDown','p2'],['ArrowDown','cat']);await k('Enter');await page.waitForSelector(P);
      await page.evaluate(()=>{window.__f=[];if(!window.__on){window.__on=1;window.addEventListener('keydown',e=>{window.__f.push(e)},true)}});await k('F3','F10');assert.deepEqual(await page.evaluate(()=>window.__f.map(e=>e.defaultPrevented)),[true,true],name+': F3 وF10 في القايمة');
      await k('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="fpick"]'));await k('Escape');await gone();
      await clear();
      // طريقته: كل الأصناف بالاسم ورا بعض. الاسم، Enter، الكمية، وEnter على الخانة الفاضية يفتح البحث للي بعده من غير وقفة
      if(kind==='quotes'||kind==='wholesale'){
        for(const [nm,id] of [['sample half','9302'],['sample 001','9001'],['sample 002','9002']]){
          await k('Enter');await page.waitForSelector(S);n=db.got.length+1;await page.keyboard.type(nm);await k('Enter');await got(id,n,name+': '+nm);
          await page.waitForSelector('.aj-in:not([data-step="code"])');await page.keyboard.type('1');
          for(let i=0;i<5&&!(await page.$(cell));i++)await k('Enter')}
        await k('Enter');await page.waitForSelector(S);await k('Escape');await gone();
        const said=await page.textContent('.ag-win');for(const x of ['SAMPLE HALF','SAMPLE 001 DROPS','SAMPLE 002 TAB'])assert.ok(said.includes(x),name+': '+x+' نزل بالاسم')}
      console.log('ok   '+kind);
    }
    assert.deepEqual(errs,[],'أخطاء في الصفحة');
    console.log('PASS: agza item search (price range, category, supplier, keyboard) on the stock, transfer, exchange, offers, quotes, reservation and wholesale screens');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
