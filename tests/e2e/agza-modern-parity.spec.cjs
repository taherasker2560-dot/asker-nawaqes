// «أجزا» (2026-12-22): كل اللي بيبان في «كلاسيك» لازم يبان في «عصري». صاحب الصيدلية لقى عمود الضريبة واختصارات ناقصة من «عصري»
// («فيه حاجات مبتظهرش فى العصرى اختصارات و عواميد زى الضريبه فى المبيعات»)، فالاختبار ده بيفتح نفس الشاشة بالتصميمين جنب بعض بنفس
// الدفتر المزيّف وبيقارن اللي العين شايفاه: عناوين الأعمدة، أسماء المفاتيح، الزراير، الخانات، والكلام.
// بيمشي على: الرئيسية، القوايم مفتوحة، كل شاشات القوايم، البيع والمرتجع بأصناف وكل شباك صغير فيهم، والمشتريات ومرتجعها بأصناف.
// وفي «عصري» بيتأكد إن مفيش زرار أو عنوان مقصوص أو بره الشاشة على 3 مقاسات. دفاتر الاختبار بتاعة اختبار البيع واختبار المشتريات.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
// نفس الدفتر المزيّف بتاع الاختبار التاني (الدالة fakeBooks لوحدها، من غير ما الاختبار يشتغل)، ومعاها الثوابت اللي فوقها
function booksOf(spec){const t=fs.readFileSync(path.join(__dirname,`agza-${spec}.spec.cjs`),'utf8'),a=t.indexOf('function fakeBooks()'),z=t.indexOf('\n}\n',a)+3,h=t.indexOf('function launchOpts()');
  assert.ok(a>0&&z>a&&h>0&&h<a,'fakeBooks في '+spec);const head=t.slice(t.indexOf('\n',h)+1,a);return new Function('assert','require',head+t.slice(a,z)+';return fakeBooks')(assert,require)}
