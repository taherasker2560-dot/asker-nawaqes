// «أجزا» (2026-12-25): الاجمالي بيترفع مرة واحدة زي فاتورة البيع في عرض الأسعار والحجز و«دخول بضائع» وتبادل شاشة البيع والفاتورة الغير مرصدة.
// 3 شرايط من 3 علب بـ 100 (العلبة 3): كل سطر 33.35 لوحده، والاجمالي 100.00 مش 100.05. ومع «من غير تقريب» 100.05.
// الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const IDS=[701,702,703],BACK=704;   // 704 = علبة بـ 47.99 من غير صلاحية: المرتجع بتاعها 48.00
const item=id=>({id,name_en:'DEMO THIRD '+id,name_ar:'',pack_parts:3,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:100,variable_price:false,pass_through:false,track_stock:true,active:true,
  is_controlled:false,needs_rx:false,onhand:30,batches:[{batch_id:id,expiry:'2031-01-31',qty:30}],supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null});

const back=()=>Object.assign(item(BACK),{name_en:'DEMO ROUND BACK',pack_parts:1,sell_by_unit:false,price:47.99,has_expiry:false,batches:[{batch_id:BACK,expiry:null,qty:30}]});

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts()),errs=[];let step=0.05;const sent={};
  try{
    const handle=route=>{
      const req=route.request(),p=new URL(req.url()).pathname.replace(/^\/rest\/v1/,''),body=req.postData()?JSON.parse(req.postData()):null;
      const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(j)});
      if(p==='/rpc/login')return json(200,{token:'tok-1',name:'مالك تجربة',role:'owner'});
      if(p==='/rpc/shop_options')return json(200,{total_round:step,tasks_at_start:false});
      if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
      if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
      if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',cashier_name:'POS',lines:['','','','',''],after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:10,pay_methods:[],coupons:false,pin_in_sales:false,total_round:step});
      if(p==='/rpc/pos_item'||p==='/rpc/adjust_item')return json(200,Number(body.q)===BACK?back():IDS.includes(Number(body.q))?item(Number(body.q)):null);
      if(p==='/rpc/post_sale_return'){(sent.back=sent.back||[]).push(body.p);return json(200,{return_id:9,no:'SR-9',total:47.99-(body.p.discount||0),discount:body.p.discount||0,repeat:false})}
      if(p==='/rpc/exchange_list')return json(200,[{id:1,name:'صيدلية تجربة',settled:false,out_total:0,in_total:0,docs:0,last_at:null}]);
      if(/^\/rpc\/save_/.test(p)){sent[p]=body.p;return json(400,{message:'وقفة تجربة'})}
      return json(200,[]);
    };
    const open=async()=>{
      const c=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();return u.pathname.startsWith('/rest/v1/')?handle(r):r.continue()});
      const pg=await c.newPage();pg.on('pageerror',e=>errs.push(e.message));
      await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');await pg.fill('#loginUser','taher');await pg.fill('#loginPass','test-pass-1');
      await pg.click('#loginForm button[type=submit]');await pg.waitForSelector('#app:not(.hidden)');
      await pg.waitForFunction(()=>window.AgzaShop&&window.AgzaShop.total_round!=null);return {c,pg};
    };
    const menu=(pg,text,i)=>pg.evaluate(([t,m])=>{document.querySelector(`.ag-menu[data-menu="${m}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${m}"] .ag-item`)].filter(b=>b.textContent.includes(t)).sort((a,b)=>a.textContent.length-b.textContent.length)[0].click()},[text,i]);
    const type=async(pg,box,s,v)=>{const sel=`${box} .aj-in[data-step="${s}"]`;await pg.waitForSelector(sel);await pg.fill(sel,v);await pg.press(sel,'Enter')};
    const lasts=(pg,sel)=>pg.$$eval(sel,r=>r.map(x=>x.cells[x.cells.length-1].textContent.trim()));

    for(const [s,total] of [[0.05,'100.00'],[0,'100.05']]){
      step=s;const {c,pg}=await open();
      // عرض أسعار
      await menu(pg,'عرض أسعار',2);
      for(const id of IDS){await type(pg,'.qt','code',String(id));await type(pg,'.qt','qty','0');await type(pg,'.qt','parts','1')}
      await pg.waitForFunction(()=>document.querySelectorAll('.qt .qt-grid tbody tr[data-i]').length===3);
      assert.deepEqual(await lasts(pg,'.qt .qt-grid tbody tr[data-i]'),['33.35','33.35','33.35'],'السطر لوحده زي ما هو');
      assert.equal(await pg.textContent('.qt [data-s="sub"]'),total,'عرض أسعار: الاجمالي مرة واحدة');
      assert.equal(await pg.textContent('.qt [data-s="total"]'),total);
      // حجز بضائع من عميل: الباقي بعد العربون
      await menu(pg,'حجز بضائع من عميل',2);
      for(const id of IDS){await type(pg,'.rs','code',String(id));await type(pg,'.rs','qty','0');await type(pg,'.rs','parts','1')}
      await pg.waitForFunction(()=>document.querySelectorAll('.rs .qt-grid tbody tr[data-i]').length===3);
      await pg.fill('#rsDep','40');
      assert.equal(await pg.textContent('.rs [data-s="left"]'),s?'60.00':'60.05','الحجز: الباقي بعد العربون');
      // دخول بضائع (تبادل)
      await menu(pg,'عمليات تبادل البضائع',1);await pg.waitForSelector('.xc-rows tr[data-i]');await pg.click('.xc [data-act="in"]');
      for(const id of IDS){await type(pg,'.xc-entry','code',String(id));await type(pg,'.xc-entry','qty','0');await type(pg,'.xc-entry','parts','1');await type(pg,'.xc-entry','expiry','07/2031')}
      await pg.waitForFunction(()=>document.querySelectorAll('.xc-grid tbody tr[data-i]').length===3);
      assert.deepEqual(await lasts(pg,'.xc-grid tbody tr[data-i]'),['33.35','33.35','33.35']);
      assert.equal(await pg.textContent('.xc [data-s="total"]'),total,'دخول بضائع: الاجمالي مرة واحدة');
      await c.close();
    }
    // المعادلة نفسها: سعر مش على 5 قروش، علب كاملة، نص القرش، وقايمة فاضية
    step=0.05;const {c,pg}=await open();
    const calc=(rows,sh)=>pg.evaluate(([rs,o])=>{window.AgzaShop=o;
      const v=l=>{const p=Math.round(l.price*100);return l.parts<=1||!(l.units%l.parts)?Math.round((l.packs+l.units/l.parts)*p):Math.max(0,Math.ceil((l.packs*p+l.units*p/l.parts-0.5)/5-1e-7)*5)};return window.AgzaTotal(rs,v)},[rows,sh]);
    const L=(price,parts,packs,units)=>({price,parts,packs,units});
    assert.equal(await calc([],{total_round:0.05}),0);
    assert.equal(await calc([L(47.99,1,1,0)],{total_round:0.05}),4800,'47.99 ← 48.00');
    assert.equal(await calc([L(47.99,1,1,0)],{total_round:0}),4799);
    assert.equal(await calc([L(100,3,0,3)],{total_round:0.05}),10000,'3 شرايط في سطر واحد = علبة');
    assert.equal(await calc([L(100,3,1,1),L(100,3,0,1),L(100,3,0,1)],{total_round:0.05}),20000);
    assert.equal(await calc([L(100,3,0,1),L(100,3,0,1)],{total_round:0.05}),6670,'66.67 ← 66.70');
    assert.equal(await calc([L(100,3,0,1),L(100,3,0,1)],{total_round:1}),6700,'لأقرب جنيه: 67');
    assert.equal(await calc([L(12,1,1,0)],{}),1200);
    // شاشة البيع: الفاتورة الغير مرصدة (0) والتبادل (K) بنفس اجمالي الشاشة
    await pg.evaluate(()=>{window.AgzaShop={total_round:0.05}});
    await pg.keyboard.press('Control+KeyS');await pg.waitForSelector('#saCode');
    for(const [n,id] of IDS.entries()){
      await pg.keyboard.type(id+'');await pg.keyboard.press('Enter');
      await pg.waitForFunction(k=>document.querySelectorAll('.sa-rows tr').length===k&&!document.querySelector('.sa-pop'),n+1);
    }
    const g=await pg.evaluate(()=>document.querySelectorAll('.sa-rows tr').length);assert.equal(g,3);
    await pg.click('[data-opts]');await pg.waitForSelector('.sa-pop[data-name="opts"]');await pg.keyboard.press('Digit0');await pg.waitForSelector('.sa-pop[data-name="unp"]');
    assert.match(await pg.textContent('.sa-pop[data-name="unp"] .sa-unpsum'),/الإجمالي 300\.00/);
    await c.close();
    // المرتجع الحر بيتقرّب لفوق زي البيع وفارما فلاي (47.99 ترجع 48.00): على الشاشة، وفي شباك الفلوس، وفي اللي بيتبعت للدفتر
    for(const [s,total,disc] of [[0.05,'48.00',-0.01],[0,'47.99',undefined]]){
      step=s;const {c,pg}=await open();
      await pg.keyboard.press('Control+KeyR');await pg.waitForSelector('#saCode');
      await pg.keyboard.type(String(BACK));await pg.keyboard.press('Enter');
      await pg.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
      assert.equal(await pg.textContent('.sa-total strong'),total,'اجمالي المرتجع');
      // F2 من غير كتابة مش «زيادة»، والسالب المكتوب لسه مرفوض
      await pg.keyboard.press('F2');await pg.waitForSelector('.sa-pop[data-name="disc"]');await pg.fill('.sa-pop[data-name="disc"] [data-am]','-1');await pg.keyboard.press('Enter');
      await pg.waitForFunction(()=>/الخصم على المرتجع مايبقاش بالسالب/.test(document.querySelector('.sa-pop .sa-err').textContent));
      await pg.fill('.sa-pop[data-name="disc"] [data-am]','0');await pg.keyboard.press('Enter');await pg.waitForFunction(()=>!document.querySelector('.sa-pop'));
      assert.equal(await pg.textContent('.sa-total strong'),total);
      await pg.keyboard.press('KeyC');await pg.waitForSelector('.sa-pop[data-name="cash"]');
      assert.equal(await pg.textContent('.sa-pop[data-name="cash"] [data-v]'),total,'اللي بيرجع للعميل');
      await pg.keyboard.press('Enter');await pg.waitForFunction(()=>!document.querySelector('.sa-pop'));
      assert.equal(sent.back.pop().discount,disc,'فرق التقريب للدفتر');
      await c.close();
    }
    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html piasters: quote, reservation, exchange goods in, unposted invoice: three strips of three boxes at 100 = 100.00 (100.05 without rounding), each line still 33.35; a free return of 47.99 gives back 48.00');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
