// «أجزا» (2026-12-19): «تسجيلات الشاشة». الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة: مفيش PostgreSQL ولا أي طلب بره.
// بيجرب: الكاشير مالوش بند «تسجيلات الشاشة» وشغله بيتسجل (واللي مكتوب في خانة كلمة السر لأ)، آخر حتة بتتبعت عند الخروج وعند إن الشباك
// يستخبى، المالك بيشوف الجلسة ويشغّلها (إطار من غير سكريبت)، وقف/تشغيل/لقطة لقطة/Esc، وقفل التسجيل من الشاشة. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const SECRET='SECRET-zz-9137';
const USERS={boss:{token:'tok-own',name:'مالك تجربة',role:'owner',id:'u-own',pw:'test-pass-1'},sara:{token:'tok-cash',name:'سارة',role:'cashier',id:'u-cash',pw:'test-pass-2'}};
function fakeBooks(){
  const db={on:true,days:30,saves:[],sets:[],states:0};
  const items={301:{id:301,name_en:'DEMO AMOX 1G 14TAB'},302:{id:302,name_en:'DEMO COUGH SYRUP'}};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){const x=USERS[body.username];return x&&x.pw===body.password?json(200,{token:x.token,name:x.name,role:x.role}):json(401,{error:'غلط'})}
    const me=Object.values(USERS).find(x=>'Bearer '+x.token===auth);
    if(!me)return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',lines:['','','','',''],after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:0,pay_methods:[]});
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/rpc/pos_item'){const it=items[String(body.q).trim()];
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:null,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:20,variable_price:false,pass_through:false,
        track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:5,batches:[{batch_id:it.id*10,expiry:'2028-06-30',qty:5}],supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
    // التسجيل
    if(p==='/rpc/screenrec_state'){db.states++;return json(200,Object.assign({on:db.on,days:db.days},me.role==='owner'?{mb:0.2}:{}))}
    if(p==='/rpc/screenrec_save'){if(!db.on)return json(200,{on:false});db.saves.push(Object.assign({user:me.id},body.p));return json(200,{on:true})}
    if(me.role!=='owner'&&/^\/rpc\/screenrec_/.test(p))return json(403,{message:'مش مسموح'});
    if(p==='/rpc/screenrec_set'){db.sets.push(body.p);db.on=body.p.on;db.days=body.p.days;return json(200,{on:db.on,days:db.days,mb:0.2})}
    if(p==='/rpc/screenrec_list'){const day=body.p.day||new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
      const parts=db.saves.filter(s=>!body.p.user||s.user===body.p.user).map(s=>({tab:s.tab,seq:s.seq,user:s.user,from:s.from,to:s.to,frames:s.frames})).sort((a,b)=>a.from-b.from||a.seq-b.seq);
      return json(200,{day,users:Object.values(USERS).filter(x=>db.saves.some(s=>s.user===x.id)).map(x=>({id:x.id,name:x.name})),parts})}
    if(p==='/rpc/screenrec_get'){const s=db.saves.find(s=>s.tab===body.p_tab&&s.seq===body.p_seq);return json(200,s?{z:s.z,data:s.data}:null)}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}
