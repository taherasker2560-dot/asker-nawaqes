// «أجزا» (2026-12-19): باقي إعدادات فارما فلاي. الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة. بيجرب: «تقريب اجمالى الفاتورة» (المجموع
// قبل الخصم بيترفع لفوق لأقرب 5 قروش زي فارما فلاي، والخصم زي ما اتكتب بالقرش)، وخانات «اعدادات فلاى» الجديدة واللي بيتبعت منها،
// و«قايمة المهام تفتح مع البرنامج».
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const items=[{id:401,name_en:'DEMOROUND TAB',price:33.5},{id:402,name_en:'DEMOODD SYRUP',price:10.02},{id:403,name_en:'DEMOSTRIP TAB',price:100,parts:3}];
  const db={sales:[],saved:[],tasksAsked:0,
    settings:{id:1,pharmacy_name:'صيدلية تجربة',day_starts_at:6,day_ends_at:null,backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,drawer_keep:0,cashier_name:'POS',
      receipt_lines:[],receipt_after_cash:false,receipt_after_credit:false,receipt_after_hd:true,receipt_copies:1,receipt_order:'sale',max_discount:null,hd_max_discount:null,
      credit_max_discount:null,total_round:0.05,cashier_returns:false,purchase_max_diff:null,purchase_validity_months:12,new_item_variable_price:false,task_keep_hours:null,
      tasks_at_start:true,password_min:8,can_edit:true,backup_last:null,backup_pending:null,currency:'EGP'}};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'مالك تجربة',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',cashier_name:'POS',lines:['','','','',''],after_cash:false,after_credit:false,copies:1,order:'sale',
      max_discount:null,credit_max_discount:null,total_round:db.settings.total_round,cashier_returns:false,after_hd:true,pay_methods:[],coupons:false});
    if(p==='/rpc/shop_options')return json(200,{purchase_max_diff:null,purchase_validity_months:12,new_item_variable_price:false,tasks_at_start:db.settings.tasks_at_start});
    if(p==='/rpc/task_list'){db.tasksAsked++;return json(200,[{id:1,body:'مهمة تجربة',item:null,done:false,due:null,loc:null,loc_name:null}])}
    if(p==='/locations'||p==='/rpc/locations')return json(200,[]);
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/sale_expiry_task')return json(200,{written:false});
    if(p==='/rpc/pos_item'){const it=items.find(i=>String(i.id)===String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:null,pack_parts:it.parts||1,pack_name:'علبة',unit_name:'شريط',sell_by_unit:!!it.parts,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:50,batches:[{batch_id:it.id*10,expiry:'2029-06-30',qty:50}],has_expiry:true,
        supplier:'مخزن تجربة',expired_units:0,sale_blocked:false,vat:0}:null)}
    if(p==='/rpc/post_sale'){db.sales.push(body.p);return json(200,{sale_id:db.sales.length,no:'S-'+db.sales.length,total:0,paid:0,on_credit:0,vat:0,repeat:false})}
    if(p==='/rpc/settings_get')return json(200,db.settings);
    if(p==='/rpc/save_settings'){db.saved.push(body.p);Object.assign(db.settings,body.p);return json(200,db.settings)}
    if(p==='/rpc/item_pics_stats')return json(200,{pics:0,items:0,bytes:0});
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const rows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const totalIs=t=>page.waitForFunction(t=>document.querySelector('.sa-total strong').textContent===t,t);
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const code=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // «قايمة المهام تفتح مع البرنامج»: فيه مهمة لسه، فالشاشة فتحت لوحدها
    await page.waitForSelector('.tl-tasks');
    assert.ok(db.tasksAsked>=1,'المهام اتسألت');

    // خصم 3% على 33.50 = 1.005 ← 1.01، والصافي 32.49 زي ما هو من غير تقريب (فارما فلاي بيقرّب المجموع قبل الخصم بس)
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await code('401');await rows(1);await totalIs('33.50');
    await page.keyboard.press('F2');await pop('disc');
    await page.keyboard.type('3');await page.keyboard.press('Enter');await noPop();
    await totalIs('32.49');
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.inputValue('[data-paid]'),'32.49');
    await page.keyboard.press('Enter');await noPop();
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0);
    assert.equal(db.sales[0].discount,1.01,'الخصم زي ما اتحسب');
    assert.deepEqual(db.sales[0].payments,[{method:'cash',amount:32.49}]);

    // سطر من غير خصم إجماليه مش على 5 قروش (10.02): بيترفع لـ10.05 والفرق زيادة
    await code('402');await rows(1);await totalIs('10.05');
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.inputValue('[data-paid]'),'10.05');
    await page.keyboard.press('Enter');await noPop();
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0);
    assert.equal(db.sales[1].discount,-0.03);

    // كذا سطر شرايط (2026-12-24): فارما فلاي بيرفع مجموع الفاتورة مرة واحدة. شريط من علبة 100 ÷ 3 على سطرين = 66.67 ← 66.70،
    // والتالت بيكمّل العلبة: السطور 3 × 33.35 = 100.05 والإجمالي 100.00، والـ5 قروش خصم
    const strip=async n=>{await code('403');await rows(n);await page.keyboard.press('NumpadAdd');await pop('parts');await page.keyboard.press('Enter');await noPop()};
    await strip(1);await totalIs('33.35');await strip(2);await totalIs('66.70');await strip(3);await totalIs('100.00');
    // وخصم 10% على إجمالي فارما فلاي (100) مش على مجموع السطور
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.type('10');await page.keyboard.press('Enter');await noPop();await totalIs('90.00');
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.type('0');await page.keyboard.press('Enter');await noPop();await totalIs('100.00');
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.inputValue('[data-paid]'),'100.00');
    await page.keyboard.press('Enter');await noPop();
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0);
    assert.equal(db.sales[2].discount,0.05);assert.deepEqual(db.sales[2].payments,[{method:'cash',amount:100}]);

    // «اعدادات فلاى ← خيارات التشغيل»: الخانات الجديدة واللي بيتبعت منها
    const opened=await page.evaluate(()=>{const el=[...document.querySelectorAll('[data-path]')].find(e=>/اعدادات فلاى/.test(e.textContent));if(!el)return false;el.click();return true});
    assert.ok(opened,'بند «اعدادات فلاى»');
    await page.waitForSelector('.fl-settings [data-st="run"]');await page.click('[data-st="run"]');
    assert.equal(await page.inputValue('[data-f="total_round"]'),'0.05');
    await page.selectOption('[data-f="total_round"]','0.25');
    await page.fill('[data-f="credit_max_discount"]','٧.٥');
    await page.check('[data-c="cashier_returns"]');
    await page.fill('[data-f="purchase_max_diff"]','3');
    await page.fill('[data-f="purchase_validity_months"]','6');
    await page.check('[data-c="new_item_variable_price"]');
    await page.fill('[data-f="task_keep_hours"]','1');
    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'agza-pf-options-1366.png')})}
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: من غير سكرول بالعرض');
    if(shots){await page.locator('[data-c="tasks_at_start"]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'agza-pf-options-412.png')})}
    await page.setViewportSize({width:1366,height:768});
    await page.click('[data-st="print"]');
    assert.equal(await page.isChecked('[data-c="receipt_after_hd"]'),true);
    await page.uncheck('[data-c="receipt_after_hd"]');
    await page.keyboard.press('F10');
    await page.waitForFunction(()=>!document.querySelector('.fl-settings'));
    const s=db.saved[0];
    assert.deepEqual([s.total_round,s.credit_max_discount,s.cashier_returns,s.purchase_max_diff,s.purchase_validity_months,s.new_item_variable_price,s.task_keep_hours,s.receipt_after_hd,s.tasks_at_start],
      ['0.25','7.5',true,'3','6',true,'1',false,true]);
    assert.deepEqual(errs,[],'من غير أخطاء في الصفحة');
    console.log('agza-pf-options: OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
