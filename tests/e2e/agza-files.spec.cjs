// «أجزا» (2026-12-08): قايمة «ملفات»: «برنامج المستخدمين» (اضافة/تعديل/حذف، «تحديد القوائم»، تقرير الدخول والخروج)، «أنواع الوظائف»،
// «كروت الموظفين» و«كروت مندوبين التوصيل» (الكارت بـ F3 / F4 / F10)، «اعدادات فلاى»، و«عمل نسخة احتياطية» (Shift+F9).
// الدفتر (/rest/v1) مزيّف ببيانات مصنوعة. بيجرب كمان: المستخدم اللي اتحددتله قوايم مايشوفش غيرها، الصيدلى مايفتحش الشاشات دي،
// والخروج بيسجّل وقت الخروج. عرض 1366 و412. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الـ14 صلاحية زي فارما فلاي (Users.Can*): الشباك بيبعتهم كلهم
const PERMS={change_item:true,sell_credit:true,sell_hd:true,sell_cash:true,save_sales:true,cancel_sales:true,edit_wholesales:true,show_cost:true,
  sell_zero_stock:true,sales_discount:true,exchange:true,edit_purchases:true,show_money_moves:true,show_account_moves:true};
const OWNER='00000000-0000-0000-0000-0000000000a1',MONA='00000000-0000-0000-0000-0000000000a2',SAMI='00000000-0000-0000-0000-0000000000a3',RANA='00000000-0000-0000-0000-0000000000a4';
function fakeBooks(){
  const db={calls:[],next:900,
    users:[{id:OWNER,no:1,username:'taher',name:'مالك تجربة',role:'owner',menus:null,perms:{},last_login:'2026-12-08T09:00:00+02:00'},
      {id:MONA,no:2,username:'mona',name:'مشرفة تجربة',role:'manager',menus:null,perms:{},last_login:null},
      {id:SAMI,no:3,username:'sami',name:'صيدلى تجربة',role:'pharmacist',menus:['returns','sales'],perms:{sell_cash:true,sales_discount:false},last_login:'2026-12-07T20:00:00+02:00'},
      {id:RANA,no:4,username:'rana',name:'صيدلانية تجربة',role:'pharmacist',menus:null,perms:{},last_login:null}],
    jobs:[{id:1,no:1,name:'صيدلى'},{id:2,no:2,name:'مساعد'}],
    emps:[{id:1,no:501,kind:'employee',name:'موظف تجربة',job_id:1,joined_on:'2024-01-10',salary:3000,phone:'01000000009',active:true,married:null,start_time:'09:00:00'},
      {id:2,no:502,kind:'employee',name:'موظف ساب',job_id:2,joined_on:'2023-05-01',salary:2500,active:false},
      {id:3,no:503,kind:'delivery',name:'مندوب تجربة',job_id:null,active:true}],
    settings:{id:1,pharmacy_name:'صيدلية تجربة',name_en:'Test Pharmacy',address:'شارع التجربة',city:'المدينة',tel:'0400000001',tel2:null,cashier_name:'POS',drawer_keep:0,
      day_starts_at:6,time_zone:'Africa/Cairo',backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,backup_on_exit:false,backup_idle_minutes:0,
      backup_last:{done_at:'2026-12-07T23:00:00+02:00',result:'تم: Agza_2026-12-07_2300.dump (1.5 ميجا) في D:\\AgzaBackups'},backup_pending:null},
    backupAsk:0};
  const ME={'tok-owner':OWNER,'tok-sami':SAMI,'tok-rana':RANA};
  const list=me=>JSON.parse(JSON.stringify(db.users.filter(u=>!u.gone).map(u=>Object.assign({},u,{admin:u.role==='owner'||u.role==='manager',me:u.id===me}))));
  const jobList=()=>db.jobs.map(j=>Object.assign({},j,{used:db.emps.filter(e=>e.job_id===j.id).length}));
  const empList=k=>({jobs:db.jobs.map(j=>({id:j.id,name:j.name})),rows:JSON.parse(JSON.stringify(db.emps.filter(e=>e.kind===k)))});
  const settings=who=>Object.assign(JSON.parse(JSON.stringify(db.settings)),{can_edit:who===OWNER});
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=(req.headers()['authorization']||'').replace('Bearer ','');
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      const who={taher:['test-pass-1','tok-owner'],sami:['test-pass-2','tok-sami'],rana:['test-pass-3','tok-rana']}[body.username];
      if(!who||who[0]!==body.password)return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
      const x=db.users.find(v=>v.username===body.username);
      return json(200,{token:who[1],name:x.name,role:x.role,menus:x.menus,perms:x.perms,log_id:77});
    }
    const me=ME[auth];
    if(!me)return json(401,{message:'JWT'});
    db.calls.push([p,body,me]);
    const user=db.users.find(v=>v.id===me);
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:db.settings.pharmacy_name}]);
    if(p==='/rpc/my_access')return json(200,{name:user.name,role:user.role,menus:user.menus,perms:user.perms});
    if(p==='/rpc/log_out')return json(200,true);
    if(p==='/rpc/fix_negative_batches')return json(200,{negative:0,fixed:0,nos:[]});   // «محاولة تعديل الأرصدة السالبة آليا» عند الخروج
    if(p==='/rpc/exit_backup')return json(200,{asked:!!db.settings.backup_on_exit});   // «نسخة احتياطية عند الخروج»: أي مستخدم
    if(p==='/rpc/change_password'){
      if(body.p_old!=='test-pass-'+({[OWNER]:1,[SAMI]:2,[RANA]:3})[me])return json(400,{message:'كلمة السر القديمة غير صحيحة'});
      ME['tok-new']=me;return json(200,{token:'tok-new',expires_at:'2026-12-08T22:00:00+02:00'});
    }
    if(!/^(owner|manager)$/.test(user.role))return json(403,{message:'مش مسموح'});
    if(p==='/rpc/user_list')return json(200,list(me));
    if(p==='/rpc/save_user'){
      const b=body.p;
      if(db.users.some(v=>v.username===b.username&&v.id!==b.id))return json(400,{message:'اسم الدخول «'+b.username+'» موجود: اختار اسم تاني'});
      let id=b.id;
      if(!id){id='00000000-0000-0000-0000-000000000'+(db.next++);db.users.push({id,no:db.users.length+1,username:b.username,name:b.name,role:b.admin?'manager':'pharmacist',menus:null,perms:b.perms,last_login:null})}
      else{const x=db.users.find(v=>v.id===id);Object.assign(x,{username:b.username,name:b.name,role:x.role==='owner'?'owner':b.admin?'manager':'pharmacist',perms:b.perms})}
      return json(200,{id,list:list(me)});
    }
    if(p==='/rpc/delete_user'){db.users.find(v=>v.id===body.p_id).gone=true;return json(200,list(me))}
    if(p==='/rpc/save_user_menus'){db.users.find(v=>v.id===body.p_id).menus=body.p_menus;return json(200,list(me))}
    if(p==='/rpc/login_report')return json(200,[{no:1,username:'taher',name:'مالك تجربة',at_in:'2026-12-08T09:00:00+02:00',at_out:null,machine:'الجهاز ده'},
      {no:3,username:'sami',name:'صيدلى تجربة',at_in:'2026-12-07T20:00:00+02:00',at_out:'2026-12-07T23:30:00+02:00',machine:'192.168.1.20'}]);
    if(p==='/rpc/job_list')return json(200,jobList());
    if(p==='/rpc/job_save'){
      const n=body.p_name.trim();
      if(db.jobs.some(j=>j.name===n&&j.id!==body.p_id))return json(400,{message:'الوظيفة «'+n+'» موجودة'});
      let id=body.p_id;
      if(id==null){id=db.jobs.length+1;db.jobs.push({id,no:id,name:n})}else db.jobs.find(j=>j.id===id).name=n;
      return json(200,{id,list:jobList()});
    }
    if(p==='/rpc/job_delete'){
      const used=db.emps.filter(e=>e.job_id===body.p_id).length;
      if(used)return json(400,{message:'الوظيفة دي عليها '+used+' موظف: غيّر وظيفتهم الأول'});
      db.jobs=db.jobs.filter(j=>j.id!==body.p_id);return json(200,jobList());
    }
    if(p==='/rpc/emp_list')return json(200,empList(body.p_kind));
    if(p==='/rpc/emp_save'){
      const b=body.p;let id=b.id;
      if(id==null){id=db.emps.length+1;db.emps.push({id,no:600+id,kind:b.kind,active:true})}
      const x=db.emps.find(e=>e.id===id);
      Object.assign(x,{name:b.name,job_id:b.job_id,joined_on:b.joined_on||null,salary:b.salary===''?null:Number(b.salary),phone:(b.phones||[])[0]||null,phones:b.phones||[],city:b.city||null,pin:b.pin||null,married:b.married,notes:b.notes||null});
      return json(200,{id,list:empList(b.kind)});
    }
    if(p==='/rpc/emp_delete'){const x=db.emps.find(e=>e.id===body.p_id);x.active=body.p_active;return json(200,empList(x.kind))}
    if(p==='/rpc/backup_state'){if(me!==OWNER)return json(200,null);const s=db.settings;return json(200,{running:!!s.backup_pending,last_at:s.backup_last&&s.backup_last.done_at,ok:!!(s.backup_last&&/^تم/.test(s.backup_last.result))})}
    if(p==='/rpc/settings_get'){
      // النسخة المطلوبة بتخلص في تاني سؤال (زي ما الجهاز بيعملها في الخلفية)
      if(db.settings.backup_pending&&++db.backupAsk>=2){db.settings.backup_pending=null;db.settings.backup_last={done_at:'2026-12-08T10:05:00+02:00',result:'تم: Agza_2026-12-08_1005.dump (1.6 ميجا) في D:\\AgzaBackups، E:\\Copy'}}
      return json(200,settings(me));
    }
    if(p==='/rpc/min_profit')return json(200,db.minProfit===undefined?null:db.minProfit);
    if(p==='/rpc/save_min_profit'){db.minProfit=body.p_pct;return json(200,body.p_pct)}
    if(p==='/rpc/save_logo'){db.settings.logo=body.p_logo||null;return json(200,{logo:db.settings.logo})}
    if(p==='/rpc/save_settings'){
      if(me!==OWNER)return json(403,{message:'مش مسموح'});
      const b=body.p;Object.assign(db.settings,{pharmacy_name:b.pharmacy_name,name_en:b.name_en,address:b.address,city:b.city,tel:b.tel,tel2:b.tel2||null,cashier_name:b.cashier_name,
        day_starts_at:b.day_starts_at,backup_dirs:b.backup_dirs,backup_every_hours:b.backup_every_hours,backup_keep:b.backup_keep,
        receipt_after_cash:b.receipt_after_cash,receipt_after_credit:b.receipt_after_credit,receipt_copies:b.receipt_copies,receipt_order:b.receipt_order,receipt_lines:b.receipt_lines,
        max_discount:b.max_discount?Number(b.max_discount):null,drawer_keep:Number(b.drawer_keep||0),backup_on_exit:b.backup_on_exit,backup_idle_minutes:b.backup_idle_minutes});
      return json(200,settings(me));
    }
    // «كروت الموظفين ← متابعة المبيعات» (رقم التعريف): الفواتير اللي اتحفظت باسم الموظف
    if(p==='/rpc/sales_follow')return json(200,{from:body.p.from,to:body.p.to,kind:'all',limit:2000,n:0,sales_n:0,sales_total:0,on_credit:0,returns_n:0,returns_total:0,rows:[]});
    if(p==='/rpc/request_refresh'){db.settings.backup_pending={asked_at:'2026-12-08T10:00:00+02:00',state:null};db.backupAsk=0;return json(200,{id:5,asked_at:'2026-12-08T10:00:00+02:00',repeat:false})}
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
    // البرنامج الصغير على الجهاز (127.0.0.1:8092) حقيقي لو الاختبار بيتشغل على جهاز عليه أجزا: أي صفحة من غير route خاص بيها (زي الشباك
    // التاني تحت) كانت بتبعتله «شفافية 20%» فيشف شباك أجزا الحقيقي. دلوقتي مفيش طلب من الاختبار بيوصله
    const strays=[];
    await ctx.route('http://127.0.0.1:8092/**',r=>{strays.push(r.request().postData());r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"ok":true}'})});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name)})};
    const login=async(u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(text,m=0)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const msg=t=>page.waitForFunction(x=>((document.querySelector('#flMsg')||{}).textContent||'').includes(x),t);
    const noPop=()=>page.waitForSelector('.sa-pop',{state:'detached'});
    const rows=()=>page.$$eval('.fl-list tbody tr[data-k]',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    const last=name=>db.calls.filter(c=>c[0]==='/rpc/'+name).pop();
    await login('taher','test-pass-1');

    // ---------------- برنامج المستخدمين: اسم الدخول | ID | مشرف، والمعلّم أول ما يفتح = انت
    await menu('برنامج المستخدمين');
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'برنامج المستخدمين');
    assert.deepEqual(await page.$$eval('.fl-list th',t=>t.map(x=>x.textContent)),['اسم الدخول','ID','مشرف']);
    assert.deepEqual((await rows()).map(r=>[r[1],r[2]]),[['1','✔'],['2','✔'],['3',''],['4','']]);
    assert.match((await rows())[0][0],/taher.*\(انت\)/);
    assert.equal(await page.$eval('.fl-list tr.on td',c=>c.textContent.startsWith('taher')),true);
    assert.equal(await page.isDisabled('[data-act="del"]'),true,'حساب المالك مايتحذفش');
    assert.equal(await page.isDisabled('[data-act="menus"]'),true,'المالك بيدخل كل القوايم');
    assert.match(await page.textContent('.fl-note'),/المالك · بيدخل كل القوايم/);
    // سامي: صيدلى، قوايمه بندين بس
    await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    assert.match(await page.textContent('.fl-note'),/صيدلى · بيدخل 2 بند من \d+ · آخر دخول: 2026-12-07 20:00/);
    assert.equal(await page.isDisabled('[data-act="menus"]'),false);
    await shot('agza-users-1366.png');

    // اضافة: الغلط بيتقال جوه الشباك، والصح بيتحفظ ويتعلّم
    await page.click('[data-act="add"]');
    await page.waitForSelector('.sa-pop [data-f="username"]');
    assert.ok(await page.$('.sa-pop .mic-row'),'🎤 على الاسم');
    await page.fill('[data-f="username"]','Ab');await page.keyboard.press('Enter');
    assert.match(await page.textContent('.sa-pop .sa-err'),/اسم الدخول/);
    await page.fill('[data-f="username"]','Nour.1');await page.fill('[data-f="name"]','نور التجربة');
    await page.fill('[data-f="password"]','short');await page.fill('[data-f="password2"]','short');await page.click('.sa-pop [data-ok]');
    assert.match(await page.textContent('.sa-pop .sa-err'),/8 حروف/);
    await page.fill('[data-f="password"]','test-pass-9');await page.fill('[data-f="password2"]','test-pass-8');await page.click('.sa-pop [data-ok]');
    assert.match(await page.textContent('.sa-pop .sa-err'),/تأكيد كلمة السر/);
    // صلاحيات فارما فلاي: «له حق الاشراف» و«يمكنه تعديل الاصناف» فوق، وتحتهم تابات «المبيعات / المشتريات / اخرى»، والجديد كله متعلّم
    assert.deepEqual(await page.$$eval('.sa-pop .fl-top label',l=>l.map(x=>x.textContent.trim())),['له حق الاشراف','يمكنه تعديل الاصناف']);
    assert.deepEqual(await page.$$eval('.sa-pop .fl-ptabs [data-pt]',b=>b.map(x=>x.textContent)),['المبيعات','المشتريات','اخرى']);
    assert.equal(await page.$$eval('.sa-pop [data-perm]',c=>c.length),14);
    assert.equal(await page.$$eval('.sa-pop [data-perm]',c=>c.every(x=>x.checked&&!x.disabled)),true,'الجديد: كل الصلاحيات متعلّمة');
    assert.equal(await page.isVisible('[data-perm="sales_discount"]'),true);assert.equal(await page.isVisible('[data-perm="edit_purchases"]'),false);
    assert.doesNotMatch(await page.textContent('label:has([data-perm="sell_hd"])'),/لسه/,'التوصيل اتبنى (الدفعة 115)');
    assert.doesNotMatch(await page.textContent('label:has([data-perm="edit_wholesales"])'),/لسه/,'تعديل الجملة اتبنى (الدفعة 139)');
    assert.doesNotMatch(await page.textContent('label:has([data-perm="sell_cash"])'),/لسه/);
    await page.uncheck('[data-perm="sales_discount"]');
    await page.click('.sa-pop [data-pt="1"]');
    assert.equal(await page.isVisible('[data-perm="edit_purchases"]'),true);assert.equal(await page.isVisible('[data-perm="sales_discount"]'),false);
    await page.click('.sa-pop [data-pt="2"]');await page.uncheck('[data-perm="show_money_moves"]');
    await shot('agza-user-perms-1366.png');
    await page.fill('[data-f="password2"]','test-pass-9');await page.check('[data-f="admin"]');await page.click('.sa-pop [data-ok]');
    await noPop();await msg('«nour.1» اتضاف');
    assert.deepEqual(last('save_user')[1].p,{id:null,username:'nour.1',name:'نور التجربة',password:'test-pass-9',admin:true,
      perms:Object.assign({},PERMS,{sales_discount:false,show_money_moves:false})});
    assert.equal(await page.$eval('.fl-list tr.on td',c=>c.textContent.startsWith('nour.1')),true,'الجديد متعلّم');
    // نفس اسم الدخول تاني: الدفتر بيرفض والرسالة بتظهر
    await page.click('[data-act="add"]');await page.fill('[data-f="username"]','sami');await page.fill('[data-f="name"]','تاني');
    await page.fill('[data-f="password"]','test-pass-9');await page.fill('[data-f="password2"]','test-pass-9');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/موجود/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await page.keyboard.press('Escape');await noPop();

    // تعديل سامي (Enter على السطر): كلمة السر فاضية = زي ما هي، والصلاحيات اللي عليه بترجع زي ما هي
    await page.click('.fl-list tr[data-k="2"]');await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop [data-f="name"]');
    assert.equal(await page.inputValue('[data-f="username"]'),'sami');
    assert.equal(await page.isChecked('[data-perm="sales_discount"]'),false,'الممنوع عليه بيظهر من غير علامة');
    assert.equal(await page.isChecked('[data-perm="exchange"]'),true,'والمفتاح الناقص = مسموح');
    await page.fill('[data-f="name"]','صيدلى متعدّل');await page.keyboard.press('Enter');
    await noPop();await msg('اتحفظ');
    assert.deepEqual(last('save_user')[1].p,{id:SAMI,username:'sami',name:'صيدلى متعدّل',password:'',admin:false,perms:Object.assign({},PERMS,{sales_discount:false})});
    // المالك نفسه: «مشرف» مقفول
    await page.click('.fl-list tr[data-k="0"]');await page.click('[data-act="edit"]');
    assert.equal(await page.isDisabled('[data-f="admin"]'),true);assert.equal(await page.isChecked('[data-f="admin"]'),true);
    assert.equal(await page.$$eval('.sa-pop [data-perm]',c=>c.every(x=>x.checked&&x.disabled)),true,'المالك: الصلاحيات كلها متعلّمة ومقفولة');
    await page.click('.sa-pop [data-close]');await noPop();

    // ---------------- تحديد القوائم: المشرف بيدخل كل القوايم (رسالة فارما فلاي ومفيش شباك)
    await page.click('.fl-list tr[data-k="1"]');await page.click('[data-act="menus"]');
    await msg('لا توجد حاجة لعمل تحديد القوائم لمشرف حيث ان المشرف يجب ان يدخل على كل القوائم');
    assert.equal(await page.$('.fl-bar'),null);
    // نسخة من شريط القوايم، وقدام كل بند مربع
    await page.click('.fl-list tr[data-k="2"]');await page.click('[data-act="menus"]');
    await page.waitForSelector('.fl-bar');
    assert.deepEqual(await page.$$eval('.fl-bar button',b=>b.map(x=>x.textContent)),['ملفات','الأصناف','مبيعات','مشتريات','معاملات النقدية','أدوات','تقارير','مساعدة']);
    // «ملفات»: الخروج والدخول كمستخدم آخر دايمًا، و«تصميم شيكات» بقى شغال (الدفعة 102)
    assert.equal(await page.isChecked('.fl-mi input[data-key="logout"]'),true);assert.equal(await page.isDisabled('.fl-mi input[data-key="logout"]'),true);
    assert.match(await page.textContent('.fl-drop'),/تصميم شيكات/);assert.doesNotMatch(await page.textContent('.fl-drop'),/تصميم شيكات\s*لسه/);
    assert.equal(await page.isChecked('.fl-mi input[data-key="users"]'),false);
    assert.match(await page.textContent('.fl-subh'),/الموظفين/);
    // الشمال = القايمة اللي بعدها: «الأصناف» ثم «مبيعات»
    await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');
    assert.equal(await page.getAttribute('.fl-bar button.on','data-m'),'2');
    assert.equal(await page.isChecked('input[data-key="sales"]'),true);assert.equal(await page.isChecked('input[data-key="returns"]'),true);
    assert.equal(await page.isChecked('input[data-key="month"]'),false);
    await page.uncheck('input[data-key="returns"]');
    await page.click('.fl-bar [data-m="6"]');await page.click('[data-allm]');
    assert.equal(await page.isChecked('input[data-key="pnl"]'),true);
    const cnt=await page.textContent('.fl-count');assert.match(cnt,/متعلّم 18 بند من \d+/);
    await shot('agza-menus-1366.png');
    await page.click('.sa-pop [data-ok]');await noPop();await msg('قوايم «sami» اتحفظت');
    const saved=last('save_user_menus')[1];
    assert.equal(saved.p_id,SAMI);assert.ok(saved.p_menus.includes('sales')&&!saved.p_menus.includes('returns')&&saved.p_menus.includes('pnl')&&saved.p_menus.includes('rep-charts'));
    assert.equal(saved.p_menus.length,18);assert.ok(saved.p_menus.includes('rep-expiryrisk'));
    assert.equal(saved.p_menus.filter(k=>k==='rep-charts').length,1,'الرسومات الأربعة: مربع واحد');
    // الكل متعلّم = null (يدخل كل حاجة، حتى اللي هيتبني بعدين)
    await page.click('[data-act="menus"]');await page.waitForSelector('.fl-bar');
    for(let m=0;m<8;m++){await page.click(`.fl-bar [data-m="${m}"]`);await page.click('[data-allm]')}
    await page.click('.sa-pop [data-ok]');await noPop();
    assert.equal(last('save_user_menus')[1].p_menus,null);
    // ومفيش ولا بند = مايتحفظش
    await page.click('[data-act="menus"]');await page.waitForSelector('.fl-bar');
    for(let m=0;m<8;m++){await page.click(`.fl-bar [data-m="${m}"]`);await page.click('[data-nonem]')}
    await page.click('.sa-pop [data-ok]');assert.match(await page.textContent('.sa-pop .sa-err'),/بند واحد على الأقل/);
    await page.keyboard.press('Escape');await noPop();
    // رجّعه بندين بس (عشان دخوله تحت)
    db.users.find(v=>v.id===SAMI).menus=['returns','sales'];

    // حذف: بيسأل الأول
    await page.click('.fl-list tr[data-k="1"]');await page.keyboard.press('Delete');
    await page.waitForSelector('.sa-qtext');assert.match(await page.textContent('.sa-qtext'),/حذف المستخدم «mona»/);
    await page.click('[data-yes]');await msg('«mona» اتحذف');
    assert.equal(last('delete_user')[1].p_id,MONA);
    assert.equal((await rows()).some(r=>r[0].startsWith('mona')),false);

    // تقرير الدخول والخروج: الفترة والمستخدم، والنتيجة في جدول التقارير، و«خروج» يرجع للمستخدمين
    await page.click('[data-act="log"]');await page.waitForSelector('.sa-pop [data-f="from"]');
    await page.fill('[data-f="from"]','2026-12-01');await page.fill('[data-f="to"]','2026-12-08');await page.click('.sa-pop [data-ok]');
    await page.waitForSelector('.rg-table tbody tr');
    assert.deepEqual(last('login_report')[1].p,{from:'2026-12-01',to:'2026-12-08',user:null});
    // أعمدة فارما فلاي الخمسة: التاريخ والوقت كل واحد لوحده، و«الكمبيوتر المستخدم»
    const heads=await page.$$eval('.rg-table thead th',t=>t.map(x=>x.textContent.trim()));
    for(const h of ['تاريخ الدخول','وقت الدخول','تاريخ الخروج','وقت الخروج','الكمبيوتر المستخدم'])assert.ok(heads.some(x=>x.startsWith(h)),h+' '+JSON.stringify(heads));
    const grid=await page.textContent('.rg-table');
    assert.match(grid,/taher/);assert.match(grid,/2026-12-08/);assert.match(grid,/09:00/);assert.match(grid,/الجهاز ده/);assert.match(grid,/23:30/);
    assert.equal(/2026-12-08 09:00/.test(grid),false,'التاريخ والوقت في عمودين');
    await page.click('[data-g="back"]');await page.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'برنامج المستخدمين');

    // ---------------- أنواع الوظائف
    await page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.1"]').click()});
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'أنواع الوظائف');
    assert.deepEqual(await page.$$eval('.fl-list th',t=>t.map(x=>x.textContent)),['ID','اسم الموظيفة'],'عنوان فارما فلاي');
    assert.deepEqual(await rows(),[['1','صيدلى'],['2','مساعد']]);
    assert.equal(await page.getAttribute('.fl-list tr[data-k="0"]','title'),'1 موظف');
    await page.click('[data-act="add"]');await page.fill('.sa-pop [data-box]','مساعد');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/موجودة/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await page.fill('.sa-pop [data-box]','محاسب');await page.keyboard.press('Enter');await noPop();await msg('اتحفظت');
    assert.deepEqual((await rows())[2],['3','محاسب']);
    assert.equal(await page.$eval('.fl-list tr.on td:nth-child(2)',c=>c.textContent),'محاسب');
    await page.click('.fl-list tr[data-k="0"]');await page.click('[data-act="del"]');await page.click('[data-yes]');
    await msg('عليها 1 موظف');

    // ---------------- كروت الموظفين: ID | اسم الموظف، الحالية والمحذوفة
    await page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.0"]').click()});
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'كروت الموظفين');
    assert.deepEqual(await page.$$eval('.fl-list th',t=>t.map(x=>x.textContent)),['ID','اسم الموظف']);
    assert.deepEqual((await rows()).map(r=>r[0]),['501']);
    assert.match((await rows())[0][1],/موظف تجربة\s*صيدلى · 01000000009/);
    assert.ok(await page.$('.fl-emps .mic-row'),'🎤 على البحث');
    await page.click('[data-tab="off"]');assert.deepEqual((await rows()).map(r=>r[0]),['502']);
    assert.equal(await page.textContent('[data-act="del"]'),'استرجاع');
    await page.click('[data-act="del"]');await msg('رجع للحالية');
    assert.deepEqual(last('emp_delete')[1],{p_id:2,p_active:true});
    await page.click('[data-tab="on"]');assert.deepEqual((await rows()).map(r=>r[0]),['501','502']);
    await page.fill('#flFind','مساعد');assert.deepEqual((await rows()).map(r=>r[0]),['502'],'البحث بالوظيفة كمان');
    await page.fill('#flFind','');
    await shot('agza-employees-1366.png');
    // «متابعة المبيعات» (زي فارما فلاي): الفواتير والمرتجعات اللي اتحفظت برقم التعريف بتاعه، الشهر ده من أوله
    await page.click('.fl-list tr[data-k="0"]');await page.click('[data-act="sales"]');
    await page.waitForFunction(()=>/الموظف موظف تجربة/.test((document.querySelector('#sfSum')||{}).textContent||''));
    assert.match(await page.textContent('.ag-win-bar b'),/متابعة المبيعات/);
    {const sf=last('sales_follow')[1].p,m0=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01'});
    assert.equal(sf.employee_id,1,'على كارت 501');assert.equal(sf.boy_id,null);assert.equal(sf.from,m0,'من أول الشهر');}
    await page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.0"]').click()});
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    // كارت جديد: «بيانات التوظيف F3» و«بيانات اخرى F4»، والحفظ بـ F10
    await page.click('[data-act="add"]');await page.waitForSelector('.sa-pop [data-f="name"]');
    assert.equal(await page.isVisible('[data-pane="job"]'),true);assert.equal(await page.isVisible('[data-pane="more"]'),false);
    await page.keyboard.press('F10');assert.match(await page.textContent('.sa-pop .sa-err'),/اكتب الاسم/);
    await page.fill('[data-f="name"]','موظف جديد');
    await page.fill('[data-f="joined_on"]','2026-12-01');await page.fill('[data-f="salary"]','٤٥٠٠');await page.selectOption('[data-f="job_id"]','2');
    await page.keyboard.press('F4');
    assert.equal(await page.isVisible('[data-pane="more"]'),true);assert.equal(await page.isVisible('[data-pane="job"]'),false);
    // زي فارما فلاي: «ارقام التليفون» قايمة (اضافة بزرار أو Enter، وحذف)، «المدينة»، «رقم التعريف الشخصى» مستخبي، «متزوج / متزوجة» مربع
    await page.fill('[data-tel]','01000000077');await page.click('[data-tel-add]');
    await page.fill('[data-tel]','٠١٠٠٠٠٠٠٠٨٨');await page.keyboard.press('Enter');
    await page.fill('[data-tel]','01000000099');await page.keyboard.press('Enter');
    assert.deepEqual(await page.$$eval('[data-tels] option',o=>o.map(x=>x.value)),['01000000077','01000000088','01000000099']);
    await page.selectOption('[data-tels]','01000000088');await page.click('[data-tel-del]');
    assert.deepEqual(await page.$$eval('[data-tels] option',o=>o.map(x=>x.value)),['01000000077','01000000099']);
    await page.fill('[data-f="city"]','مدينة تجربة');await page.fill('[data-f="pin"]','12ab');
    assert.equal(await page.$eval('[data-f="pin"]',e=>getComputedStyle(e).webkitTextSecurity),'disc','رقم التعريف مستخبي');
    await page.check('[data-f="married"]');await page.fill('[data-f="notes"]','ملاحظة تجربة');
    assert.ok(await page.$('[data-pane="more"] .mic-row'),'🎤 على العنوان والملاحظات');
    await shot('agza-empcard-1366.png');
    await page.keyboard.press('F3');assert.equal(await page.isVisible('[data-pane="job"]'),true);
    await page.keyboard.press('F10');assert.match(await page.textContent('.sa-pop .sa-err'),/رقم التعريف الشخصى أرقام بس/);
    assert.equal(await page.isVisible('[data-pane="more"]'),true,'بيفتح «بيانات اخرى» على الغلط');
    await page.fill('[data-f="pin"]','٤٤٢١');
    await page.keyboard.press('F10');await noPop();await msg('«موظف جديد» اتحفظ');
    const e1=last('emp_save')[1].p;
    assert.equal(e1.kind,'employee');assert.equal(e1.id,null);assert.equal(e1.salary,'4500');assert.equal(e1.job_id,2);assert.equal(e1.married,true);
    assert.equal(e1.joined_on,'2026-12-01');assert.deepEqual(e1.phones,['01000000077','01000000099']);assert.equal(e1.notes,'ملاحظة تجربة');
    assert.equal(e1.city,'مدينة تجربة');assert.equal(e1.pin,'4421');assert.equal('phone' in e1,false,'الأرقام في القايمة بس');
    assert.equal(await page.$eval('.fl-list tr.on td:nth-child(2) span',c=>c.textContent),'موظف جديد');
    // تعديل وخروج من غير حفظ: بيسأل
    await page.click('.fl-list tr[data-k="0"]');await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop [data-f="salary"]');
    assert.equal(await page.inputValue('[data-f="salary"]'),'3000');assert.equal(await page.inputValue('[data-f="start_time"]'),'09:00');
    assert.deepEqual(await page.$$eval('[data-tels] option',o=>o.map(x=>x.value)),['01000000009'],'التليفون القديم في القايمة');
    assert.equal(await page.isChecked('[data-f="married"]'),false);
    await page.fill('[data-f="salary"]','3200');await page.keyboard.press('Escape');
    await page.waitForSelector('.sa-qtext');assert.match(await page.textContent('.sa-qtext'),/من غير ما تحفظ/);
    await page.click('[data-no]');assert.equal(await page.inputValue('[data-f="salary"]'),'3200','لا = الكارت لسه مفتوح');
    await page.click('.sa-pop [data-save]');await noPop();
    assert.equal(last('emp_save')[1].p.salary,'3200');assert.equal(last('emp_save')[1].p.id,1);
    // حذف: بيسأل، وبيروح للمحذوفة
    await page.click('[data-act="del"]');await page.click('[data-yes]');await msg('راح للمحذوفة');
    assert.deepEqual(last('emp_delete')[1],{p_id:1,p_active:false});

    // كروت مندوبين التوصيل: نفس الشاشة على المندوبين بس
    await page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.2"]').click()});
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await page.textContent('.ag-win-bar b'),'كروت مندوبين توصيل الطلبات');
    assert.deepEqual(await rows(),[['503','مندوب تجربة']]);
    assert.equal(last('emp_list')[1].p_kind,'delivery');

    // ---------------- اعدادات فلاى: الصفحات، والحفظ للمالك
    // «رجّعها تظهر»: رسالة اتقفلت قبل كده بـ«عدم اظهار هذه الرسالة مرة اخرى» على الجهاز ده
    await page.evaluate(()=>localStorage.setItem('agza.noask.taher.sale.print-last','y'));
    // «فتح درج النقدية» (OpenCashDrawer / CashDrawerPort): البرنامج الصغير على الجهاز (drawer.ps1) بيرد بالمنافذ والطابعات، و«تجربة فتح الدرج» بتبعت له
    const drawerHits=[];let drawerFail=false;
    await page.route('http://127.0.0.1:8092/drawer/**',r=>{const u=new URL(r.request().url()),b=r.request().postData();drawerHits.push([u.pathname,b?JSON.parse(b):null]);
      const body=u.pathname==='/drawer/ports'?{ok:true,com:['COM1','COM6'],printers:['POS-80','Office'],default:'Office'}:drawerFail?{ok:false,error:'POS-80: The printer name is invalid'}:{ok:true};
      r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});});
    await menu('اعدادات فلاى');
    await page.waitForSelector('.fl-settings [data-f="pharmacy_name"]');
    assert.deepEqual(await page.$$eval('.fl-stabs button',b=>b.map(x=>x.textContent)),['خيارات التشغيل','بيانات المنشأة','تابع بيانات المنشأة','خيارات النسخ الاحتياطية','خيارات الطباعة','خيارات اللغة'],'قايمة على الجنب بترتيب فارما فلاي');
    assert.equal(await page.textContent('.fl-stabs button.on'),'بيانات المنشأة');
    const sb=await page.$eval('.fl-stabs',e=>{const a=e.getBoundingClientRect(),b=e.parentNode.querySelector('.fl-panes').getBoundingClientRect();return a.left>b.right-1&&Math.abs(a.top-b.top)<40});
    assert.equal(sb,true,'القايمة على يمين الصفحات');
    assert.equal(await page.inputValue('[data-f="pharmacy_name"]'),'صيدلية تجربة');
    await page.fill('[data-f="pharmacy_name"]','صيدلية تجربة 2');await page.fill('[data-f="tel2"]','0400000002');
    await page.click('[data-st="more"]');
    // «نهاية الشغل» (txtCloseHour): «24 ساعة» من الأول، والساعات من بعد البداية لحد 23 ساعة بعدها
    assert.equal(await page.inputValue('[data-f="day_starts_at"]'),'6');assert.equal(await page.inputValue('[data-f="day_ends_at"]'),'');
    assert.equal(await page.textContent('[data-f="day_ends_at"] option:checked'),'24 ساعة: لحد 6 الصبح (اليوم اللي بعده)');
    const endTexts=await page.$$eval('[data-f="day_ends_at"] option',o=>o.map(x=>x.textContent));
    assert.equal(endTexts.length,24);assert.deepEqual([endTexts[1],endTexts[7],endTexts[12],endTexts[17],endTexts[19]],['7 الصبح','1 العصر','6 بالليل','11 بالليل','1 الصبح (اليوم اللي بعده)']);
    await page.selectOption('[data-f="day_ends_at"]','23');
    await page.selectOption('[data-f="day_starts_at"]','5');assert.match(await page.textContent('[data-end]'),/5 الصبح/);
    assert.equal(await page.inputValue('[data-f="day_ends_at"]'),'23','النهاية فضلت 11 بالليل بعد تغيير البداية');
    await shot('agza-settings-hours-1366.png');
    // «خيارات اللغة»: البلد والعملة
    await page.click('[data-st="lang"]');assert.equal(await page.inputValue('[data-f="currency"]'),'EGP');
    assert.deepEqual(await page.$$eval('[data-f="currency"] option',o=>o.map(x=>x.textContent)),['مصر: جنيه / قرش','السعودية: ريال / هللة','الإمارات: درهم / فلس']);
    await page.selectOption('[data-f="currency"]','SAR');
    // «خيارات الطباعة»: إيصال المبيعات بعد الحفظ، عدد النسخ، ترتيب الأصناف، وسطور الإيصال (السطر 1 فاضي = اسم المنشأة)
    await page.click('[data-st="print"]');
    assert.equal(await page.getAttribute('[data-line="0"]','placeholder'),'صيدلية تجربة','السطر 1 فاضي = اسم المنشأة المحفوظ');
    await page.check('[data-c="receipt_after_cash"]');await page.fill('[data-f="receipt_copies"]','2');
    await page.selectOption('[data-f="receipt_order"]','abc_grouped');await page.fill('[data-line="2"]','شكرا لزيارتكم');
    // درج النقدية (الجهاز ده): مقفول من الأول، والمنافذ والطابعات من الجهاز نفسه
    assert.equal(await page.isChecked('[data-dev="drawer"]'),false,'الدرج مقفول من الأول');
    await page.waitForFunction(()=>/برنامج الدرج شغال/.test(document.querySelector('[data-dstate]').textContent));
    assert.equal(await page.textContent('[data-dstate]'),'برنامج الدرج شغال على الجهاز ده · منافذ COM الموجودة: COM1، COM6');
    assert.deepEqual(await page.$$eval('[data-dev="dport"] option',o=>o.map(x=>x.value)),['printer','com1','com2','com3','com4','lpt1','com6'],'منافذ فارما فلاي + COM6 اللي على الجهاز');
    assert.deepEqual(await page.$$eval('[data-dev="dprinter"] option',o=>o.map(x=>x.textContent)),['الطابعة الافتراضية للجهاز (Office)','POS-80','Office']);
    await page.check('[data-dev="drawer"]');await page.selectOption('[data-dev="dprinter"]','POS-80');
    await page.$eval('[data-dev="drawer"]',e=>e.scrollIntoView({block:'center'}));await shot('agza-settings-drawer-1366.png');
    await page.click('[data-act="dtest"]');await msg('الإشارة وصلت للدرج');
    assert.deepEqual(drawerHits.filter(h=>h[0]==='/drawer/open').pop()[1],{port:'printer',printer:'POS-80'});
    drawerFail=true;await page.click('[data-act="dtest"]');await msg('يوجد مشكلة فى فتح درج النقدية: POS-80: The printer name is invalid');drawerFail=false;
    await page.selectOption('[data-dev="dport"]','com6');assert.equal(await page.isHidden('[data-dprinter]'),true,'الطابعة بتستخبى مع المنفذ');
    await page.click('[data-act="dtest"]');await msg('الإشارة وصلت للدرج');
    assert.deepEqual(drawerHits.filter(h=>h[0]==='/drawer/open').pop()[1],{port:'com6',printer:'POS-80'});
    assert.equal(await page.evaluate(()=>localStorage.getItem('agza.device.drawer')),null,'لسه ماتحفظش (بيتحفظ مع «حفظ و خروج»)');
    await shot('agza-settings-print-1366.png');
    // «خيارات التشغيل»: أقصى نسبة خصم (MaximumDiscount في فارما فلاي)؛ فوق 100% بيترفض بجملة فارما فلاي
    await page.click('[data-st="run"]');
    assert.equal(await page.getAttribute('[data-f="max_discount"]','placeholder'),'مفيش حد');
    await page.fill('[data-f="max_discount"]','150');await page.click('[data-act="save"]');await msg('لا يمكن ادخال نسبة خصم اكبر من 100%');
    await page.fill('[data-f="max_discount"]','١٠%');   // أرقام عربي وعلامة % بتتشال
    // «أدنى ربح % في خصم الصنف»: ليه حفظ لوحده
    assert.equal(await page.getAttribute('[data-minprofit]','placeholder'),'مفيش حد');
    await page.fill('[data-minprofit]','كتير');await page.click('[data-act="save"]');await msg('«أدنى ربح» رقم من صفر لـ 1000');
    await page.fill('[data-minprofit]','١٥%');
    await shot('agza-settings-minprofit-1366.png');
    // «المبلغ الذى سيبقى بالخزينة» (MoneyLeftInCashDrawer): صفر من الأول، ورقم بس
    assert.equal(await page.inputValue('[data-f="drawer_keep"]'),'0');
    await page.fill('[data-f="drawer_keep"]','كتير');await page.click('[data-act="save"]');await msg('«المبلغ الذى سيبقى بالخزينة» رقم من صفر لأقل من مليون');
    await page.fill('[data-f="drawer_keep"]','١٠٠');
    // «جرد مؤجل» (DefferedCountInventory في فارما فلاي): مقفول من الأول
    assert.equal(await page.isChecked('[data-c="deferred_count"]'),false);await page.check('[data-c="deferred_count"]');
    // «استخدام رقم التعريف فى المبيعات» (UsePinNumberInSales): مقفول من الأول
    assert.equal(await page.isChecked('[data-c="pin_in_sales"]'),false);await page.check('[data-c="pin_in_sales"]');
    // «اظهار الصنف بتقرير النواقص بعد بيعه» (ReorderEnableViaSales): مقفول من الأول
    assert.equal(await page.isChecked('[data-c="reorder_via_sales"]'),false);await page.check('[data-c="reorder_via_sales"]');
    await page.$eval('[data-c="pin_in_sales"]',e=>e.scrollIntoView({block:'center'}));await shot('agza-settings-pin-1366.png');
    await page.$eval('[data-c="reorder_via_sales"]',e=>e.scrollIntoView({block:'center'}));await shot('agza-settings-reorder-1366.png');
    // «أقل عدد حروف لكلمة السر» (فارما فلاي مالوش حد): 8 من الأول، ومن 4 لـ 32
    assert.equal(await page.getAttribute('[data-f="password_min"]','placeholder'),'8');
    await page.fill('[data-f="password_min"]','3');await page.click('[data-act="save"]');await msg('«أقل عدد حروف لكلمة السر» رقم من 4 لـ 32');
    await page.fill('[data-f="password_min"]','٦');
    assert.equal(await page.textContent('[data-noask]'),'1');await page.click('[data-act="noask"]');
    assert.equal(await page.textContent('[data-noask]'),'0');assert.equal(await page.isDisabled('[data-act="noask"]'),true);
    assert.equal(await page.evaluate(()=>localStorage.getItem('agza.noask.taher.sale.print-last')),null,'الرسالة هترجع تظهر');
    await shot('agza-settings-run-1366.png');
    // «الوان النوافذ» و«شفافية النوافذ» و«بالامكان فتح اكثر من نسخة من البرنامج» و«اظهار اعلانات فلاى» (نصايح أجزا): للجهاز ده
    assert.deepEqual([await page.inputValue('[data-dev="skin"]'),await page.inputValue('[data-dev="opacity"]'),await page.isChecked('[data-dev="multi"]'),await page.isChecked('[data-dev="tips"]')],['blue','0',true,true],'زي ما هو من الأول');
    // «الوان النوافذ» و«لمسة اللون»: لبني ودهبي من الأول، وبيتجربوا قدامه أول ما يختار (من غير حفظ)
    const html=()=>page.evaluate(()=>[['royal','modern','classic','side','pos','ribbon'].filter(d=>document.documentElement.classList.contains('ag-d-'+d)).join(),
      document.documentElement.style.getPropertyValue('--accent'),document.documentElement.style.getPropertyValue('--gold')]);
    // «تصميم البرنامج» (2026-12-22): كلاسيك من الأول، و«عصري» معاه «الإضاءة» فاتح أو غامق، وبيتجرب قدامه والشاشة مفتوحة
    assert.deepEqual([await page.$$eval('[data-dev="design"] option',o=>o.map(x=>x.textContent)),await page.inputValue('[data-dev="design"]'),await page.isHidden('.fl-mode')],[['كلاسيك','عصري'],'royal',true]);
    await page.selectOption('[data-dev="design"]','modern');
    assert.deepEqual([(await html())[0],await page.isVisible('.fl-mode'),await page.inputValue('[data-dev="mode"]')],['modern',true,'light']);
    await page.selectOption('[data-dev="mode"]','dark');assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ag-dark')),true);
    await shot('agza-settings-modern-dark-1366.png');
    await page.selectOption('[data-dev="design"]','royal');
    assert.deepEqual([(await html())[0],await page.isHidden('.fl-mode'),await page.evaluate(()=>document.documentElement.classList.contains('ag-dark'))],['royal',true,false],'الغامق للعصري بس');
    assert.deepEqual([await page.inputValue('[data-dev="color"]'),await page.inputValue('[data-dev="touch"]'),await page.isHidden('.fl-own')],['calmsky','gold',true]);
    assert.deepEqual(await html(),['royal','#217bab','#c5a253']);
    // البرتقالي الهادي والفاقع (طلبه: «تزود البرتقالى الهادى و الفاقع كمان»، وبعدها «ده مش برتقالى … الطبقه اللى تحته ماثرة»): غامقهم برتقاني من نفس اللون
    assert.deepEqual((await page.$$eval('[data-dev="color"] option',o=>o.map(x=>x.textContent))).slice(-3),['برتقالي هادي','برتقالي فاقع','لون من اختيارك']);
    await page.selectOption('[data-dev="color"]','orange');
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.style.getPropertyValue('--accent'),document.documentElement.style.getPropertyValue('--deep'),document.documentElement.classList.contains('ag-c-light')]),['#f05a00','#dc5000',true],'برتقالي بغامق برتقالي (مش بني) وكتابة كريمي عليه');
    await page.selectOption('[data-dev="color"]','crimson');
    assert.deepEqual(await html(),['royal','#7d1028','#c5a253'],'اتجرب على طول');
    // «لون من اختيارك» بيفضل زي ما اختاره (طلبه: «جيت اعمل اخضر فوسفورى طلع زيتى»): الزاهي بكتابة غامقة عليه، والكتابة باللون على الأبيض نسخة أغمق
    await page.selectOption('[data-dev="color"]','own');assert.equal(await page.isVisible('.fl-own'),true);
    await page.fill('[data-dev="own"]','#00ff00');
    assert.equal((await html())[1],'#00ff00','اللون نفسه من غير تغميق');
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.classList.contains('ag-c-bright'),document.documentElement.classList.contains('ag-c-light')]),[true,false],'زاهي: كتابة غامقة عليه');
    const ink=await page.evaluate(()=>document.documentElement.style.getPropertyValue('--accent-ink'));
    assert.ok(await page.evaluate(c=>{const L=h=>{const v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4);return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]};return 1.05/(L(c)+0.05)>=4.5},ink),'الكتابة باللون على الأبيض 4.5:1: '+ink);
    assert.match(await page.evaluate(()=>getComputedStyle(document.querySelector('.ag-top')).color),/rgb\(20, 24, 29\)/,'الشريط اللي فوق رمادي وكتابته غامقة مع أي لون');
    await page.selectOption('[data-dev="color"]','crimson');await page.selectOption('[data-dev="touch"]','silver');
    assert.deepEqual(await html(),['royal','#7d1028','#aeb6bf']);
    assert.equal(await page.evaluate(()=>localStorage.getItem('agza.device.look')),null,'لسه ماتحفظش');
    await page.selectOption('[data-dev="skin"]','contrast');await page.selectOption('[data-dev="opacity"]','20');await page.uncheck('[data-dev="multi"]');await page.uncheck('[data-dev="tips"]');
    await page.$eval('[data-dev="color"]',e=>e.scrollIntoView({block:'center'}));await shot('agza-settings-look-1366.png');
    await page.click('[data-st="backup"]');
    assert.equal(await page.inputValue('[data-dir="0"]'),'D:\\AgzaBackups');
    assert.match(await page.textContent('.fl-bstate'),/آخر نسخة \(2026-12-07 23:00\): تم/);
    await page.fill('[data-dir="0"]','');await page.click('[data-act="save"]');await msg('مكان واحد على الأقل');
    await page.fill('[data-dir="0"]','D:\\AgzaBackups');await page.fill('[data-dir="1"]','E:\\Copy');
    await page.selectOption('[data-f="backup_every_hours"]','2');await page.fill('[data-f="backup_keep"]','10');
    // باقي خيارات فارما فلاي: «نسخة احتياطية بعد (دقيقة من لا - عمل على البرنامج)» و«نسخة احتياطية عند الخروج»
    assert.equal(await page.inputValue('[data-f="backup_idle_minutes"]'),'0');assert.equal(await page.isChecked('[data-c="backup_on_exit"]'),false);
    await page.fill('[data-f="backup_idle_minutes"]','٣٠');await page.check('[data-c="backup_on_exit"]');
    await shot('agza-settings-1366.png');
    // لوجو الصيدلية (mylogo.bmp في فارما فلاي): صورة بتتصغر وتتحفظ مع «حفظ و خروج»، وطباعة فاتورة الآجل الكبيرة للجهاز ده
    await page.click('[data-st="main"]');
    await page.setInputFiles('[data-logo]',{name:'logo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpR6wAAAABJRU5ErkJggg==','base64')});
    await page.waitForSelector('[data-logo-img]:not([hidden])');assert.match(await page.getAttribute('[data-logo-img]','src'),/^data:image\/png;base64,/);
    await page.click('[data-st="print"]');await page.check('[data-dev="bigcredit"]');
    await page.click('[data-st="backup"]');
    assert.equal((await page.textContent('[data-act="save"]')).replace(/\s+/g,' ').trim(),'حفظ و خروج F10','زرار فارما فلاي');
    await page.keyboard.press('F10');await page.waitForSelector('.ag-win[data-kind="settings"]',{state:'detached'});   // «حفظ و خروج»
    const sv=last('save_settings')[1].p;
    assert.deepEqual(last('save_min_profit')[1],{p_pct:15},'أدنى ربح اتحفظ');
    assert.match(last('save_logo')[1].p_logo,/^data:image\/png;base64,/,'اللوجو اتحفظ');
    assert.deepEqual(await page.evaluate(()=>window.AgzaReceipt.bigConf()),{credit:true,delivery:false,shift:false,copies:1});
    await page.evaluate(()=>window.AgzaReceipt.saveBig({credit:false,delivery:false}));
    assert.deepEqual(sv.backup_dirs,['D:\\AgzaBackups','E:\\Copy']);assert.equal(sv.backup_every_hours,2);assert.equal(sv.backup_keep,10);
    assert.equal(sv.backup_idle_minutes,30,'الدقايق بالأرقام العربي اتبعتت 30');assert.equal(sv.backup_on_exit,true);
    assert.equal(sv.day_starts_at,5);assert.equal(sv.pharmacy_name,'صيدلية تجربة 2');assert.equal(sv.tel2,'0400000002');
    assert.deepEqual([sv.receipt_after_cash,sv.receipt_after_credit,sv.receipt_copies,sv.receipt_order],[true,false,2,'abc_grouped']);
    assert.deepEqual(sv.receipt_lines,['','','شكرا لزيارتكم','','']);
    assert.equal(sv.max_discount,'10','أقصى نسبة خصم اتبعتت 10');
    assert.equal(sv.drawer_keep,'100','المبلغ اللي بيفضل في الدرج اتبعت 100');
    assert.equal(sv.deferred_count,true,'«جرد مؤجل» اتبعت');assert.equal(sv.pin_in_sales,true,'«رقم التعريف فى المبيعات» اتبعت');assert.equal(sv.reorder_via_sales,true,'«النواقص بعد البيع» اتبعت');
    assert.equal(sv.password_min,6,'أقل عدد حروف اتبعت 6 (أرقام عربي)');
    assert.equal(sv.day_ends_at,23,'«نهاية الشغل» اتبعتت');assert.equal(sv.currency,'SAR','العملة اتبعتت');
    assert.equal(await page.textContent('#pharmacyName'),'صيدلية تجربة 2','اسم الصيدلية فوق اتغير');
    assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('agza.device.drawer'))),{on:true,port:'com6',printer:'POS-80'},'الدرج اتحفظ للجهاز ده');
    assert.deepEqual(JSON.parse(await page.evaluate(()=>localStorage.getItem('agza.device.look'))),
      {v:2,skin:'contrast',opacity:20,multi:false,tips:false,design:'royal',mode:'dark',color:'crimson',own:'#00ff00',touch:'silver'},'شكل البرنامج اتحفظ للجهاز ده');
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ag-contrast')),true,'التباين العالي اتطبق');
    assert.deepEqual(await html(),['royal','#7d1028','#aeb6bf'],'اللون فضل بعد الحفظ');
    assert.equal(await page.getAttribute('meta[name="theme-color"]','content'),'#7d1028');
    for(let i=0;i<50&&!drawerHits.some(h=>h[0]==='/drawer/window');i++)await page.waitForTimeout(100);
    assert.deepEqual(drawerHits.filter(h=>h[0]==='/drawer/window').pop()[1],{opacity:0.8},'الشفافية 20% اتبعتت لبرنامج الجهاز');
    assert.equal(await page.isHidden('#agTip'),true,'النصايح اتقفلت');
    // «خط الجداول» و«مسافة تحت الإيصال»: الكلاس على الصفحة والحفظ للجهاز (من غير ما يغيّر باقي الشكل)
    assert.equal(await page.evaluate(()=>{window.AgzaDevice.save({font:2,bold:true});window.AgzaReceipt.saveGap(0.5);
      return document.documentElement.classList.contains('ag-font-2')&&document.documentElement.classList.contains('ag-font-b')&&window.AgzaReceipt.gapConf()===0.5}),true,'خط كبير وعريض ومسافة نص سنتي');
    await page.evaluate(()=>{window.AgzaDevice.save({font:0,bold:false});window.AgzaReceipt.saveGap(0)});
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ag-font-2')||document.documentElement.classList.contains('ag-font-b')),false,'ورجع عادي');
    // «لون سطر وسطر» و«بيع صامت» للجهاز
    assert.deepEqual(await page.evaluate(()=>{const d=window.AgzaDevice;d.save({zebra:true,mute:true});const on=[document.documentElement.classList.contains('ag-zebra'),d.beep('bad')];d.save({zebra:false,mute:false});
      return on.concat(document.documentElement.classList.contains('ag-zebra'))}),[true,false,false]);
    // «بالامكان فتح اكثر من نسخة» مقفولة: الشباك التاني بيقول إن أجزا مفتوح؛ «اشتغل هنا» بيوقف الأولاني، ومفاتيحه مابتشتغلش
    const pg2=front(await ctx.newPage());pg2.on('pageerror',e=>errs.push(e.message));await pg2.goto(base+'agza.html');
    await pg2.waitForSelector('#agOne');assert.match(await pg2.textContent('#agOne'),/أجزا مفتوح بالفعل في شباك تاني على الجهاز ده/);
    if(shots)await pg2.screenshot({path:path.join(shots,'agza-one-instance-1366.png')});
    await pg2.click('[data-one="here"]');await pg2.waitForSelector('#agOne',{state:'detached'});
    await page.waitForSelector('#agOne');assert.match(await page.textContent('#agOne'),/أجزا اتفتح في شباك تاني على الجهاز ده، والشغل بقى هناك/);
    await page.keyboard.press('Shift+F9');await page.waitForTimeout(300);
    assert.equal(await page.$('.fl-backup'),null,'Shift+F9 ماوصلش للشاشة الواقفة');
    assert.ok(strays.includes('{"opacity":0.8}'),'الشباك التاني بعت الشفافية (اتمسك هنا بدل ما يوصل للجهاز)');
    await page.click('[data-one="here"]');await page.waitForSelector('#agOne',{state:'detached'});await pg2.waitForSelector('#agOne');
    assert.match(await pg2.textContent('#agOne'),/والشغل بقى هناك/);await pg2.close();
    // النصايح ترجع: سطر «نصيحة» تحت المفاتيح، ودوسة = اللي بعدها
    await page.evaluate(()=>window.AgzaDevice.save({skin:'blue',opacity:0,multi:true,tips:true}));
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ag-contrast')),false);
    // تجربة لون من غير «حفظ و خروج»: قفل الشاشة بيرجّع المحفوظ
    await menu('اعدادات فلاى');await page.waitForSelector('[data-st="run"]');await page.click('[data-st="run"]');
    await page.selectOption('[data-dev="color"]','emerald');
    assert.deepEqual(await html(),['royal','#00796b','#aeb6bf']);
    await page.click('.fl [data-act="exit"]');await page.waitForSelector('.ag-win[data-kind="settings"]',{state:'detached'});
    assert.deepEqual(await html(),['royal','#7d1028','#aeb6bf'],'رجع المحفوظ');
    await page.evaluate(()=>window.AgzaDevice.save({design:'classic',color:'calmsky',touch:'gold'}));
    assert.deepEqual(await html(),['royal','#217bab','#c5a253'],'تصميم قديم محفوظ = «ملكي»');
    const tip1=await page.textContent('#agTip');assert.match(tip1,/^نصيحة/);await page.$eval('#agTip',b=>b.click());assert.notEqual(await page.textContent('#agTip'),tip1,'دوسة جابت نصيحة تانية');

    // ---------------- عمل نسخة احتياطية (Shift+F9): الطلب بيروح للجهاز والنتيجة بتظهر لوحدها
    // وشريط تحت زي الشاشة الرئيسية في فارما فلاي: آخر نسخة، و«جاري عمل نسخة احتياطية…» وهي شغالة
    await page.waitForFunction(()=>document.querySelector('#agBackup').textContent==='آخر نسخة احتياطية: 07/12/2026 23:00');
    assert.equal(await page.isVisible('#homeSide #agBackup'),true,'جنب الساعة في الشاشة الرئيسية');
    await shot('agza-home-backup-1366.png');
    await page.keyboard.press('Shift+F9');
    await page.waitForSelector('.fl-backup .fl-dirs li[dir]');
    assert.equal(await page.textContent('.ag-win-bar b'),'عمل نسخة احتياطية');
    assert.deepEqual(await page.$$eval('.fl-dirs li',l=>l.map(x=>x.textContent)),['D:\\AgzaBackups','E:\\Copy']);
    assert.match(await page.textContent('.fl-keep'),/آخر 10 نسخ.*كل 2 ساعة/);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.fl-bstate .ag-wait');
    assert.match(await page.textContent('.fl-bstate .ag-wait'),/هتبدأ في خلال دقيقتين/);
    assert.equal(await page.isDisabled('[data-act="run"]'),true,'مفيش طلب تاني وهو مستني');
    assert.deepEqual(last('request_refresh')[1],{p_kind:'backup'});
    await page.waitForFunction(()=>document.querySelector('#agBackup').textContent==='جاري عمل نسخة احتياطية…');
    await shot('agza-backup-running-1366.png');
    await page.waitForFunction(()=>/2026-12-08 10:05/.test(document.querySelector('.fl-bstate').textContent),null,{timeout:15000});
    await page.waitForFunction(()=>document.querySelector('#agBackup').textContent==='آخر نسخة احتياطية: 08/12/2026 10:05');
    assert.equal(await page.isDisabled('[data-act="run"]'),false);
    await shot('agza-backup-1366.png');

    // ---------------- «الخروج» (Ctrl+Q) زي شباك فارما فلاي «الخروج من فلاى»: خروج / نسخة احتياطية كاملة قبل الخروج / رجــوع
    const exitBtns=()=>page.$$eval('.ag-exit button',l=>l.map(x=>x.textContent));
    const focusedX=()=>page.evaluate(()=>document.activeElement.dataset.x);
    await menu('الخروج');await page.waitForSelector('.ag-exit');
    assert.deepEqual(await exitBtns(),['خروج','عمل نسخة احتياطية كاملة قبل الخروج','رجــوع']);
    assert.equal(await focusedX(),'out');
    assert.equal(await page.textContent('.ag-exit .sa-popbar b'),'الخروج من أجزا');
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-exit',{state:'detached'});
    assert.ok(await page.$('.ag-win'),'Esc = رجوع: الشاشة اللي تحته فاضلة');
    await page.keyboard.press('Control+KeyQ');await page.waitForSelector('.ag-exit');
    await page.keyboard.press('ArrowLeft');assert.equal(await focusedX(),'backup');
    await page.keyboard.press('ArrowLeft');assert.equal(await focusedX(),'back');
    await page.keyboard.press('ArrowLeft');assert.equal(await focusedX(),'out');
    await page.keyboard.press('ArrowRight');assert.equal(await focusedX(),'back');
    await page.keyboard.press('Enter');await page.waitForSelector('.ag-exit',{state:'detached'});
    assert.ok(await page.$('.ag-win'));
    await page.keyboard.press('Control+KeyQ');await page.waitForSelector('.ag-exit');
    await shot('agza-exit-1366.png');
    // ---------------- الخروج بيسجّل وقت الخروج على سطر الدخول
    await page.keyboard.press('Enter');await page.waitForSelector('#login:not(.hidden)');
    assert.equal(await page.$('.ag-exit'),null);
    await page.waitForFunction(()=>true);for(let i=0;i<20&&!last('log_out');i++)await page.waitForTimeout(100);
    assert.deepEqual(last('log_out')[1],{p_log:77});
    // قبل الخروج: «محاولة تعديل الأرصدة السالبة آليا» زي فارما فلاي، لكل الأصناف
    const at=n=>db.calls.findLastIndex(c=>c[0]==='/rpc/'+n);
    assert.deepEqual(last('fix_negative_batches')[1],{});assert.ok(at('fix_negative_batches')<at('log_out'),'الظبط قبل الخروج');

    // ---------------- سامي: قوايمه بندين بس (مبيعات ومرتجعات)، والباقي مستخبي ومفتاحه مابيعملش حاجة
    await login('sami','test-pass-2');
    await page.waitForFunction(()=>document.querySelectorAll('.ag-menu.ag-hide').length>0);
    const shown=await page.$$eval('.ag-menu:not(.ag-hide) .ag-menu-btn',b=>b.map(x=>x.textContent.trim()));
    assert.deepEqual(shown,['ملفات','مبيعات','مساعدة']);
    const files=await page.$$eval('.ag-menu[data-menu="0"] .ag-drop > .ag-item:not(.ag-hide) span',s=>s.map(x=>x.textContent));
    assert.deepEqual(files,['تغيير كلمة السر','الدخول كمستخدم آخر','الخروج']);
    const sales=await page.$$eval('.ag-menu[data-menu="2"] .ag-drop .ag-item:not(.ag-hide):not(.ag-has-sub) span',s=>s.map(x=>x.textContent));
    // «مبيعات نقدية لم تسدد» بتبان مع «تسجيل مبيعات»: اللي بيبيع بيستلم باقي «المبيعات المحفوظة» (الدفعة 108)
    assert.deepEqual(sales,['تسجيل مبيعات','تسجيل مرتجعات','مبيعات نقدية لم تسدد']);
    await page.keyboard.press('Shift+F11');await page.keyboard.press('Shift+F9');await page.keyboard.press('Shift+F3');
    assert.equal(await page.$('.ag-win'),null,'المفاتيح اللي مش من قوايمه مابتفتحش حاجة');
    // بس بتطلّع رسالة فارما فلاي في شريط الرسايل تحت (جرد الخزينة بحروفها)
    assert.match(await page.textContent('#agMsg'),/^غير مسموح لك بفتح «.+»$/);
    await page.keyboard.press('Control+KeyD');
    assert.equal(await page.textContent('#agMsg'),'غير مسموح لك بجرد الخزينة');
    assert.equal(await page.$('.ag-win'),null);
    assert.equal(await page.textContent('#agBackup'),'','حالة النسخ للمالك والمدير بس');
    await shot('agza-denied-msg-1366.png');
    // الأسهم بتتنط القوايم المستخبية
    await page.click('.ag-menu[data-menu="0"] .ag-menu-btn');await page.keyboard.press('ArrowLeft');
    assert.equal(await page.isVisible('.ag-menu[data-menu="2"] .ag-drop'),true,'من «ملفات» لـ«مبيعات» على طول');
    await page.keyboard.press('Escape');
    await shot('agza-limited-1366.png');
    // ---------------- «تغيير كلمة السر» زي شاشة فارما فلاي: أي مستخدم لنفسه، القديمة لازم، Enter = الخانة اللي بعدها
    await menu('تغيير كلمة السر');await page.waitForSelector('.ag-pw');
    assert.deepEqual(await page.$$eval('.ag-pw .sa-f span',s=>s.map(x=>x.textContent)),['كلمة السر القديمة','كلمة السر الجديدة','ادخل كلمة السر مرة اخرى']);
    const focusId=()=>page.evaluate(()=>document.activeElement.id);
    const pwMsg=t=>page.waitForFunction(x=>((document.querySelector('.ag-pw-msg')||{}).textContent||'').includes(x),t);
    assert.equal(await focusId(),'pwOld');
    await page.keyboard.type('wrong-old-9');await page.keyboard.press('Enter');assert.equal(await focusId(),'pwNew');
    await page.keyboard.type('new-pass-22');await page.keyboard.press('Enter');assert.equal(await focusId(),'pwNew2');
    await page.keyboard.type('new-pass-23');await page.keyboard.press('Enter');
    await pwMsg('مش زي بعض');assert.equal(last('change_password'),undefined,'ماسألش الدفتر');
    await page.fill('#pwNew2','new-pass-22');await page.keyboard.press('Enter');
    await pwMsg('كلمة السر القديمة غير صحيحة');assert.equal(await focusId(),'pwOld');
    await page.fill('#pwOld','test-pass-2');await page.focus('#pwNew2');await page.keyboard.press('Enter');
    await pwMsg('اتغيرت كلمة السر');
    assert.deepEqual(last('change_password')[1],{p_old:'test-pass-2',p_new:'new-pass-22'});
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/"token":"tok-new"/.test(localStorage.getItem(k)))),true,'الجهاز ده خد المفتاح الجديد ومطلعش');
    assert.equal(await page.isVisible('#login'),false);
    await shot('agza-passwd-1366.png');
    await page.click('[data-pw-exit]');await page.waitForSelector('.ag-pw',{state:'detached'});
    // من غير «عمل نسخة احتياطية» في قوايمه: الشباك من غير زرار النسخة
    await menu('الخروج');await page.waitForSelector('.ag-exit');assert.deepEqual(await exitBtns(),['خروج','رجــوع']);
    await page.click('.ag-exit [data-x="out"]');await page.waitForSelector('#login:not(.hidden)');
    // «نسخة احتياطية عند الخروج» متعلّمة: «خروج» طلب نسخة لوحده (حتى من غير بند النسخ في قوايمه)
    assert.ok(db.calls.some(c=>c[0]==='/rpc/exit_backup'));assert.match(await page.textContent('#loginErr'),/اتطلبت نسخة احتياطية كاملة/);

    // ---------------- رنا: صيدلانية من غير تحديد قوايم: بتشوف البنود، بس الشاشات دي للمالك والمشرف
    await login('rana','test-pass-3');
    await menu('برنامج المستخدمين');
    assert.match(await page.textContent('.ag-win-body'),/للمالك والمشرف/);
    assert.equal(db.calls.some(c=>c[2]===RANA&&c[0]==='/rpc/user_list'),false,'ماسألتش الدفتر أصلًا');
    await menu('الخروج');await page.click('.ag-exit [data-x="out"]');await page.waitForSelector('#login:not(.hidden)');

    // ---------------- 412: المستخدمين وكارت الموظف من غير سحب للجنب
    await page.setViewportSize({width:412,height:915});
    await login('taher','test-pass-1');
    await menu('برنامج المستخدمين');await page.waitForSelector('.fl-list tbody tr[data-k]');
    let w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'المستخدمين: مفيش سحب للجنب '+w);
    await shot('agza-users-412.png');
    await page.click('.fl-list tr[data-k="2"]');await page.click('[data-act="menus"]');await page.waitForSelector('.fl-bar');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'تحديد القوائم: '+w);
    await shot('agza-menus-412.png');
    await page.keyboard.press('Escape');await noPop();
    // تعديل مستخدم بالصلاحيات على الموبايل: مفيش سحب للجنب
    await page.click('[data-act="edit"]');await page.waitForSelector('.sa-pop [data-perm="sales_discount"]');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'شباك المستخدم بالصلاحيات: '+w);
    await shot('agza-user-perms-412.png');
    await page.keyboard.press('Escape');await noPop();
    await page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.0"]').click()});
    await page.waitForSelector('.fl-list tbody tr[data-k]');
    await page.click('.fl-list tr[data-k="0"]');await page.click('[data-act="edit"]');await page.waitForSelector('.sa-pop [data-f="name"]');
    await page.keyboard.press('F4');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'كارت الموظف: '+w);
    await shot('agza-empcard-412.png');
    await page.keyboard.press('Escape');
    await menu('اعدادات فلاى');await page.waitForSelector('[data-f="pharmacy_name"]');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'الإعدادات: '+w);
    await shot('agza-settings-412.png');
    await page.click('[data-st="backup"]');w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'خيارات النسخ: '+w);
    await shot('agza-settings-backup-412.png');
    await menu('تغيير كلمة السر');await page.waitForSelector('.ag-pw');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'تغيير كلمة السر: '+w);
    await shot('agza-passwd-412.png');
    // «عمل نسخة احتياطية كاملة قبل الخروج»: بيطلب النسخة وبعدين يخرج
    const asks=()=>db.calls.filter(c=>c[0]==='/rpc/request_refresh').length,n0=asks();
    await page.keyboard.press('Control+KeyQ');await page.waitForSelector('.ag-exit');
    w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'شباك الخروج: '+w);
    await shot('agza-exit-412.png');
    await page.click('.ag-exit [data-x="backup"]');await page.waitForSelector('#login:not(.hidden)');
    assert.equal(asks(),n0+1);assert.deepEqual(last('request_refresh')[1],{p_kind:'backup'});
    assert.ok(db.calls.findLastIndex(c=>c[0]==='/rpc/fix_negative_batches')<db.calls.findLastIndex(c=>c[0]==='/rpc/request_refresh'),'الظبط قبل النسخة');
    assert.match(await page.textContent('#loginErr'),/اتطلبت نسخة احتياطية كاملة/);

    assert.equal(await page.evaluate(()=>/بوت|دكتور/.test(document.body.innerText)),false);
    assert.deepEqual(errs,[],'no page errors');
    console.log('PASS: agza files menu (users, menus, login report, jobs, employees, delivery, settings, backup, change password, limited menus, 412)');
  }catch(e){console.error('FAIL: agza files\n',e);process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