const textOf=s=>{const b=Buffer.from(s.data,'base64');return (s.z?zlib.gunzipSync(b):b).toString('utf8')};
// كل لقطة كاملة بعد تطبيق الفروق
function frames(s){let html='';return JSON.parse(textOf(s)).f.map(f=>(html=f.h!=null?f.h:html.slice(0,f.p)+f.m+html.slice(html.length-f.s)))}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(user)=>{await page.waitForSelector('#login:not(.hidden)');await page.fill('#loginUser',user);await page.fill('#loginPass',USERS[user].pw);
      await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const recording=()=>page.waitForFunction(()=>window.AgzaRec.on());
    const item=()=>page.$('#menubar .ag-item[data-kind="screenrec"]:not(.ag-hide)');
    const openRec=()=>page.evaluate(()=>document.querySelector('#menubar .ag-item[data-kind="screenrec"]').click());
    const openPw=()=>page.evaluate(()=>document.querySelector('#menubar .ag-item[data-kind="passwd"]').click());
    const until=async(f,msg)=>{for(let i=0;i<60;i++){if(f())return;await page.waitForTimeout(100)}assert.fail(msg)};
    await page.goto(base+'agza.html');

    // ---- الكاشير: مالوش البند، وشغله بيتسجل
    await login('sara');await recording();
    assert.equal(await item(),null,'«تسجيلات الشاشة» مش للكاشير');
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.keyboard.type('301');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.waitForTimeout(700);
    // الشباك استخبى (اتصغّر أو بيتقفل): اللي لسه ماتبعتش بيروح حالًا من غير ضغط
    const n0=db.saves.length;
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden});
    await until(()=>db.saves.length>n0,'ماتبعتش لما الشباك استخبى');
    const hid=db.saves[n0];assert.equal(hid.z,false);assert.equal(hid.user,'u-cash');
    assert.match(frames(hid).pop(),/DEMO AMOX 1G 14TAB/);
    // خانة كلمة السر: مابتتسجلش
    await openPw();await page.waitForSelector('#pwOld');await page.click('#pwOld');await page.keyboard.type(SECRET);await page.waitForTimeout(700);
    await page.click('[data-pw-exit]');await page.waitForFunction(()=>!document.querySelector('#pwOld'));
    // صنف تاني وبعده خروج على طول: آخر حتة بتتبعت
    await page.waitForSelector('#saCode');
    await page.fill('#saCode','302');await page.press('#saCode','Enter');await page.waitForFunction(()=>/DEMO COUGH SYRUP/.test(document.querySelector('.sa-rows').textContent));
    await page.waitForTimeout(700);
    // الخروج ممنوع وفيه بيع مفتوح: الفاتورة المحفوظة بتتفضى قبله (هنا بنختبر إرسال التسجيل)
    await page.evaluate(()=>{Object.keys(localStorage).filter(k=>k.startsWith('agza.bills.')).forEach(k=>localStorage.removeItem(k))});
    await page.keyboard.press('Control+KeyQ');await page.click('.ag-exit [data-x="out"]');await page.waitForSelector('#login:not(.hidden)');
    await until(()=>db.saves.length>=2&&db.saves.some(s=>/DEMO COUGH SYRUP/.test(textOf(s))),'آخر حتة ماتبعتتش عند الخروج');
    assert.equal(await page.evaluate(()=>window.AgzaRec.on()),false,'بعد الخروج مفيش تسجيل');
    const all=db.saves.map(textOf).join('\n');
    assert.ok(!all.includes(SECRET),'كلمة السر اتسجلت');
    assert.ok(db.saves.map(frames).flat().some(h=>/id="pwOld"[^>]*value="••••"|value="••••"[^>]*id="pwOld"/.test(h)),'خانة كلمة السر متخبية');
    assert.ok(db.saves.every(s=>s.user==='u-cash'));
    const n=db.saves.length;await page.click('#loginUser');await page.keyboard.type('abc');await page.waitForTimeout(700);
    assert.equal(db.saves.length,n,'شاشة الدخول مابتتسجلش');

    // ---- المالك: القايمة والتشغيل
    await page.fill('#loginUser','');await login('boss');await recording();
    assert.ok(await item(),'«تسجيلات الشاشة» للمالك');
    await openRec();await page.waitForSelector('.rc-list tr[data-k]');
    await page.waitForFunction(()=>document.querySelector('.rc-enabled').checked&&document.querySelector('.rc-days').value==='30');
    assert.match(await page.textContent('.rc-mb'),/أقل من 1 ميجا/);
    const rows=await page.$$eval('.rc-list tbody tr',t=>t.map(r=>r.children[0].textContent));
    assert.ok(rows.includes('سارة'),'جلسة الكاشير في القايمة: '+rows);
    await shot('screenrec-list-1366');
    await page.click('.rc-list tr[data-k="'+rows.indexOf('سارة')+'"]');
    await page.waitForFunction(()=>/\d+ \/ \d+/.test(document.querySelector('.rc-time').textContent));
    const total=Number((await page.textContent('.rc-time')).split('/')[1]);
    assert.ok(total>=3,'لقطات: '+total);
    assert.equal(await page.getAttribute('.rc-play iframe','sandbox'),'allow-same-origin','الإطار من غير سكريبت');
    const inFrame=()=>page.evaluate(()=>{const d=document.querySelector('.rc-play iframe').contentDocument;return d.body.textContent+' '+[...d.querySelectorAll('input')].map(i=>i.value).join(' ')});
    const seek=async k=>{await page.evaluate(k=>{const s=document.querySelector('.rc-seek');s.value=k;s.dispatchEvent(new Event('input',{bubbles:true}))},k);
      await page.waitForFunction(k=>document.querySelector('.rc-time').textContent.includes((k+1)+' / '),k)};
    await seek(total-1);assert.match(await inFrame(),/DEMO COUGH SYRUP/);
    await seek(0);assert.equal(await page.textContent('[data-r="toggle"]'),'▶ تشغيل','السحب بيوقّف');
    await page.click('[data-r="next"]');await page.waitForFunction(()=>/ 2 \/ /.test(document.querySelector('.rc-time').textContent));
    await page.click('[data-r="prev"]');await page.waitForFunction(()=>/ 1 \/ /.test(document.querySelector('.rc-time').textContent));
    await page.selectOption('.rc-speed','8');await page.click('[data-r="toggle"]');
    await page.waitForFunction(n=>document.querySelector('.rc-time').textContent.includes(n+' / '+n),total,{timeout:20000});
    await page.waitForFunction(()=>document.querySelector('[data-r="toggle"]').textContent==='▶ تشغيل');
    const box=await page.evaluate(()=>{const r=document.querySelector('.rc-screen').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.bottom),r.width,innerWidth,innerHeight]});
    assert.ok(box[0]>=0&&box[1]<=box[4]&&box[2]<=box[5]&&box[3]>900,'التسجيل كبير وجوه الشاشة: '+box);
    await shot('screenrec-play-1366');
    await page.setViewportSize({width:412,height:860});await seek(total-1);
    const b412=await page.evaluate(()=>{const r=document.querySelector('.rc-screen').getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]});
    assert.ok(b412[0]>=0&&b412[1]<=412,'على 412: '+b412);
    await shot('screenrec-play-412');
    await page.setViewportSize({width:1366,height:768});
    await page.keyboard.press('Escape');await page.waitForSelector('.rc-list:not(.hidden)');
    assert.ok(await page.isVisible('.ag-win[data-kind="screenrec"]'),'Esc بيرجع للقايمة مش بيقفل الشاشة');
    // وأنت فاتح التسجيلات مفيش تسجيل لشاشتها
    const before=db.saves.length;await page.click('.rc-hint');await page.waitForTimeout(700);await page.evaluate(()=>window.AgzaRec.flush());await page.waitForTimeout(500);
    assert.ok(!db.saves.slice(before).some(s=>/rc-list/.test(textOf(s))),'شاشة التسجيلات مابتتسجلش');
    // قفل التسجيل من الشاشة
    await page.click('.rc-enabled');await until(()=>db.sets.length===1,'ماتقفلش');
    assert.deepEqual(db.sets[0],{on:false,days:30});
    await page.waitForFunction(()=>!window.AgzaRec.on());
    assert.match(await page.textContent('.rc-msg'),/التسجيل اتقفل/);

    assert.deepEqual(errs,[],'أخطاء في الصفحة');
    console.log('PASS: agza.html «تسجيلات الشاشة»: cashier recorded (no menu item, password hidden, sent on hide and logout), owner lists and replays, stops it');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
