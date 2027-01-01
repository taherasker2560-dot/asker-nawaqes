// «أجزا» (2027-01-01): الشاشات بتظبط نفسها على أي مقاس (agza/app/fit.js). شاشة صغيرة أو صفحة مكبّرة كانت بتخنق اسم الصنف: سطر واحد واخد نص الشاشة.
// بيجرب «كلاسيك» و«عصري» على مقاسات من 1536 لحد 640: اسم الصنف واخد حقه، السطر قصير، الأصناف كتير، مفيش سكرول بالعرض، ومفيش حاجة برة الشباك.
// وكمان: سحب الشباك ماشي مع الماوس، القايمة والشباك الصغير جوه الشاشة، الرجوع للمقاس الكبير من غير أثر، الطباعة بمقاسها، والموبايل زي ما هو. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const ITEMS=[{id:301,name_en:'DEMO ALPHA TAB',name_ar:'ديمو ألفا',pack_parts:3,price:30,onhand:7,batches:[{batch_id:1,expiry:'2029-03-31',qty:7}]},
  {id:302,name_en:'DEMO BETA SYRUP',name_ar:'ديمو بيتا',pack_parts:1,price:12.5,onhand:2,batches:[{batch_id:2,expiry:'2029-05-31',qty:2}]}];
function books(route,o){
  const u=new URL(route.request().url()),p=u.pathname.replace(/^\/rest\/v1/,''),body=route.request().postData()?JSON.parse(route.request().postData()):null;
  const json=(j,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(j)});
  o.calls.push(p);
  if(p==='/rpc/login')return json(o.role==='cashier'?{token:'tok-2',name:'كاشير تجربة',role:'cashier',perms:{sell_zero_stock:false}}:{token:'tok-1',name:'م. تجربة',role:'owner'});
  if(p==='/settings')return json([{pharmacy_name:'صيدلية تجربة'}]);
  if(p==='/v_about')return json([{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
  if(p==='/rpc/receipt_info')return json({pharmacy_name:'صيدلية تجربة',lines:['','','','',''],pay_methods:[]});
  if(p==='/rpc/home_counts')return o.old?json({message:'not found'},404):json({day:'2026-12-22',sales:41,last_at:new Date(Date.now()-4*60000).toISOString(),deliveries:3,expiring:o.role==='cashier'?null:6});
  if(p==='/rpc/home_shortages')return o.old?json({message:'not found'},404):json(19);
  if(p==='/rpc/pos_item'){const i=ITEMS.find(x=>String(x.id)===String(body.q).trim());
    return json(i?{...i,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,supplier:'مخزن تجربة',expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
  if(p.startsWith('/rpc/'))return json(null);
  return json([]);
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts()),errs=[],shots=process.env.AGZA_SHOTS||'';
  const open=async(w,h,look={},o={})=>{
    o.calls=[];
    const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
    await c.addInitScript(l=>{if(!localStorage.getItem('agza.device.look'))localStorage.setItem('agza.device.look',JSON.stringify(l))},{v:2,skin:'blue',opacity:0,multi:true,tips:true,design:'modern',color:'calmsky',own:'#217bab',touch:'gold',...look});
    await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.port===String(srv.address().port)&&u.pathname.startsWith('/rest/v1/'))return books(route,o);
      if(u.hostname==='127.0.0.1'&&u.port===String(srv.address().port))return route.continue();return route.abort()});
    const page=await c.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errs.push(e.message));
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','demo');await page.fill('#loginPass','demo-pass');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    return {c,page,o};
  };
  const cls=page=>page.evaluate(()=>['royal','modern'].filter(d=>document.documentElement.classList.contains('ag-d-'+d)).concat(document.documentElement.classList.contains('ag-dark')?['dark']:[]).join(' '));
  const box=(page,s)=>page.$eval(s,e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.left),r:Math.round(b.right),y:Math.round(b.top),b:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)}});
  const css=(page,s,k)=>page.$eval(s,(e,k)=>getComputedStyle(e)[k],k);
  const shot=(page,n)=>shots?page.screenshot({path:path.join(shots,n)}):null;
  const add=async(page,code)=>{const n=await page.locator('.ag-slot.on .sa-rows tr').count();await page.fill('#saCode',code);await page.keyboard.press('Enter');await page.waitForFunction(n=>document.querySelectorAll('.ag-slot.on .sa-rows tr').length===n+1,n)};
  try{
    const LONG=['DEMO LONG NAME FORTE 600 MG/42.9 MG 75 ML SUSP.','DEMO ACUTE HEAD COLD 24 F.C. TABS'];
    const PIC='<img alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E">';
    const dress=page=>page.evaluate(([LONG,PIC])=>{document.querySelectorAll('.ag-slot.on .sa-rows tr').forEach((r,i)=>{const n=r.querySelector('td.sa-name');if(!n)return;n.querySelector(':scope > span').textContent=LONG[i%2];const p=n.querySelector('.ph');p.className='ph';p.removeAttribute('data-ph');p.innerHTML=PIC})},[LONG,PIC]);
    // كل الأرقام بمساحة البرنامج نفسه (بعد الظبط)، وreal = بكسلات الشاشة
    const look=page=>page.evaluate(()=>{const g=document.querySelector('.ag-slot.on .sa-grid'),rows=[...document.querySelectorAll('.ag-slot.on .sa-rows tr')].filter(r=>r.querySelector('td.sa-name')),b=e=>e.getBoundingClientRect(),w=b(document.querySelector('.ag-slot.on .ag-win'));
      return {s:window.AgzaFit.scale,name:Math.round(b(rows[0].querySelector('td.sa-name')).width),pic:Math.round(b(rows[0].querySelector('.ph')).width),row:Math.max(...rows.map(r=>Math.round(b(r).height))),grid:Math.round(b(g).height),over:g.scrollWidth-g.clientWidth,win:[w.left>=-1,w.right<=innerWidth+1],
        cut:[...g.querySelectorAll('thead th')].filter(x=>b(x).width<18||x.scrollWidth>x.clientWidth+1).length,side:document.scrollingElement.scrollWidth-document.documentElement.clientWidth}});
    const SIZES=[[1536,790],[1366,768],[1248,770],[1248,618],[998,618],[960,1040],[832,515],[640,480]];
    for(const design of ['royal','modern']){
      const {c,page}=await open(1536,790,{design}),lap={};
      await page.evaluate(()=>window.AgzaApp.open('sales'));await page.waitForSelector('.ag-slot.on #saCode');await add(page,'301');await add(page,'302');
      for(const [w,h] of SIZES){
        await page.setViewportSize({width:w,height:h});await page.waitForTimeout(120);await dress(page);
        const r=await look(page),at=design+' '+w+'x'+h+' '+JSON.stringify(r);
        assert.ok(r.name>=200&&r.pic>=18,'اسم الصنف وصورته واخدين حقهم: '+at);
        assert.ok(r.row<=90&&r.grid>=r.row*2,'السطر قصير والجدول شايل أصناف: '+at);
        assert.deepEqual([r.over,r.cut,r.win],[0,0,[true,true]],'الأعمدة كلها باينة والشباك جوه الشاشة: '+at);
        assert.ok(r.side<=0,'الصفحة مابتتسحبش بالعرض: '+at);
        assert.ok(w===1536||(design==='modern'&&w===1366)?r.s===1:r.s<1&&r.s>=0.42,'المقاس: '+at);
        // «كلاسيك» على شاشة أصغر = نفس رسمة شاشة 1536 بالظبط، فبيشيل نفس عدد الأصناف أو أكتر (كلامه 2027-01-01 «الشاشات كبيرة زياده عن اللزوم و مكان الاصناف ميشيلش عدد كويس زى اللاب»)
        if(w===1536){lap.grid=r.grid;lap.row=r.row}
        if(design==='royal'&&w>=998)assert.ok(r.grid>=lap.grid*0.9&&r.row<=lap.row+1,'عدد الأصناف زي الشاشة الكبيرة: '+lap.grid+' '+at);
        await shot(page,'agza-fit-'+design+'-'+w+'x'+h+'.png');
      }
      // رجع كبير: مفيش أي أثر
      await page.setViewportSize({width:1536,height:790});await page.waitForTimeout(120);
      assert.deepEqual(await page.evaluate(()=>[AgzaFit.scale,document.getElementById('agFit').textContent,innerWidth,innerHeight,matchMedia('(min-width: 900px)').matches]),[1,'',1536,790,true]);

      await page.setViewportSize({width:998,height:618});await page.waitForTimeout(120);
      const k=await page.evaluate(()=>AgzaFit.scale);assert.ok(k<0.9);
      assert.ok(await page.evaluate(()=>innerWidth)>=1230&&await page.evaluate(()=>matchMedia('(min-width: 1200px)').matches),'الشاشات بتشوف المساحة الجديدة');
      // الماوس والشباك بنفس المقياس: السحب بيمشي مع الماوس بالظبط
      if(design==='royal'){
        await page.evaluate(()=>window.AgzaApp.open('suppliers'));await page.waitForSelector('.ag-slot.on .ag-win[data-kind="suppliers"] .cd-gridwrap');await page.waitForTimeout(150);
        const bar=page.locator('.ag-slot.on .ag-win[data-kind="suppliers"] .ag-win-bar b').first(),win=page.locator('.ag-slot.on .ag-win[data-kind="suppliers"]');
        const t=await bar.boundingBox(),p0=await win.boundingBox();
        await page.mouse.move(t.x+t.width/2,t.y+t.height/2);await page.mouse.down();await page.mouse.move(t.x+t.width/2+10,t.y+t.height/2+12,{steps:4});await page.mouse.up();
        const p1=await win.boundingBox();
        assert.ok(Math.abs(p1.y-p0.y-12)<=3,'الشباك مشي مع الماوس: '+JSON.stringify([p0,p1]));
        await page.evaluate(()=>window.AgzaApp.open('sales'));await page.waitForSelector('.ag-slot.on #saCode');
      }
      // قايمة من فوق (أو من الجنب) والشباك الصغير: جوه الشاشة كلهم (ببكسلات الشاشة)
      const inside=async(sel,what)=>{const b=await page.locator(sel).first().boundingBox();assert.ok(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=999&&b.y+b.height<=619,what+' برة الشاشة: '+design+' '+JSON.stringify(b))};
      const menus=page.locator('.ag-menu-btn');
      for(let i=0;i<await menus.count();i++){await menus.nth(i).click();await page.waitForTimeout(60);const open=page.locator('.ag-drop:visible').first();if(await open.count()){const b=await open.boundingBox();assert.ok(b.x>=-1&&b.x+b.width<=999&&b.y+b.height<=619,'قايمة '+i+' برة الشاشة: '+design+' '+JSON.stringify(b))}}
      await page.evaluate(()=>window.AgzaApp.open('sales'));await page.waitForSelector('.ag-slot.on #saCode');await page.focus('.ag-slot.on #saCode');await page.keyboard.press('F2');await page.waitForSelector('.sa-pop');await inside('.sa-pop','شباك الخصم');await page.keyboard.press('Escape');

      // الورق بمقاسه: قبل الطباعة الصفحة بترجع بحجمها، وبعدها بتتظبط تاني
      const print=await page.evaluate(()=>{const z=()=>getComputedStyle(document.documentElement).zoom,m=()=>[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch(e){return []}}).filter(r=>r.media&&/900px/.test(r.media.mediaText)).length;
        const a=[z(),m()];window.dispatchEvent(new Event('beforeprint'));const b=[z(),m()];window.dispatchEvent(new Event('afterprint'));return [a,b,[z(),m()]]});
      assert.ok(Number(print[0][0])<1&&Number(print[1][0])===1&&print[1][1]>5&&JSON.stringify(print[0])===JSON.stringify(print[2]),'الطباعة: '+JSON.stringify(print));
      // الطباعة الحقيقية من المتصفح: وقتها الصفحة بحجمها
      await page.evaluate(()=>{window.__bp=[];addEventListener('beforeprint',()=>__bp.push(AgzaFit.scale))});await page.pdf();assert.deepEqual(await page.evaluate(()=>[__bp,AgzaFit.scale<1]),[[1],true],'وقت الطباعة');
      // ورقة اللاصقة والإيصال (iframe تحت body): المليمتر مليمتر، مش مصغّر مع الشاشة
      const paper=await page.evaluate(()=>{const f=document.createElement('iframe');document.body.appendChild(f);f.contentDocument.body.innerHTML='<div style="width:38mm"></div>';const r=[f.contentWindow.devicePixelRatio/devicePixelRatio,f.contentDocument.querySelector('div').getBoundingClientRect().width];f.remove();return r});
      assert.ok(Math.abs(paper[0]-1)<0.001&&Math.abs(paper[1]-143.6)<0.1,'ورقة الطباعة بمقاسها: '+paper);
      await c.close();
    }
    // الموبايل بترتيبه زي ما هو
    const m=await open(412,860);assert.deepEqual(await m.page.evaluate(()=>[AgzaFit.scale,document.getElementById('agFit').textContent,innerWidth]),[1,'',412]);await m.c.close();
    // أي مقاس جديد في الـCSS لازم يمشي مع الظبط: calc(N * var(--vh, 1vh))، مش Nvh
    for(const f of fs.readdirSync(path.join(repo,'agza','app')).filter(f=>f.endsWith('.css'))){
      const raw=fs.readFileSync(path.join(repo,'agza','app',f),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/var\(--v[hw], 1v[hw]\)/g,'').match(/[\d.]+v[hw]\b/g);
      assert.equal(raw,null,f+': اكتبها calc(N * var(--vh, 1vh)) عشان تتظبط مع الشاشة: '+raw);
    }
    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');console.log('agza-fit OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