// اللي متشال من المقارنة عن قصد: عنوان الشباك (اسم الشاشة في القايمة)، شبابيك الفواتير التانية (زراير فوق)، ساعة ونصيحة كلاسيك (ليهم مكانهم وبيتأكد عليهم)
const SKIP='.ag-win-bar b,.sa-g,#clockHM,#clockAP,.ag-tip,#welcomeHi,.ag-welcome > .ag-muted,.sa-entry .sa-n';
const seen=({sel,skip})=>{const out={th:[],key:[],btn:[],box:[],txt:[]},N=s=>String(s||'').replace(/\s+/g,' ').trim();
  const vis=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x);if(s.visibility!=='visible'||s.display==='none'||Number(s.opacity)<.05)return false}return true};
  const own=e=>N([...e.childNodes].filter(x=>!(x.matches&&x.matches('kbd,svg'))).map(x=>x.textContent).join(' '));
  document.querySelectorAll(sel).forEach(root=>root.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest(skip)||!vis(e))return;
    if(e.matches('th'))out.th.push(N(e.textContent));
    if(e.matches('kbd'))out.key.push(N(e.textContent));
    if(e.matches('button,a,[role=button]'))out.btn.push(/[\p{L}\p{N}×+−/*.-]/u.test(own(e))?own(e):N(e.getAttribute('aria-label')||e.title));   // زرار بأيقونة = اسمه
    if(e.matches('input,select,textarea'))out.box.push(e.id||e.name||N(e.getAttribute('aria-label')||e.placeholder)||e.tagName);
    const t=N([...e.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent).join(' '));if(t&&!/^not here:/.test(t)&&!e.matches('th,kbd,button,a,option'))out.txt.push(t)}));
  for(const k in out)out[k]=[...new Set(out[k].filter(Boolean))];return out};
// زرار أو عنوان أو رقم مقصوص، أو بره الشاشة ومفيش سحب يوصّل له
const cut=()=>{const out=[],N=e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,40);
  document.querySelectorAll('.ag-top :is(button,li),.ag-slot.on :is(button,th,kbd,label,legend,h2,h3,output,.sa-total strong,.sa-vat span)').forEach(e=>{
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(!r.width||!r.height||s.visibility!=='visible'||e.closest('.md-sr')||!N(e))return;
    let scr=false,why='';for(let x=e.parentElement;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x),b=x.getBoundingClientRect();
      if(/auto|scroll/.test(c.overflowY+c.overflowX)&&(x.scrollHeight>x.clientHeight+1||x.scrollWidth>x.clientWidth+1)){scr=true;break}
      if(/hidden|clip/.test(c.overflowX+c.overflowY)&&(r.right>b.right+2||r.left<b.left-2||r.bottom>b.bottom+2||r.top<b.top-2)){why='مقصوص جوه '+x.className;break}}
    if(!scr&&!why&&(r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1))why='بره الشاشة';
    if(!why&&e.clientWidth&&e.scrollWidth>e.clientWidth+2&&/hidden|clip/.test(s.overflowX))why='مقصوص';
    if(why)out.push(e.tagName.toLowerCase()+' «'+N(e)+'» '+why)});return [...new Set(out)]};

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`,browser=await chromium.launch(launchOpts()),errs=[],miss=[];let checked=0;
  const F='.ag-slot.on';
  const open=async(design,books,[w,h]=[1366,768])=>{const net={n:0},c=await browser.newContext({viewport:{width:w,height:h},locale:'ar-EG',timezoneId:'Africa/Cairo',reducedMotion:'reduce'});
    await c.addInitScript(d=>{if(!localStorage.getItem('agza.device.look'))localStorage.setItem('agza.device.look',JSON.stringify({v:2,skin:'blue',opacity:0,multi:true,tips:true,design:d,mode:'light',color:'calmsky',own:'#217bab',touch:'gold'}))},design);
    await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());if(u.hostname!=='127.0.0.1'||u.port!==String(srv.address().port))return route.abort();
      if(!u.pathname.startsWith('/rest/v1/'))return route.continue();net.n++;return Promise.resolve(books.handle(route)).finally(()=>{net.n--})});
    const p=await c.newPage();p.agNet=net;p.setDefaultTimeout(15000);p.on('pageerror',e=>errs.push(design+': '+e.message));
    await p.goto(base+'agza.html');await p.waitForSelector('#login:not(.hidden)');await p.fill('#loginUser','taher');await p.fill('#loginPass','test-pass-1');await p.click('#loginForm button[type=submit]');
    await p.waitForSelector('#app:not(.hidden)');return p};
  const pair=async spec=>{const mk=booksOf(spec),P=await Promise.all(['royal','modern'].map(d=>open(d,mk())));
    const both=f=>Promise.all(P.map(f)),wait=n=>both(p=>p.waitForTimeout(n));
    // نستنى لحد ما اللي باين يثبت ومفيش قراية لسه في السكة، وبعدين نقارن («not here:» = رد الدفتر الوهمي، مش من الشاشة)
    const look=async sel=>{let a='',r;for(let i=0;i<12;i++){r=await both(p=>p.evaluate(seen,{sel,skip:SKIP}));const b=JSON.stringify(r);if(b===a&&P.every(p=>!p.agNet.n))break;a=b;await wait(120)}return r};
    const diff=async(name,sel=F)=>{const [x,y]=await look(sel);checked++;const all=[y.th,y.key,y.btn,y.txt].flat().join(' ¦ ');
      for(const k of ['th','key','btn','box','txt']){const m=x[k].filter(t=>!y[k].includes(t)&&(k==='key'||k==='th'||k==='box'||!all.includes(t)));if(m.length)miss.push(`${name} — ${k}: ${m.join(' | ')}`)}
      return x};
    const esc=async()=>{for(let i=0;i<5;i++){const n=await both(p=>p.locator(F+' .sa-shade').count());if(!n[0]&&!n[1])return;await both(async(p,i)=>{if(await p.locator(F+' .sa-shade').count())await p.keyboard.press('Escape')});await wait(120)}};
    const small=async(name,sels)=>{for(const s of sels){await both(p=>p.locator(F+' '+s).first().click());await wait(200);await diff(`${name}، شباك ${s}`);await esc()}};
    return {P,both,wait,diff,esc,small}};
  const KEYS=['C','R','H','S','M','F2','SF2','plus','minus','star','slash','X'].map(k=>`[data-key="${k}"]`);
  // الصنف بكوده، وأي سؤال بيطلع (صلاحية، سعر، «هتبيعه برضه؟») بيترد عليه، لحد ما السطر ينزل
  const addSale=async(g,codes)=>{for(const c of codes)await g.both(async p=>{const rows=p.locator(F+' .sa-rows tr'),n=await rows.count();await p.fill(F+' #saCode',c);await p.keyboard.press('Enter');
    for(let i=0;i<6;i++){await p.waitForFunction(n=>document.querySelector('.ag-slot.on .sa-pop')||document.querySelectorAll('.ag-slot.on .sa-rows tr').length>n,n);
      const pop=await p.$(F+' .sa-pop');if(!pop)break;const k=await pop.getAttribute('data-name');if(k==='price')await p.keyboard.type('12.5');await p.keyboard.press(k==='ask'?'y':'Enter');await pop.waitForElementState('hidden')}
    assert.equal(await rows.count(),n+1,'الصنف '+c+' نزل في السطور')})};
  const kindsOf=p=>p.evaluate(()=>{const o=[],w=l=>l.forEach(i=>{if(i==='-')return;if(i.sub)w(i.sub);else if(i[3]&&!i[4]&&!['logout','switch','update','calc','screenrec'].includes(i[3]))o.push([i[3],i[0]])});
    window.AgzaApp.MENUS.forEach(m=>w(m.items));return o.filter((x,i)=>o.findIndex(y=>y[0]===x[0])===i)});
  try{
    const jobs=[
      // 1) الرئيسية والقوايم ونص الشاشات
      async()=>{const g=await pair('sales');await g.diff('الرئيسية','#app');
        const side=await g.P[1].evaluate(()=>({keys:[...document.querySelectorAll('#mdHot #sideKeys button')].filter(b=>b.getBoundingClientRect().height>0).length,time:document.getElementById('mdTime').textContent.trim(),
          tip:!!document.querySelector('#mdFoot .ag-tip').textContent.trim(),user:document.getElementById('mdUser').textContent.trim()}));
        assert.ok(side.keys===9&&/\d/.test(side.time)&&side.tip&&side.user,'«مفاتيح البرنامج الهامة» والساعة والنصيحة والمستخدم: '+JSON.stringify(side));
        const n=await g.P[0].locator('.ag-menu-btn').count();
        for(let i=0;i<n;i++){await g.both(p=>p.locator('.ag-menu-btn').nth(i).click());await g.diff('قايمة '+(i+1),'#menubar');await g.both(p=>p.keyboard.press('Escape'))}
        await screens(g,0)},
      async()=>{const g=await pair('sales');await screens(g,1)},
      // 2) البيع بأصناف: كل الأعمدة والمفاتيح، وكل شباك صغير
      async()=>{const g=await pair('sales');await g.both(p=>p.keyboard.press('Control+s'));await g.both(p=>p.waitForSelector(F+' #saCode'));
        const x=await g.diff('بيع فاضي');assert.deepEqual(x.th,['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','الصلاحية','Vat','المجموع']);
        await addSale(g,['201','203']);await g.diff('بيع بأصناف');await g.small('بيع',[...KEYS,'[data-end]','[data-opts]','[data-use]'])},
      async()=>{const g=await pair('sales');await g.both(p=>p.evaluate(()=>window.AgzaApp.open('returns')));await g.both(p=>p.waitForSelector(F+' #saCode'));
        await addSale(g,['201','203']);await g.diff('مرتجع بأصناف');await g.small('مرتجع',[...KEYS,'[data-end]','[data-opts]'])},
      // 3) المشتريات ومرتجعها بأصناف
      async()=>{const g=await pair('purchases');
        await g.both(p=>p.keyboard.press('Control+p'));await g.both(p=>p.waitForSelector(F+' #puCode'));await g.diff('مشتريات فاضية');
        await g.both(async p=>{const on=s=>p.waitForFunction(s=>document.activeElement&&document.activeElement.matches(s),s),step=s=>on(`.sa-entry input[data-s="${s}"]`),type=async t=>{await p.keyboard.type(t);await p.keyboard.press('Enter')};
          await p.click(F+' #puDoc');await type('T-100');await on('#puDay');await p.keyboard.press('Enter');await on('#puSup');await type('9001');await on('#puCode');
          await type('201');await step('qty');await type('2');await step('d1');await p.keyboard.press('Enter');await step('x');await type('5/2028');await p.waitForSelector(F+' .sa-rows tr')});
        const x=await g.diff('مشتريات بأصناف');assert.equal(x.th.length,14,'أعمدة المشتريات');
        const keys=await g.P[0].$$eval(F+' .sa-keys [data-key]',b=>b.filter(x=>x.offsetParent&&!['po','inloc','end'].includes(x.dataset.key)).map(x=>`[data-key="${x.dataset.key}"]`));
        for(const s of keys){await g.both(p=>p.locator(F+' '+s).first().click());await g.wait(200);await g.diff('مشتريات، شباك '+s);await g.esc()}},
      // 4) «عصري» على 3 مقاسات: مفيش حاجة مقصوصة ولا بره الشاشة
      ...[[1536,730],[1366,768],[1280,720]].map(size=>async()=>{const p=await open('modern',booksOf('sales')(),size),bad=[];const scan=async n=>{(await p.evaluate(cut)).forEach(x=>bad.push(n+': '+x))};
        await scan('الرئيسية');for(const [k,n] of (await kindsOf(p)).filter(x=>x[0]!=='sales')){await p.evaluate(k=>window.AgzaApp.open(k),k);await p.waitForTimeout(110);await scan(n);await p.keyboard.press('Escape')}
        await p.evaluate(()=>window.AgzaApp.open('sales'));await p.waitForSelector(F+' #saCode');const g={both:f=>f(p)};
        await addSale(g,['201','203']);await scan('بيع');for(const n of [2,3]){await p.keyboard.press('Control+s');await p.waitForFunction(n=>document.querySelectorAll('.ag-slot.on .md-bill:not(.add)').length===n,n);await addSale(g,['203'])}await scan('3 فواتير');
        assert.deepEqual(bad,[],'مقصوص على '+size.join('×'))}),
    ];
    async function screens(g,part){const kinds=await kindsOf(g.P[0]);assert.ok(kinds.length>70,'كل شاشات القوايم: '+kinds.length);
      for(const [k,n] of kinds.filter((_,i)=>i%2===part)){await g.both(p=>p.evaluate(k=>window.AgzaApp.open(k),k));await g.both(p=>p.waitForSelector(F));await g.diff(n);await g.both(p=>p.keyboard.press('Escape'))}}
    let i=0;const lane=async()=>{while(i<jobs.length)await jobs[i++]()};await Promise.all([lane(),lane(),lane()]);
    assert.deepEqual(miss,[],'باين في «كلاسيك» ومش باين في «عصري»');
    assert.deepEqual(errs,[]);
    console.log('PASS: agza «عصري» shows everything «كلاسيك» shows: '+checked+' states compared, 3 sizes with nothing cut');
  }catch(e){console.error('FAIL',e.message,'\n'+(e.stack||'').split('\n').slice(1,5).join('\n'));if(miss.length)console.error(miss.join('\n'));process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
