// «أجزا» (2026-12-10): «ادخال اصناف من ملف اكسل» (ادوات ادارية للصيانة) زي فارما فلاي. الدفتر (/rest/v1) مزيّف في الذاكرة، والملفات مصنوعة هنا
// (xlsx بمكتبة vendor نفسها، و csv): مفيش PostgreSQL ولا أي طلب بره. بيجرب: الأعمدة من أسمائها، المعاينة الأول، الإدخال، Cancel، ملف من غير اسم الصنف، 412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const clone=x=>JSON.parse(JSON.stringify(x));

const XLSX=require(path.join(repo,'vendor','xlsx-0.20.3.full.min.js'));

function fakeBooks(){
  const db={dry:0,apply:0,last:null};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة']};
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
    if(p==='/rpc/import_items'){
      const rows=body.p.rows;db.last=rows;if(body.p.dry)db.dry++;else db.apply++;
      let added=0,existing=0,bad=0;const out=[],probs=[];
      rows.forEach((r,i)=>{const n=i+1;let q;
        if(!r.name)q={n,status:'bad',note:'اسم الصنف ناقص'};
        else if(r.name.toLowerCase()==='old item')q={n,status:'exists',id:5,note:'موجود (كود 5)'};
        else if(rows.slice(0,i).some(x=>x.name===r.name))q={n,status:'exists',id:9,note:'مكرر في الملف',dup_of:rows.findIndex(x=>x.name===r.name)+1};
        else q={n,status:'new',id:1000000+n};
        if(q.status==='new')added++;else if(q.status==='exists')existing++;else{bad++;probs.push(q)}
        out.push(q)});
      return json(200,{dry:body.p.dry,total:rows.length,added,existing,bad,rows:out,problems:probs});
    }
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}
function xlsxFile(aoa){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(aoa),'Items');return Buffer.from(XLSX.write(wb,{type:'array',bookType:'xlsx'}))}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');
    const W='.ag-win[data-kind="admintools"]',P=W+' .sa-pop[aria-label="ادخال اصناف من ملف اكسل"]';
    const msg=()=>page.textContent(W+' #tlMsg');
    const waitMsg=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.ag-win[data-kind="admintools"] #tlMsg')||{}).textContent||''),re.source);
    const pick=async file=>{const [fc]=await Promise.all([page.waitForEvent('filechooser'),page.click(W+' [data-act="run"]')]);await fc.setFiles(file)};

    await page.keyboard.press('Control+Shift+F1');
    await page.waitForSelector(W+' .adm-list tbody tr[data-k]');
    await page.click(W+' .adm-list tr[data-k="10"] td');
    assert.match(await page.textContent(W+' .adm-list tr.on'),/ادخال اصناف من ملف اكسل/);

    // xlsx: سطر عنوان قبل أسماء الأعمدة، أسماء إنجليزي وعربي، أرقام عربي و«ج.م» وفاصلة آلاف، سطر فاضي
    const xl=xlsxFile([['قائمة أصناف تجربة'],['Item Name','Sales Price','Barcode','الشركة','عدد الاجزاء','Notes'],
      ['DEMO A 10 TAB',25.5,6220000000017,'DEMO CO',2,'x'],['old item','30','','','',''],['',5,'','','',''],
      ['DEMO B SYRUP','١٢٫٥ ج.م','6220000000024','','',''],['','','','','',''],['DEMO C CREAM','1,250.75','','','',''],['DEMO A 10 TAB',25.5,'','','','']]);
    await pick({name:'items.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xl});
    await page.waitForSelector(P);
    assert.equal(db.dry,1);assert.equal(db.apply,0,'المعاينة بس');
    assert.deepEqual(db.last.map(r=>[r.line,r.name,r.price,r.barcode,r.parts,r.company].join('|')),
      ['3|DEMO A 10 TAB|25.5|6220000000017|2|DEMO CO','4|old item|30|||','5||5|||','6|DEMO B SYRUP|12.5|6220000000024||','8|DEMO C CREAM|1250.75|||','9|DEMO A 10 TAB|25.5|||']);
    assert.equal(await page.textContent(P+' .sa-qtext'),'items.xlsx: 6 سطر');
    assert.equal(await page.textContent(P+' .adm-xl-cols'),'الأعمدة: اسم الصنف ← «Item Name» · سعر البيع ← «Sales Price» · الباركود ← «Barcode» · الأجزاء ← «عدد الاجزاء» · الشركة ← «الشركة»');
    assert.equal(await page.textContent(P+' .adm-xl-sum'),'هيتضاف 3 · موجود قبل كده 2 · فيه مشكلة 1');
    assert.deepEqual(await page.$$eval(P+' .adm-xl tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['3 | DEMO A 10 TAB | 25.5 | 6220000000017 | جديد','4 | old item | 30 |  | موجود (كود 5)','5 |  | 5 |  | اسم الصنف ناقص',
       '6 | DEMO B SYRUP | 12.5 | 6220000000024 | جديد','8 | DEMO C CREAM | 1250.75 |  | جديد','9 | DEMO A 10 TAB | 25.5 |  | مكرر في الملف (زي سطر 3)']);
    await shot('agza-import-preview-1366');
    await page.keyboard.press('Enter');
    await waitMsg(/اتضاف/);
    assert.equal(await msg(),'اتضاف 3 صنف من «items.xlsx»، و2 كانوا موجودين، و1 فيهم مشكلة');
    assert.equal(db.apply,1);

    // csv بأسماء عربي و BOM: الباركود اللي أوله صفر بيفضل زي ما هو، و Cancel مابيدخلش حاجة
    await pick({name:'list.csv',mimeType:'text/csv',buffer:Buffer.from('﻿اسم الصنف,سعر البيع,الباركود,الكود\nصنف تجربة,10,0012345,77\n','utf8')});
    await page.waitForSelector(P);
    assert.deepEqual(db.last.map(r=>[r.line,r.name,r.price,r.barcode,r.code].join('|')),['2|صنف تجربة|10|0012345|77']);
    await page.click(P+' [data-no]');await page.waitForSelector(P,{state:'detached'});
    assert.equal(db.apply,1,'Cancel مابيدخلش');

    // ملف من غير عمود اسم الصنف
    await pick({name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('foo,bar\n1,2\n','utf8')});
    await waitMsg(/مالقيتش/);
    assert.match(await msg(),/^مالقيتش عمود «اسم الصنف» في أول 10 سطور من الملف/);

    // الموبايل (412)
    await pick({name:'items.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xl});
    await page.waitForSelector(P);
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-import-preview-412');

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «ادخال اصناف من ملف اكسل» like PharmaFly: xlsx/csv, columns by their names, preview first, Enter adds, Cancel keeps, no name column says so, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
