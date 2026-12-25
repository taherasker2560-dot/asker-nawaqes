// «أجزا» (2026-12-11): «توصيل طلبات» من شاشة البيع (H) زي فارما فلاي frmPOSHD: «بحث عن حساب» (جزء من الأسم + رقم التليفون)، خصم كارت العميل،
// «مندوب توصيل الطلبات» (في الخدمة / الكل)، «المبلغ المتوقع دفعه» و«النقد المنصرف كباقى» وأزرار المبالغ، «حساب جديد» (F6)، والإيصال بالعنوان والمندوب؛
// و«مبيعات توصيل لم تسلم» (Ctrl+E): الطلب بعنوانه وأصنافه، «تغيير مندوب التوصيل» (F7)، «اتمام التوصيل» (Enter)، و«واللي اتسلم آخر 7 أيام».
// الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',price:100,onhand:9,batches:[{batch_id:71,expiry:'2028-04-30',qty:9}]}],
    customers:[
      {id:21,legacy_id:'2101',name:'عميل توصيل أول',phone:'201001110001',other_phones:[],active:true,is_delivery:true,title:'أستاذ',building:'12',street:'شارع التجربة',floor:'3',flat:'5',area:'حي أول',address:'جنب المدرسة',discount_pct:5},
      {id:22,legacy_id:'2102',name:'عميلة توصيل تانية',phone:'201002220002',other_phones:['201002229999'],active:true,is_delivery:true,title:null,building:null,street:'شارع تاني',floor:null,flat:null,area:null,address:null,discount_pct:0}],
    // الجمعة 12 الضهر: مندوب الجمعة عطلته، ومندوب الليل لسه، ومندوب السبت لوحده في الخدمة
    boys:[{id:1,no:701,name:'مندوب الجمعة',start_time:'09:00:00',work_hours:8,weekly_off:'جمعة',phones:['01011110000']},
      {id:2,no:702,name:'مندوب السبت',start_time:'09:00:00',work_hours:8,weekly_off:'السبت',phones:['01022220000']},
      {id:3,no:703,name:'مندوب الليل',start_time:'20:00:00',work_hours:8,weekly_off:null,phones:[]}],
    sales:[],posted:[],done:[],changes:[],saved:[],calls:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  const boy=id=>db.boys.find(b=>b.id===Number(id));
  const tel=t=>t?'0'+String(t).slice(2):null;
  const addr=c=>[[c.building,c.street].filter(Boolean).join(' '),c.floor?'الدور '+c.floor:'',c.flat?'شقة '+c.flat:'',c.area].filter(Boolean).join(' · ')||null;
  const row=s=>{const c=cust(s.customer_id),b=boy(s.boy_id);return {id:s.id,no:s.no,at:s.at,subtotal:s.subtotal,discount:s.discount,total:s.total,expected:s.expected,change_out:s.change_out,
    delivered_at:s.delivered_at,note:s.note||null,customer_id:c.id,customer:c.name,title:c.title,phone:tel(c.phone),address:addr(c),more:c.address,boy_id:b.id,boy:b.name,by:'م. طاهر'}};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(req.method()+' '+p);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:10,hd_max_discount:5,pay_methods:[],coupons:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(['/rpc/my_access','/rpc/gap_alert','/rpc/cheques_due','/rpc/backup_state'].includes(p))return json(200,null);
    if(p==='/rpc/pos_item'){const it=item(String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/v_customer_pick'){
      assert.equal(sp.get('is_delivery'),'eq.true','شباك التوصيل بيجيب عملاء التوصيل بس');
      assert.match(sp.get('select'),/title,building,street,floor,flat,area,address,other_phones/,'وعناوينهم');
      return json(200,db.customers.filter(c=>c.active).map(c=>Object.assign({},c,{credit_limit:0,balance:0,max_ticket:0,has_subs:false,inst_late:0})))}
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);let c=x.id?cust(x.id):null;
      if(!c){c={id:30+db.saved.length,legacy_id:null,active:true,is_delivery:true,other_phones:[],discount_pct:0};db.customers.push(c)}
      Object.assign(c,{name:x.name,phone:x.phones[0]?'20'+x.phones[0].slice(1):null,title:x.title||null,building:x.building||null,street:x.street||null,floor:x.floor||null,flat:x.flat||null,
        area:x.area||null,address:x.address||null});
      return json(200,{id:c.id,name:x.name,warn:null})}
    if(p==='/rpc/delivery_boys')return json(200,db.boys.map(b=>Object.assign({},b,{out:db.sales.filter(s=>s.boy_id===b.id&&!s.delivered_at).length})));
    // الحفظ بقواعد الدفتر (ph.post_sale «توصيل طلبات»)
    if(p==='/rpc/post_sale'){const s=body.p;
      if(s.open_kind!=='delivery')return json(400,{message:'المفروض بيعة توصيل هنا'});
      if(!s.customer_id)return json(400,{message:'يجب اختيار عميل أولا'});
      if(!boy(s.delivery_boy_id))return json(400,{message:'اختار مندوب التوصيل'});
      if((s.payments||[]).length)return json(400,{message:'مفيش دفع دلوقتي'});
      const sub=s.lines.reduce((a,l)=>a+(l.packs||0)*Math.round(item(l.item_id).price*100),0),total=sub-Math.round((s.discount||0)*100),exp=Math.round(Number(s.expected)*100);
      if(!(exp>=total))return json(400,{message:'المبلغ المتوقع دفعه يجب ان يكون اكبر من او يساوي الاجمالي'});
      db.posted.push(s);
      const id=db.sales.length+1,no='S-2031-'+String(id).padStart(6,'0');
      db.sales.push({id,no,at:'2031-01-15T11:05:00+02:00',customer_id:s.customer_id,boy_id:s.delivery_boy_id,subtotal:sub/100,discount:s.discount||0,total:total/100,expected:exp/100,
        change_out:(exp-total)/100,delivered_at:null,note:s.note,lines:s.lines.map(l=>({item_id:l.item_id,name:item(l.item_id).name_en,parts:1,unit:'علبة',qty:l.packs,total:l.packs*item(l.item_id).price,expiry:'2028-04-30'}))});
      return json(200,{sale_id:id,no,total:total/100,paid:0,on_credit:0,unpaid:total/100,expected:exp/100,change_out:(exp-total)/100,boy:boy(s.delivery_boy_id).name,repeat:false})}
    if(p==='/rpc/delivery_list'&&db.slow)await new Promise(r=>setTimeout(r,db.slow));
    if(p==='/rpc/delivery_list'){const all=!!(body.p&&body.p.all);return json(200,db.sales.filter(s=>all||!s.delivered_at).sort((a,b)=>b.id-a.id).map(row))}
    if(p==='/rpc/delivery_detail'){const s=db.sales.find(x=>x.id===body.p_id),c=cust(s.customer_id);
      return json(200,Object.assign(row(s),{phones:[c.phone].concat(c.other_phones).filter(Boolean).map(tel),lines:s.lines}))}
    if(p==='/rpc/delivery_done'){const f=body.p,s=db.sales.find(x=>x.id===f.sale_id);db.done.push(f);
      if(s.delivered_at)return json(400,{message:'الطلب ده اتسلم قبل كده'});
      s.delivered_at='2031-01-15T12:30:00+02:00';
      return json(200,{sale_id:s.id,no:s.no,total:s.total,expected:s.expected,change_out:s.change_out,boy:boy(s.boy_id).name,repeat:false})}
    if(p==='/rpc/delivery_change'){const f=body.p,s=db.sales.find(x=>x.id===f.sale_id);db.changes.push(f);
      if(f.boy_id)s.boy_id=f.boy_id;if(f.customer_id)s.customer_id=f.customer_id;
      return json(200,{id:s.id,no:s.no,customer_id:s.customer_id,customer:cust(s.customer_id).name,boy_id:s.boy_id,boy:boy(s.boy_id).name})}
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
      await c.clock.setFixedTime(new Date('2026-12-11T12:00:00+02:00'));
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const rcText=page=>page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.textContent.replace(/\s+/g,''):''});
    const fits=async(page,what)=>{const w=await page.evaluate(()=>{const el=[...document.querySelectorAll('.sa-shade')].pop()||document.documentElement;
      return Math.max(document.documentElement.scrollWidth-window.innerWidth,el===document.documentElement?0:el.scrollWidth-el.clientWidth)});assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};
    const P='.sa-pop[data-name="hd"]';
    const addItem=async page=>{await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
      await page.keyboard.type('301');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='100.00')};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) H: «مبيعات توصيل للمنازل»، والمندوب اللي في الخدمة لوحده بيتختار
    await addItem(page);
    assert.ok((await page.textContent('.ag-win [data-key="H"]')).includes('توصيل طلبات'),'زرار H في صف الأزرار');
    await page.keyboard.press('KeyH');await page.waitForSelector(P);
    assert.equal(await page.textContent(P+' .sa-popbar b'),'مبيعات توصيل للمنازل');
    await page.waitForSelector(P+' .sa-boy');
    assert.deepEqual(await page.$$eval(P+' .sa-boy b',b=>b.map(x=>x.textContent)),['مندوب السبت'],'في الخدمة بس');
    assert.equal(await page.getAttribute(P+' .sa-boy','class'),'sa-boy on','مندوب واحد في الخدمة = متختار');
    await page.click(P+' [data-scope="all"]');
    assert.deepEqual(await page.$$eval(P+' .sa-boy b',b=>b.map(x=>x.textContent)),['مندوب الجمعة','مندوب السبت','مندوب الليل'],'«الكل»');
    await page.click(P+' [data-scope="duty"]');

    // 2) «بحث عن حساب»: جزء من الاسم، والرقم التاني للعميل؛ العنوان قدام الاسم وخصم كارته بيتحط لوحده
    await page.focus(P+' [data-hq]');await page.keyboard.type('تانية');
    await page.waitForFunction(p=>document.querySelectorAll(p+' .sa-hdhits button').length===1,P);
    await page.fill(P+' [data-hq]','');await page.fill(P+' [data-ht]','01002229999');
    await page.waitForFunction(p=>/عميلة توصيل تانية/.test(document.querySelector(p+' .sa-hdhits').textContent),P);
    await page.fill(P+' [data-ht]','');await page.fill(P+' [data-hq]','توصيل أول');
    await page.waitForFunction(p=>document.querySelectorAll(p+' .sa-hdhits button').length===1,P);
    assert.match(await page.textContent(P+' .sa-hdhits button'),/12 شارع التجربة · الدور 3 · شقة 5 · حي أول/);
    await page.keyboard.press('Enter');
    await page.waitForFunction(p=>document.querySelector(p+' [data-hdc]').classList.contains('on'),P);
    const card=await page.textContent(P+' [data-hdc]');
    assert.match(card,/أستاذ عميل توصيل أول/);assert.match(card,/جنب المدرسة/);assert.match(card,/01001110001/);assert.match(card,/خصم العميل 5%/);
    assert.equal(await page.textContent(P+' [data-v]'),'95.00','خصم الكارت 5%');
    assert.equal(await page.inputValue(P+' [data-exp]'),'95.00','المتوقع ماشي مع الإجمالي');
    assert.equal(await page.textContent(P+' [data-co]'),'0.00');
    assert.deepEqual(await page.$$eval(P+' [data-cash] b',b=>b.map(x=>x.textContent)),['95.00','100.00','200.00','500.00'],'أزرار المبالغ');
    await page.click(P+' [data-cash="10000"]');
    assert.equal(await page.inputValue(P+' [data-exp]'),'100.00');assert.equal(await page.textContent(P+' [data-co]'),'5.00','الفكة اللي هتطلع مع المندوب');
    await page.fill(P+' [data-exp]','90');
    assert.equal(await page.getAttribute(P+' [data-co]','class').then(c=>/short/.test(c)),true,'المتوقع أقل: بلون');
    await page.click(P+' [data-ok]');
    await page.waitForFunction(p=>/المبلغ المتوقع دفعه يجب ان يكون اكبر من او يساوي الاجمالي/.test(document.querySelector(p+' .sa-err').textContent),P);
    await page.fill(P+' [data-exp]','100');
    if(shots)await page.screenshot({path:path.join(shots,'agza-hdsale-1366.png')});
    await fits(page,'شباك التوصيل 1366');
    await page.click(P+' [data-ok]');await page.waitForSelector(P,{state:'detached'});
    await page.waitForFunction(()=>/مع المندوب مندوب السبت/.test(document.querySelector('.sa-msg').textContent));
    const sv=db.posted.at(-1);
    assert.deepEqual({k:sv.open_kind,c:sv.customer_id,b:sv.delivery_boy_id,e:sv.expected,d:sv.discount,pay:sv.payments},{k:'delivery',c:21,b:2,e:'100.00',d:5,pay:[]});
    // الإيصال بيتطبع دايمًا: العنوان والتليفون والمندوب، والمدفوع = المتوقع والباقى = الفكة. الكلمة «توصيل» مابتتطبعش للعميل
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&f.contentDocument&&/المندوب/.test(f.contentDocument.body.textContent)});
    const rc=await rcText(page);
    assert.ok(rc.includes('12شارعالتجربة·الدور3·شقة5·حيأول'),'العنوان على الإيصال');assert.ok(rc.includes('01001110001'));
    assert.ok(rc.includes('المندوبمندوبالسبت'));assert.ok(rc.includes('100.00')&&rc.includes('5.00'));
    assert.ok(rc.includes('مبيعاتنقدية'),'عنوان الإيصال «مبيعات نقدية»');assert.ok(!rc.replace(/عميلتوصيلأول/g,'').includes('توصيل'),'مفيش «توصيل» على إيصال العميل (غير اسمه)');
    assert.equal(await page.$$eval('.sa-rows tr',r=>r.length),0,'الفاتورة اتقفلت');

    // 3) «حساب جديد» (F6) من الشباك: الرقم اللي اتدور بيه بيتنقل، والعميل الجديد بيتختار
    await addItem(page);
    await page.keyboard.press('KeyH');await page.waitForSelector(P);
    await page.fill(P+' [data-ht]','01005550005');
    await page.waitForFunction(p=>/حساب جديد/.test(document.querySelector(p+' .sa-err').textContent),P);
    await page.keyboard.press('F6');await page.waitForSelector('.sa-pop[data-name="hdform"]');
    const F='.sa-pop[data-name="hdform"]';
    assert.equal(await page.inputValue(F+' [data-fp]'),'01005550005');
    await page.fill(F+' [data-fn]','عميل توصيل جديد');await page.fill(F+' [data-fb]','9');await page.fill(F+' [data-fs]','شارع جديد');
    await page.click(F+' [data-ok]');await page.waitForSelector(F,{state:'detached'});
    assert.deepEqual(db.saved.at(-1),{id:null,delivery:true,name:'عميل توصيل جديد',phones:['01005550005'],title:'',building:'9',street:'شارع جديد',area:'',floor:'',flat:'',address:'',cash_ok:true});
    await page.waitForFunction(p=>/عميل توصيل جديد/.test(document.querySelector(p+' [data-hdc]').textContent),P);
    assert.match(await page.textContent(P+' [data-hdc]'),/9 شارع جديد/);
    await page.keyboard.press('Escape');await page.waitForSelector(P,{state:'detached'});

    // 4) «مبيعات توصيل لم تسلم» (Ctrl+E): الطلب بعنوانه وأصنافه، F7 = «تغيير مندوب التوصيل»، Enter = «اتمام التوصيل»
    await page.keyboard.press('Control+KeyE');await page.waitForSelector('.ag-win[data-kind="undelivered"] .hdp-list tbody tr[data-k]');
    const W='.ag-win[data-kind="undelivered"]';
    const r1=await page.$$eval(W+' .hdp-list tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim())));
    assert.deepEqual(r1[0].slice(0,8),['S-2031-000001','15/01 11:05','95.00','5.00','أستاذ عميل توصيل أول','مندوب السبت','5.00','100.00']);
    assert.match(await page.textContent(W+' .hdp-where'),/12 شارع التجربة · الدور 3 · شقة 5 · حي أول/);
    await page.waitForFunction(w=>/DEMOTAB 10/.test(document.querySelector(w+' .hdp-lines').textContent),W);
    assert.match(await page.textContent(W+' .hdp-list tfoot'),/المتوقع 100\.00 · منه فكة خرجت 5\.00/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-undelivered-1366.png')});
    await page.keyboard.press('F7');await page.waitForSelector(W+' .sa-pop .sa-boy');
    assert.deepEqual(await page.$$eval(W+' .sa-pop .sa-boy b',b=>b.map(x=>x.textContent)),['مندوب الجمعة','مندوب الليل'],'المندوبين التانيين');
    await page.click(W+' .sa-pop .sa-boy:has-text("مندوب الليل")');
    await page.waitForFunction(w=>/الفاتورة S-2031-000001 بقت مع «مندوب الليل»/.test(document.querySelector(w+' #hdMsg').textContent),W);
    assert.deepEqual(db.changes.at(-1),{sale_id:1,boy_id:3});
    await page.waitForFunction(w=>/مندوب الليل/.test(document.querySelector(w+' .hdp-list tbody tr.on').textContent),W);
    await page.keyboard.press('Enter');await page.waitForSelector(W+' .sa-pop [data-ok]');
    assert.match(await page.textContent(W+' .sa-pop'),/استلم من المندوب مندوب الليل/);
    assert.equal(await page.textContent(W+' .sa-pop .up-big'),'100.00');
    // رقم الطلب كان في البحث: بيتشال أول ما التسليم يتسجل، واللي بعده بيتكتب لوحده والقايمة لسه جاية (2026-12-25)
    await page.evaluate(w=>{document.querySelector(w+' #hdFind').value='S-2031-000001'},W);db.slow=400;await page.keyboard.press('Enter');
    await page.waitForFunction(w=>/اتسجل: اتمام التوصيل · فاتورة S-2031-000001/.test(document.querySelector(w+' #hdMsg').textContent),W);
    await page.click(W+' #hdFind');await page.keyboard.type('S-2031-000009');await page.waitForTimeout(600);
    assert.deepEqual(await page.evaluate(w=>[document.activeElement.id,document.querySelector(w+' #hdFind').value],W),['hdFind','S-2031-000009']);db.slow=0;await page.fill(W+' #hdFind','');
    assert.equal(db.done.length,1);assert.match(db.done[0].client_uuid,/^[0-9a-f-]{36}$/);
    await page.waitForFunction(w=>/لا توجد طلبات غير منتهية/.test(document.querySelector(w+' .hdp-list tbody').textContent),W);
    await page.check(W+' #hdAll');
    await page.waitForFunction(w=>/اتسلم 12:30/.test(document.querySelector(w+' .hdp-list tbody').textContent),W);
    assert.equal(await page.isDisabled(W+' [data-act="done"]'),true,'اللي اتسلم مايتسلمش تاني');

    // 5) عرض 412: الشباك عمود واحد من غير سكرول بالعرض
    const c2=await newCtx(412,860),pg=await c2.newPage();pg.on('pageerror',e=>errs.push(e.message));
    await login(pg,'taher','test-pass-1');
    await addItem(pg);await pg.keyboard.press('KeyH');await pg.waitForSelector(P+' .sa-boy');
    await pg.fill(P+' [data-hq]','تانية');await pg.waitForFunction(p=>document.querySelectorAll(p+' .sa-hdhits button').length===1,P);await pg.keyboard.press('Enter');
    await pg.waitForFunction(p=>document.querySelector(p+' [data-hdc]').classList.contains('on'),P);
    await fits(pg,'شباك التوصيل 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-hdsale-412.png'),fullPage:true});
    await pg.keyboard.press('Escape');await pg.waitForSelector(P,{state:'detached'});
    await pg.keyboard.press('Control+KeyE');await pg.waitForSelector('.ag-win[data-kind="undelivered"] .hdp-list');
    await fits(pg,'«مبيعات توصيل لم تسلم» 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-undelivered-412.png'),fullPage:true});
    await c2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('agza-hdsale ok');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
