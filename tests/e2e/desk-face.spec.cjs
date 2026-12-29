// «أجزا على الكمبيوتر» (owner 2026-11-29 «اى تعديل عالسيستم يتنسخ للبرنامج و العكس»; the way, 2026-12-05 «ابدأ»): ONE page, two faces.
// On the phone nothing changes; on the laptop (?desk=1, or a wide screen with a mouse) the same page gets the side list on the right,
// which presses the phone's own buttons, the keys Alt+1…6 / Ctrl+S / F3, and a wider page. Every new or changed screen is looked at in
// both widths (CLAUDE.md «One code, two faces»). DESK_SHOTS=<folder> saves a screenshot of each width there.
const {run,assert}=require('./harness.cjs');
const path=require('node:path');
const ready=(page)=>page.waitForFunction(()=>window.__tables&&/\d/.test(document.getElementById('shStats')?.textContent||''));
const shot=async(page,name)=>{if(process.env.DESK_SHOTS)await page.screenshot({path:path.join(process.env.DESK_SHOTS,name+'.png')})};
const lit=(page)=>page.$eval('.bottomnav [data-group]:not(.secondary)',(b)=>b.dataset.group).catch(()=>null);
const sideOn=(page)=>page.$$eval('#deskSide .dk-sec.on',(b)=>b.map((x)=>x.dataset.dgroup||x.dataset.go));

run('Desk face: the phone stays the phone; on the laptop the side list, the keys and the wide page work on the same screens',async({page,base})=>{
 await ready(page);
 // 1) the phone (412 px): no desk face, the bottom bar as always
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('desk')),false,'no desk face on the phone');
 assert.equal(await page.isVisible('.bottomnav'),true);
 assert.equal(await page.$('#deskSide'),null,'no side list is even drawn on the phone');
 await shot(page,'phone-home');

 // 2) the laptop: ?desk=1 (the «Agza» icon opens this), 1366 x 800
 await page.setViewportSize({width:1366,height:800});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');
 await ready(page);
 await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 assert.equal(await page.isVisible('.bottomnav'),false,'the bottom bar is put away');
 assert.equal(await page.isVisible('.subbar'),false,'so are the small tabs');
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec',(b)=>b.map((x)=>x.querySelector('span').textContent.trim())),['الكاشير','الرئيسية','المشتريات','الحسابات','المبيعات','خدمة العملاء','التقارير','اسأل السيستم','الإعدادات']);
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec kbd',(b)=>b.map((x)=>x.textContent)),['Ctrl+S','Alt+1','Alt+2','Alt+3','Alt+4','Alt+5','Alt+6','Alt+7','Alt+0']);
 assert.deepEqual(await sideOn(page),['home'],'it opens on «الرئيسية», lit like the phone');
 // the header spans the window, the page stays left of the side list, nothing spills sideways
 const g=await page.evaluate(()=>({w:innerWidth,bar:document.querySelector('.appbar').getBoundingClientRect().width,side:document.getElementById('deskSide').getBoundingClientRect(),app:document.getElementById('app').getBoundingClientRect(),
  fits:document.documentElement.scrollWidth<=document.documentElement.clientWidth}));
 assert.equal(Math.round(g.bar),g.w,'the header spans the whole window');
 assert.ok(g.side.left>=g.w-260&&g.side.width>=240,'the side list is on the right');
 assert.ok(g.app.right<=g.side.left+1,'the page never goes under the side list');
 assert.ok(g.app.width>720,'the page is wider than the phone ('+Math.round(g.app.width)+' px)');
 assert.ok(g.fits,'nothing spills sideways');
 await shot(page,'desk-home');

 // 3) a click on the side list presses the phone's own button: the section, its small tabs, the tab you are on
 await page.click('#deskSide [data-dgroup="purchases"]');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dgroup="purchases"]').classList.contains('on'));
 assert.equal(await lit(page),'purchases','the phone bar follows');
 assert.equal(await page.isVisible('#deskSide [data-dfor="purchases"]'),true,'its small tabs open under it');
 assert.equal(await page.isVisible('#deskSide [data-dfor="accounts"]'),false);
 assert.deepEqual(await page.$$eval('#deskSide [data-dfor="purchases"] .dk-ph',(b)=>b.map((x)=>x.textContent)),['نواقص','طلبيات','مخزون']);
 await page.click('#deskSide [data-dtab="docs"]');
 await page.waitForSelector('#docsPanel:not(.hidden)');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dtab="docs"]').classList.contains('on')&&document.querySelector('.subbar [data-tab="docs"]').classList.contains('on'));
 // a tab closed on the phone (a staff member's) is closed here too
 await page.evaluate(()=>{document.documentElement.classList.add('staff');document.querySelector('.subbar [data-tab="wait"]').classList.add('staff-hidden')});
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dtab="wait"]').hidden&&document.querySelector('#deskSide .dk-rep').hidden);
 await page.evaluate(()=>{document.documentElement.classList.remove('staff');document.querySelector('.subbar [data-tab="wait"]').classList.remove('staff-hidden')});
 await page.waitForFunction(()=>!document.querySelector('#deskSide [data-dtab="wait"]').hidden&&!document.querySelector('#deskSide .dk-rep').hidden);
 // the numbers that need work are the phone's own (data-badge from ar/notify.js)
 await page.evaluate(()=>document.querySelector('.bottomnav [data-group="accounts"]').setAttribute('data-badge','7'));
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dgroup="accounts"]').getAttribute('data-badge')==='7');
 await shot(page,'desk-docs');

 // 4) the keys: Alt+number = the sections, Alt+6 = the reports, Ctrl+S = the sale (PharmaFly's key), F3 = the search
 await page.keyboard.press('Alt+Digit3');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dgroup="accounts"]').classList.contains('on'));
 assert.equal(await lit(page),'accounts');
 await page.keyboard.press('Alt+Digit6');
 await page.waitForSelector('#reportsPanel:not(.hidden)');
 await page.waitForFunction(()=>document.querySelector('#deskSide .dk-rep').classList.contains('on'));
 assert.equal(await lit(page),null,'the reports light no section, like the phone');
 await shot(page,'desk-reports');
 await page.keyboard.press('F3');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='hsQ');
 assert.equal(await lit(page),'home','F3 leaves the reports (they hide the search) for «الرئيسية» and puts the cursor in the search');
 await page.keyboard.press('Control+KeyS');
 await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$eval('.subbar [data-tab="tempsale"]',(b)=>b.classList.contains('on')),true);
 await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await page.keyboard.press('Alt+Digit1'); // from inside the sale's code cell too
 await page.waitForSelector('#homePanel:not(.hidden)');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dgroup="home"]').classList.contains('on'));
 assert.deepEqual(await sideOn(page),['home']);

 // 5) ?desk=0 turns the face off on this computer: the phone face, even on a wide screen
 await page.goto(base+'asker-nawaqes-arabic.html?desk=0');
 await ready(page);
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('desk')),false);
 assert.equal(await page.isVisible('.bottomnav'),true);
 assert.equal(await page.evaluate(()=>localStorage.getItem('asker-desk')),'0','kept on this computer');
},{home:true});

// Step 2 (owner 2026-12-05 «ابدأ الخطوة 2»): the daily screens spread wide on the laptop, the same screens and code. Made-up data only.
const pad=n=>String(n).padStart(2,'0');
const at=(daysAgo,h=12)=>{const d=new Date();d.setDate(d.getDate()-daysAgo);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(h)}:00:00`};
const DATA={
 ar_customers:[{id:101,name:'أحمد محمود',credit_limit:5000,balance:7174.5,last_at:at(1),last_kind:'sale',moves:2},{id:102,name:'سامية عبد الله',credit_limit:10000,balance:9500,last_at:at(30),last_kind:'payment',moves:1},{id:103,name:'هدى كمال',credit_limit:10000,balance:912,last_at:at(30),last_kind:'sale',moves:0}],
 ar_customer_moves:[{id:11,customer_id:101,at:at(4),kind:'sale',total:166.7,paid:0,balance:6966.7,items:[{n:'PANADOL EXTRA 24 TAB',p:1,u:0,k:1,s:66.7,d:0}]},{id:13,customer_id:101,at:at(1),kind:'sale',total:207.8,paid:0,balance:7174.5,items:[{n:'OMEZ 40 20 CAP',p:1,u:0,k:1,s:207.8,d:0}]},{id:20,customer_id:102,at:at(30),kind:'payment',total:0,paid:1000,balance:9500,items:null}],
 ar_vendors:[{id:2374,name:'A M group',short:'AMG',active:true,balance:3120,invoices:1,last_invoice_at:at(1),last_payment_at:null,last_payment:null},{id:2278,name:'رضا عطية',short:'SKY',active:true,balance:900,invoices:1,last_invoice_at:at(30),last_payment_at:null,last_payment:null}],
 ar_vendor_moves:[{id:14,vendor_id:2374,at:at(1),kind:'purchase',code:'11/26/300',inv_date:null,amount:1100,total:1100,balance:3120,lines:[{i:101,p:10,u:0,k:1,b:1,c:86,t:16,x:'2028-08-28'}]},{id:9,vendor_id:2278,at:at(30),kind:'purchase',code:'10/26/900',inv_date:null,amount:900,total:900,balance:900,lines:[{i:101,p:12,u:0,k:1,b:0,c:82,t:19,x:'2028-05-28'}]}],
 ar_store_items:[{id:101,name:'PANADOL EXTRA 24 TAB',arabic_name:'بانادول اكسترا'}]};
const seed2=(page)=>page.evaluate((D)=>{Object.assign(window.__tables,JSON.parse(JSON.stringify(D)));
 const lines=(...t)=>t.map((v,i)=>({n:i+1,paper:'دوا مثال '+(i+1),qty:2,disc:25,exp:'082029',id:101+i,name:'EXAMPLE '+(i+1)+' 10MG 20 TAB',total:v}));
 const mk=(id,ord,no,total,ls,x)=>({id,batch:'2026-11-21',ord,supplier:'مورد مثال',doc_no:no,paper_date:'2026-11-20',total,photos:[{p:'docs/2026-11-21/a.jpg',rot:0}],lines:ls,notes:[],answers:{},owner_note:null,status:'ready',result:null,created_at:new Date().toISOString(),done_at:null,...x});
 window.__tables.ar_invoice_reviews=[mk(11,1,'900009',200,lines(100,100),{notes:[{id:'n1',line:1,text:'بات: الأمر ١ والمندوب باعت ٣',mine:'هدخل ١',alts:[]}]}),mk(12,2,'900001',165,lines(165))];
 const st=(id,name,law,sale)=>({id,name,items:7,law,avg:law,sale,no_buy:0,no_cost:0,avg_zero:0});
 const key=(()=>{const d=new Date(Date.now()-6*3600e3);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
 window.__storage['day/stock.json']=JSON.stringify({v:1,latest:key,days:{[key]:{at:key+' 22:25',stores:[st(1,'Main - مثال',994227,1291227),st(2,'مخزن هالك مثال',40181,52112),st(5,'مخزن انتظار أ',231,383)]}}});
},DATA);
const box=(page,sel)=>page.$eval(sel,(e)=>e.getBoundingClientRect().toJSON());
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);

run('Desk face step 2: the search in the header, a statement beside its list, the invoice photo beside its lines, two columns, the item panel on the left, «⬇ Excel»; the phone unchanged',async({page,base})=>{
 await ready(page);await seed2(page);
 // 1) the phone (412): the statement takes the list's place, the search stays in the page, no Excel button
 await page.click('.bottomnav [data-group="accounts"]');await page.waitForSelector('#cuRows .cu-row');
 await page.click('#cuRows [data-cu="101"]');await page.waitForSelector('#cuSt:not(.hidden)');
 assert.equal(await page.isVisible('#cuListView'),false,'on the phone the statement takes the list\'s place');
 assert.notEqual(await page.$eval('.topsearch .search',(e)=>getComputedStyle(e).position),'fixed');
 await page.evaluate(()=>window.AskerApp.showTab('stockval'));await page.waitForSelector('#stockValPanel:not(.hidden) .sv-tbl');
 assert.equal(await page.$('.dk-xl'),null,'no Excel button on the phone');
 await shot(page,'phone-stockval');

 // 2) the laptop
 await page.setViewportSize({width:1366,height:800});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-sec');await seed2(page);
 const top=await page.evaluate(()=>document.querySelector('.appbar').getBoundingClientRect().bottom);
 // the search box sits in the header; «دوّر في» opens under it only while he searches (F3 puts the cursor there)
 const q=await box(page,'.topsearch .search');
 assert.ok(q.top>=0&&q.bottom<=top+1&&q.width>=300,'the search box is in the header ('+JSON.stringify(q)+')');
 assert.equal(await page.isVisible('#hsScope'),false,'«دوّر في» waits until he searches');
 await page.keyboard.press('F3');await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='hsQ');
 assert.equal(await page.isVisible('#hsScope'),true,'and opens under the box while he searches');
 await page.click('#deskSide [data-dgroup="accounts"]');
 assert.equal(await page.isVisible('#hsScope'),false);
 // 3) «العملاء»: the statement opens BESIDE the list, the customer marked; another customer replaces it; «رجوع» closes it
 await page.click('#deskSide [data-dtab="customers"]');await page.waitForSelector('#cuRows .cu-row');
 await page.click('#cuRows [data-cu="101"]');await page.waitForSelector('#cuSt:not(.hidden)');
 assert.equal(await page.isVisible('#cuListView'),true,'the list stays');
 let L=await box(page,'#cuListView'),S=await box(page,'#cuSt');
 assert.ok(L.left>=S.right-1&&L.width>=300&&S.width>=500,'the list on the right, the statement on the left ('+Math.round(L.width)+' / '+Math.round(S.width)+')');
 await page.waitForFunction(()=>document.querySelector('#cuRows [data-cu="101"]').classList.contains('dk-picked'));
 await page.waitForSelector('#cuRows [data-cu="102"]');await page.click('#cuRows [data-cu="102"]'); // «قربوا من الحد», under the one over the limit
 await page.waitForFunction(()=>/سامية/.test(document.querySelector('#cuSt .cu-name')?.textContent||''));
 await page.waitForFunction(()=>document.querySelector('#cuRows [data-cu="102"]').classList.contains('dk-picked')&&!document.querySelector('#cuRows [data-cu="101"]')?.classList.contains('dk-picked'));
 assert.ok(await fits(page),'nothing spills sideways');
 await shot(page,'desk-customer');
 await page.click('#cuSt [data-cu-back]');await page.waitForSelector('#cuSt.hidden',{state:'attached'});
 assert.equal(await page.$$eval('#cuRows .dk-picked',(x)=>x.length),0,'no statement open: nothing marked');
 // 4) «الموردين»: the same
 await page.click('#deskSide [data-dtab="vendors"]');await page.waitForSelector('#veRows .ve-row');
 await page.click('[data-ve-open="2374"]');await page.waitForSelector('#veSt:not(.hidden) #veMoves .ve-move');
 L=await box(page,'#veListView');S=await box(page,'#veSt');
 assert.ok(L.left>=S.right-1&&L.width>=300&&S.width>=500,'the suppliers on the right, the statement beside them');
 await page.waitForFunction(()=>document.querySelector('[data-ve-open="2374"]').classList.contains('dk-picked'));
 // 5) «🧾 مراجعة الفواتير»: the open invoice = the paper's photo on the right, its lines beside it
 await page.click('#deskSide [data-dgroup="purchases"]');await page.click('#deskSide [data-dtab="docs"]');
 await page.waitForSelector('[data-rv="11"].open .rv-lines');
 const P=await box(page,'[data-rv="11"] .rv-photos'),T=await box(page,'[data-rv="11"] .rv-lines');
 assert.ok(P.left>=T.right-1&&P.width>=280,'the photo beside the lines ('+Math.round(P.width)+' px)');
 assert.ok(P.height>=300,'the photo is big enough to read');
 await shot(page,'desk-review');
 // 6) «النواقص»: two columns
 await page.click('#deskSide [data-dtab="short"]');await page.waitForSelector('#shList .srow');
 assert.equal(await page.$eval('#shList',(e)=>getComputedStyle(e).columnCount),'2');
 // 7) the item's sheet is a panel on the left under the header
 await page.evaluate(()=>window.AskerItemMedia.open(101,'بانادول اكسترا','PANADOL EXTRA 24 TAB'));await page.waitForSelector('#imSheet .im-card');
 const C=await box(page,'#imSheet .im-card');
 assert.ok(C.left<=1&&C.top>=top-2&&C.width>=500&&C.width<=600&&C.bottom>=799,'a panel on the left, the whole height ('+JSON.stringify(C)+')');
 await page.click('#imSheet .im-x');
 // 8) «⬇ Excel» over a report's table: a real Excel file of the table, right to left, the numbers as numbers
 await page.evaluate(()=>window.AskerApp.showTab('stockval'));await page.waitForSelector('#stockValPanel:not(.hidden) .sv-tbl');
 await page.waitForSelector('#stockValPanel .dk-xl');
 assert.equal(await page.$eval('#stockValPanel .dk-xl-bar',(b)=>b.nextElementSibling.classList.contains('sv-tbl')),true,'the button sits over its table');
 const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#stockValPanel .dk-xl')]);
 assert.match(dl.suggestedFilename(),/^قيمة المخزون \d{4}-\d\d-\d\d\.xlsx$/);
 const fs=require('node:fs'),file=await dl.path();
 const got=await page.evaluate((b)=>{const wb=XLSX.read(b,{type:'base64'});const ws=wb.Sheets[wb.SheetNames[0]];return {rtl:!!(wb.Workbook&&wb.Workbook.Views&&wb.Workbook.Views[0].RTL),rows:XLSX.utils.sheet_to_json(ws,{header:1})}},fs.readFileSync(file).toString('base64'));
 assert.equal(got.rtl,true,'right to left');
 assert.deepEqual(got.rows[0],['المخزن','بالتكلفة','بسعر الجمهور']);
 assert.equal(got.rows[1][1],994227,'a number, not text');
 assert.match(String(got.rows[1][0]),/ \d/,'the pieces of a cell keep a space between them');
 await shot(page,'desk-stockval');
},{home:true});

// Step 3 (owner 2026-12-05 «ابدأ»): the old program's keyboard on every screen (ar/desk-keys.js). Made-up data only.
run('Desk face step 3: F1 the guide, F4 a letter on every button, ↑ ↓ Enter Esc in a list, ] [ the tabs, 1…9 the home, the invoice review and Excel by keys; the phone untouched',async({page,base})=>{
 await ready(page);await seed2(page);
 // 1) the phone: none of it
 await page.keyboard.press('F1');await page.keyboard.press('F4');
 assert.equal(await page.$('#dkGuide'),null,'no guide on the phone');
 assert.equal(await page.$('.dk-hints'),null,'no letters on the phone');
 assert.equal(await page.$('#dkKeys'),null,'no line of keys on the phone');
 assert.equal(await page.$('#homePanel .qa .dk-n'),null,'no numbers on the phone\'s buttons');

 // 2) the laptop: the line of keys under the screen, the home's first buttons numbered
 await page.setViewportSize({width:1366,height:800});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-sec');await seed2(page);
 await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
 await page.waitForSelector('#dkKeys span');
 assert.match((await page.textContent('#dkKeys')).replace(/\s+/g,' '),/F1 ?الدليل.*1…9 ?الزراير.*Esc ?رجوع/);
 const qa=await page.$$eval('#homePanel .qa > button',(b)=>b.map((x)=>[x.dataset.go,x.querySelector('.dk-n')?.textContent||'']));
 assert.deepEqual(qa.slice(0,3).map((x)=>x[1]),['1','2','3']);
 assert.ok(await fits(page),'nothing spills sideways');
 // 3) F1: the guide of this screen, every section with its key and the home's buttons by number; Esc closes it
 await page.keyboard.press('F1');await page.waitForSelector('#dkGuide .dk-g-box');
 const g=(await page.textContent('#dkGuide')).replace(/\s+/g,' ');
 assert.match(g,/دليل الاختصارات/);assert.match(g,/Alt\+3 ?الحسابات/);assert.match(g,/Alt\+0 ?الإعدادات/);assert.match(g,/زراير الرئيسية/);assert.match(g,/أي قايمة أو جدول/);
 await shot(page,'desk-guide');
 await page.keyboard.press('Escape');await page.waitForSelector('#dkGuide',{state:'detached'});
 // 4) 1…9: the home's first button opens its screen
 await page.keyboard.press('Digit1');
 await page.waitForFunction((t)=>document.querySelector(`#deskSide [data-dtab="${t}"]`)?.classList.contains('on'),qa[0][0]);
 // 5) ↑ ↓ choose a row of the list, Esc lets it go; ] [ the section's next / previous tab
 await page.click('#deskSide [data-dtab="short"]');await page.waitForSelector('#shList .srow');
 await page.keyboard.press('ArrowDown');await page.waitForSelector('#shList .srow.dk-sel');
 const at1=await page.$eval('.dk-sel',(e)=>[...document.querySelectorAll('#shList .srow')].indexOf(e));
 await page.keyboard.press('ArrowDown');
 assert.equal(await page.$eval('.dk-sel',(e)=>[...document.querySelectorAll('#shList .srow')].indexOf(e)),at1+1,'↓ = the next row');
 await page.keyboard.press('Escape');
 assert.equal(await page.$('.dk-sel'),null,'Esc lets the row go');
 await page.keyboard.press('BracketRight');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dtab="read"]').classList.contains('on'));
 await page.keyboard.press('BracketLeft');
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dtab="short"]').classList.contains('on'));
 // 6) «العملاء» without the mouse: ↓ a customer, Enter = a tap (the statement beside the list), Esc the row then the statement
 await page.keyboard.press('Alt+Digit3');await page.waitForSelector('#cuRows .cu-row');
 await page.keyboard.press('ArrowDown');await page.waitForSelector('#cuRows .cu-row.dk-sel');
 const cu=await page.$eval('#cuRows .dk-sel',(e)=>e.dataset.cu);
 await page.keyboard.press('Enter');await page.waitForSelector('#cuSt:not(.hidden)');
 await page.waitForFunction((id)=>document.querySelector(`#cuRows [data-cu="${id}"]`).classList.contains('dk-picked'),cu);
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await page.waitForSelector('#cuSt.hidden',{state:'attached'});
 // 7) F4: a letter on every button he can see; typing the side list's letters presses it, then the letters go
 await page.keyboard.press('F4');await page.waitForSelector('.dk-hints span');
 const code=await page.$eval('#deskSide [data-dgroup="purchases"]',(b)=>b.dataset.dkh||'');
 assert.ok(/^[A-Z]{1,2}$/.test(code),'the side list has its letters ('+code+')');
 assert.ok(await page.$$eval('.dk-hints span',(s)=>s.length)>10,'and the screen\'s buttons too');
 await shot(page,'desk-letters');
 for(const ch of code)await page.keyboard.press('Key'+ch);
 await page.waitForFunction(()=>document.querySelector('#deskSide [data-dgroup="purchases"]').classList.contains('on'));
 assert.equal(await page.$('.dk-hints'),null,'the letters go once the button is pressed');
 // 8) «🧾 مراجعة الفواتير»: ↓ ↑ open the next / previous invoice (one open at a time); its own keys in the line
 await page.click('#deskSide [data-dtab="docs"]');await page.waitForSelector('[data-rv="11"].open');
 await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
 await page.waitForFunction(()=>/وافق ودخّلها/.test(document.getElementById('dkKeys').textContent));
 await page.keyboard.press('ArrowDown');
 await page.waitForFunction(()=>document.querySelector('[data-rv="12"]').classList.contains('open')&&!document.querySelector('[data-rv="11"]').classList.contains('open'));
 await page.keyboard.press('ArrowUp');
 await page.waitForFunction(()=>document.querySelector('[data-rv="11"]').classList.contains('open')&&!document.querySelector('[data-rv="12"]').classList.contains('open'));
 if(await page.$('[data-rv="11"] [data-rv-shot]')){
  await page.keyboard.press('KeyZ');await page.waitForSelector('.rv-shot');
  await page.keyboard.press('Escape');await page.waitForSelector('.rv-shot',{state:'detached'});
 }
 await shot(page,'desk-review-keys');
 // 9) X downloads the table of the chosen row
 await page.evaluate(()=>window.AskerApp.showTab('stockval'));await page.waitForSelector('#stockValPanel .dk-xl');
 await page.keyboard.press('ArrowDown');await page.waitForSelector('#stockValPanel tbody tr.dk-sel');
 const [dl]=await Promise.all([page.waitForEvent('download'),page.keyboard.press('KeyX')]);
 assert.match(dl.suggestedFilename(),/^قيمة المخزون \d{4}-\d\d-\d\d\.xlsx$/);
 // 10) Alt+0 the settings (Esc closes them), Alt+T the night look, Alt+N «ملاحظاتي»
 await page.keyboard.press('Alt+Digit0');await page.waitForSelector('#settingsPanel:not(.hidden)');
 await page.keyboard.press('Escape');await page.waitForSelector('#settingsPanel.hidden',{state:'attached'});
 const night=await page.$eval('#nightMode',(x)=>x.checked);
 await page.keyboard.press('Alt+KeyT');
 assert.equal(await page.$eval('#nightMode',(x)=>x.checked),!night,'Alt+T = the night look');
 await page.keyboard.press('Alt+KeyT');
 // the card comes on the notes' own timer and desk-keys.js looks for the box for 3 seconds only: let the card arrive first, then leave the home
 await page.click('#deskSide [data-dgroup="home"]');
 await page.waitForSelector('#notesCard:not(.hidden)',{timeout:20000});
 await page.evaluate(()=>window.AskerApp.showTab('stockval'));
 await page.keyboard.press('Alt+KeyN');
 await page.waitForSelector('#homePanel:not(.hidden)');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='ntText');
 console.log('  Alt+N: home + the cursor in «ملاحظاتي»');
},{home:true});

// «الكاشير», PharmaFly's way (owner 2026-12-05: «طريقة البيع تبقى قريبة من فارما فلاي … شاشات بتتحرك … نفس طريقة عرض البيانات», then «تبقى نفس اختصارات فارما فلو»;
// ar/desk-pos.js): PharmaFly's sale screen over the SAME «البيع المؤقت»: its grid and keys on the laptop, windows that move, each saved bill on the system at once
// for the robot. Made-up items and customer only.
const POS_STOCK=[
 {item_id:1060,name:'ITEM ONE 14TAB',arabic_name:'صنف تجربة',price:210,packs:5,units:1,parts:2,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'},
 {item_id:4875,name:'CREAM SMALL',arabic_name:'كريم صغير',price:20,packs:3,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'},
 {item_id:7002,name:'EXAMPLE FEN 600 30TAB',arabic_name:'',price:105,packs:2,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'},
 {item_id:7001,name:'EXAMPLE FEN 400 30TAB',arabic_name:'',price:78,packs:5,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'}];
// the count's file: the dated batches, the «سعر متغيّر» item (vp) and one quick-sale button
const POS_COUNT={generated_at:new Date().toISOString(),data_at:'2026-11-12T22:00:00',store:1,sections:[],z:[],
 items:[{i:1060,n:'ITEM ONE 14TAB',s:0,p:2,v:1,b:[{x:'2028-03-28',k:3,u:1},{x:'2029-01-28',k:2,u:0}]},{i:4875,n:'CREAM SMALL',s:0,p:1,v:1,b:[{x:null,k:3,u:0}]},
  {i:7002,n:'EXAMPLE FEN 600 30TAB',s:0,p:1,v:1,b:[{x:null,k:2,u:0}],vp:1},{i:7001,n:'EXAMPLE FEN 400 30TAB',s:0,p:1,v:1,b:[{x:null,k:5,u:0}]}],
 q:[{d:0,r:0,c:0,t:'كريم مثال',i:4875,n:'CREAM SMALL',sp:20,p:1,e:false},{d:0,r:0,c:2,t:'فين مثال',i:7001,n:'EXAMPLE FEN 400 30TAB',sp:78,p:1,e:false}]};
// a bill another phone saved, the robot has not typed it into PharmaFly yet: its box is not on the shelf any more
const POS_HELD=[{id:'held-1',no:1,sold_at:new Date().toISOString(),kind:'sale',customer_id:null,customer_name:null,items:[{c:4875,n:'CREAM SMALL',q:1,u:'pack',p:20}],total:20,paid:20,adjust:0,note:null,status:'pending'}];
const POS_CUST=[{id:101,name:'عميل تجربة',credit_limit:100,balance:90}];
const seedPos=(page)=>page.evaluate(([s,h,c,k])=>{window.__tables.ar_stock=s;window.__tables.ar_temp_sales=h;window.__tables.ar_customers=k;window.__tables.ar_store_items=[];window.__tables.ar_customer_stops=[];window.__storage['count/stock.json']=JSON.stringify(c)},[POS_STOCK,POS_HELD,POS_COUNT,POS_CUST]);
const focused=(page)=>page.evaluate(()=>document.activeElement&&document.activeElement.id);
// the grid's rows: the cells' texts (the name cell without its small photo, which has letters of its own when there is no picture)
const grid=(page)=>page.$$eval('#pf .pf-rows tr',(r)=>r.map((x)=>[...x.cells].map((c)=>((c.classList.contains('pf-name')&&c.querySelector(':scope > span'))||c).textContent.trim())));
const total=(page)=>page.textContent('#pf .pf-total strong');
const rowsAre=(page,n)=>page.waitForFunction((k)=>document.querySelectorAll('#pf .pf-rows tr').length===k,n);
const pop=(page,name)=>page.waitForSelector(`#pf .pf-w-${name}`);
const gonePop=(page,name)=>page.waitForSelector(`#pf .pf-w-${name}`,{state:'detached'});
const typeCode=async(page,code)=>{await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');await page.keyboard.type(code);await page.keyboard.press('Enter')};
const saved=async(table)=>(await table('ar_temp_sales')).filter((r)=>r.id!=='held-1');

run('Desk face: «الكاشير» as PharmaFly: the grid, its keys, the search, the dates, the parts, cash and credit windows, saved to the system; the phone unchanged',async({page,base,table})=>{
 await ready(page);await seedPos(page);
 // 1) the phone: the same sale screen as always, nothing of the cashier
 await page.click('.bottomnav [data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');
 await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$('#pf'),null,'no cashier on the phone');
 await page.keyboard.press('Control+KeyS');
 assert.equal(await page.$('#pf'),null);
 await shot(page,'phone-cashier');

 // 2) the laptop: Ctrl+S from anywhere opens «تسجيل المبيعات», the cursor in «الكود»
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');await seedPos(page);
 await page.keyboard.press('Control+KeyS');
 await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await page.waitForFunction(()=>window.AskerTempSale.desk.view().loaded);
 await page.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('asker-ts-batches')).rows.length===4}catch(e){return false}});
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 assert.deepEqual(await page.$$eval('#pf .pf-grid th',(h)=>h.map((x)=>x.textContent)),['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','الصلاحية','Vat','المجموع'],'PharmaFly\'s columns');
 assert.deepEqual(await page.$$eval('#pf .pf-mainkeys code',(k)=>k.map((x)=>x.textContent)),['Ctrl+S','Ctrl+R','Ctrl+I','Ctrl+F3','Ctrl+F','Ctrl+M','Ctrl+O','Ctrl+Q']);
 // 3) a code + Enter (the counter's reader types the same) drops the line; the same code again is a line of its own
 await typeCode(page,'4875');await rowsAre(page,1);
 assert.deepEqual((await grid(page))[0],['1','4875','CREAM SMALL','1','0','20.000','0','','0','20.000']);
 assert.equal(await page.inputValue('#pfCode'),'');assert.equal(await focused(page),'pfCode','the cell keeps the cursor');
 // the info box: 3 in PharmaFly's copy, 1 taken by the waiting bill -> 2; after this bill 1
 const info=(await page.textContent('#pf .pf-info')).replace(/\s+/g,' ');
 assert.match(info,/CREAM SMALL/);assert.match(info,/الكمية 2/);assert.match(info,/له تاريخ لا/);assert.match(info,/الباقي بعد البيعة 1/);assert.match(info,/مستنية الروبوت 1/);
 await typeCode(page,'4875');await rowsAre(page,2);
 assert.equal(await total(page),'40.00');
 // «−»: the row's number, 1 ready; Enter removes it
 await page.keyboard.press('NumpadSubtract');await pop(page,'remove');
 assert.equal(await page.inputValue('#pf .pf-w-remove [data-n]'),'1');
 // a sticker scanned into the window is refused, and its Enter spends its digits: the person's own Enter right after it answers the window
 await page.evaluate(()=>{const box=document.activeElement,press=(code,key)=>box.dispatchEvent(new KeyboardEvent('keydown',{code,key,bubbles:true,cancelable:true}));
  for(let i=0;i<6;i++)press('Digit1','1');press('Enter','Enter');
  if(!document.querySelector('#pf .pf-w-remove'))throw new Error('the scan answered the window');press('Enter','Enter')});
 await gonePop(page,'remove');await rowsAre(page,1);
 // 4) a name + Enter: «بحث عن صنف» with the names that start with it; ↓ Enter takes one; its changing price is asked
 await typeCode(page,'example fen');await pop(page,'search');
 assert.deepEqual(await page.$eval('#pfQ',(i)=>[i.value,i.selectionStart,i.selectionEnd]),['example fen',11,11],'what he typed is there and typing goes on after it');
 assert.deepEqual(await page.$$eval('#pf .pf-w-search tbody tr',(r)=>r.map((x)=>[x.cells[0].textContent,x.cells[2].textContent,x.cells[3].textContent])),[['7001','78.00','5'],['7002','105.00','2']],'by name, with the price and the stock');
 await shot(page,'desk-cashier-search');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await gonePop(page,'search');
 await pop(page,'price');
 assert.equal(await page.inputValue('#pf .pf-w-price [data-p]'),'105.00','the card\'s price ready');
 await page.waitForTimeout(30);
 await page.keyboard.type('110');await page.keyboard.press('Enter');await gonePop(page,'price');
 await page.waitForFunction(()=>/110\.000/.test(document.querySelector('#pf .pf-rows').textContent));
 // an empty cell + Enter: the window with its name box; Esc closes it
 await page.keyboard.press('Enter');await pop(page,'search');
 await page.keyboard.type('cream');await page.waitForSelector('#pf .pf-w-search tbody tr');
 // it moves by its title and opens there next time
 const t=await box(page,'#pf .pf-w-search .pf-tab'),b0=await box(page,'#pf .pf-w-search');
 await page.mouse.move(t.left+20,t.top+8);await page.mouse.down();await page.mouse.move(t.left-100,t.top+68,{steps:5});await page.mouse.up();
 const b1=await box(page,'#pf .pf-w-search');
 assert.ok(Math.abs(b1.left-b0.left+120)<=2&&Math.abs(b1.top-b0.top-60)<=2,'dragged ('+Math.round(b1.left-b0.left)+', '+Math.round(b1.top-b0.top)+')');
 await page.keyboard.press('Escape');await gonePop(page,'search');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await page.keyboard.press('Enter');await pop(page,'search');
 assert.ok(Math.abs((await box(page,'#pf .pf-w-search')).left-b1.left)<=2,'where he left it');
 await page.keyboard.press('Escape');await gonePop(page,'search');
 // 5) a dated item: «اختيار تاريخ الصلاحية», ↓ Enter takes the second date
 await typeCode(page,'1060');await page.waitForSelector('#tsExp:not(.hidden) .pf-tab');
 assert.equal(await page.textContent('#tsExp .pf-tab'),'اختيار تاريخ الصلاحية');
 await shot(page,'desk-cashier-expiry');
 await page.keyboard.press('Control+KeyS');await page.waitForTimeout(80);
 assert.deepEqual([await page.isVisible('#tsExp .ts-exp-card'),await page.textContent('#pf .pf-billno')],[true,'فاتورة 1 من 1'],'Ctrl+S waits for the date');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await rowsAre(page,3);
 assert.equal((await grid(page))[2][7],'01/2029');
 // «+»: parts (1 ready) and boxes (0); Enter: one strip of two
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await page.keyboard.press('NumpadAdd');await pop(page,'parts');
 assert.deepEqual([await page.inputValue('#pf .pf-w-parts [data-w]'),await page.inputValue('#pf .pf-w-parts [data-q]')],['1','0']);
 assert.equal(await page.textContent('#pf .pf-w-parts [data-v]'),'105.00');
 await shot(page,'desk-cashier-parts');
 await page.keyboard.press('Enter');await gonePop(page,'parts');
 await page.waitForFunction(()=>document.querySelectorAll('#pf .pf-rows tr')[2].cells[4].textContent==='1');
 assert.deepEqual((await grid(page))[2].slice(3,6),['0','1','210.000']);
 assert.equal(await total(page),'235.00');
 // 6) «/»: an uncoded amount is a line of its own, code 1; «−» with its row number takes it out
 await page.keyboard.press('NumpadDivide');await pop(page,'uncoded');
 await page.waitForTimeout(30);await page.keyboard.type('2');await page.keyboard.press('Enter');await gonePop(page,'uncoded');
 await rowsAre(page,4);
 assert.deepEqual((await grid(page))[3].slice(1,3),['1','أصناف متنوعة']);assert.equal(await total(page),'237.00');
 await page.keyboard.press('NumpadSubtract');await pop(page,'remove');await page.waitForTimeout(30);
 await page.keyboard.type('4');await page.keyboard.press('Enter');await rowsAre(page,3);
 // 7) F2 discount: Enter goes on to the amount
 await page.keyboard.press('F2');await pop(page,'discount');
 await page.keyboard.press('Enter');await page.waitForTimeout(30);await page.keyboard.type('5');await page.keyboard.press('Enter');await gonePop(page,'discount');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-total strong').textContent==='230.00');
 assert.match((await page.textContent('#pf .pf-sub')).replace(/\s+/g,' '),/خصم 5\.00 من 235\.00/);
 await shot(page,'desk-cashier');
 // «/» added after a discount: the discount is asked again, and neither eats the other
 await page.keyboard.press('NumpadDivide');await pop(page,'uncoded');await page.waitForTimeout(30);await page.keyboard.type('10');await page.keyboard.press('Enter');await rowsAre(page,4);
 assert.equal(await total(page),'245.00');
 await page.keyboard.press('F2');await pop(page,'discount');await page.keyboard.press('Enter');await page.waitForTimeout(30);await page.keyboard.type('5');await page.keyboard.press('Enter');await gonePop(page,'discount');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-total strong').textContent==='240.00');
 assert.equal((await grid(page))[3][9],'10.000','the «/» line keeps its money under a discount');
 await page.keyboard.press('NumpadSubtract');await pop(page,'remove');await page.waitForTimeout(30);await page.keyboard.type('4');await page.keyboard.press('Enter');await rowsAre(page,3);
 assert.equal(await total(page),'235.00');
 await page.keyboard.press('F2');await pop(page,'discount');await page.keyboard.press('Enter');await page.waitForTimeout(30);await page.keyboard.type('5');await page.keyboard.press('Enter');await gonePop(page,'discount');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-total strong').textContent==='230.00');
 // 8) C: «مبيعات نقدية», what he paid ready and selected; the change; Enter saves and a new empty bill is there
 await page.keyboard.press('KeyC');await pop(page,'cash');
 assert.equal(await page.textContent('#pf .pf-w-cash [data-v]'),'230.00');
 assert.equal(await page.inputValue('#pf .pf-w-cash [data-paid]'),'230.00');
 await page.waitForTimeout(1600);await page.keyboard.type('hijkmn');await page.keyboard.press('Enter');   // more than a second and a half after C: sooner, letters are an item's name, 3c below (Q W E R A S D F Z X are the quick buttons' keys, never letters of a money box)
 assert.deepEqual([await page.textContent('#pf .pf-w-cash .pf-err'),(await saved(table)).length],['اكتب المدفوع أرقام بس',0],'letters in the money box save nothing');
 await page.keyboard.type('250');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-w-cash [data-rest]').textContent==='20.00');
 await shot(page,'desk-cashier-cash');
 await page.keyboard.press('Enter');await gonePop(page,'cash');await rowsAre(page,0);
 await page.waitForFunction(()=>/اتحفظت ✓/.test(document.querySelector('#pf .pf-msg').textContent));
 let mine=await saved(table);
 assert.equal(mine.length,1,'the bill is on the system at once');
 assert.deepEqual(mine[0].items.map((x)=>[x.c,x.q,x.u,x.p]),[[4875,1,'pack',20],[7002,1,'pack',110],[1060,1,'unit',105]]);
 assert.match(mine[0].items[2].x,/^2029-01/);
 assert.deepEqual([mine[0].adjust,mine[0].total,mine[0].customer_id,mine[0].status],[-5,230,null,'pending'],'waiting for the robot');
 await page.waitForFunction(()=>/فواتير مستنية الروبوت: 2/.test(document.querySelector('#pf .pf-foot').textContent.replace(/\s+/g,' ')));
 assert.equal(await total(page),'0.00');
 // 9) R: «مبيعات آجلة»: the customer by his code, his account, over the limit = the owner's yes (No ready)
 await typeCode(page,'4875');await rowsAre(page,1);
 await page.keyboard.press('KeyR');await pop(page,'credit');await page.waitForTimeout(30);
 await page.keyboard.type('101');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-w-credit [data-name]').value==='عميل تجربة');
 assert.match((await page.textContent('#pf .pf-acct')).replace(/\s+/g,' '),/المديونية السابقة90 ج.*المديونية الجديدة110 ج.*حد المبيعات الآجلة100 ج/);
 assert.match(await page.textContent('#pf .pf-w-credit .pf-err'),/هيعدّي الحد/);
 await shot(page,'desk-cashier-credit');
 await page.waitForTimeout(100);await page.keyboard.type('104875');await page.keyboard.press('Enter');
 assert.deepEqual([await page.inputValue('#pf .pf-w-credit [data-paid]'),await page.textContent('#pf .pf-w-credit .pf-err')],['','ده رقم ملصق: اقفل الشباك الأول'],'the scanned digits are not money');
 await page.waitForTimeout(150);
 await page.keyboard.press('Enter');await page.keyboard.press('Enter');
 await pop(page,'ask');await page.keyboard.press('Enter');await gonePop(page,'ask');   // «لا»
 assert.equal((await saved(table)).length,1,'«لا» saves nothing');
 await page.keyboard.press('KeyR');await pop(page,'credit');await page.waitForTimeout(30);
 await page.keyboard.press('Enter');await page.keyboard.press('Enter');   // saved again: it must ask again
 await pop(page,'ask');
 assert.match(await page.textContent('#pf .pf-w-ask .pf-qtext'),/متجاوز الحد.*110 ج.*100 ج/);
 assert.ok(await page.$eval('#pf .pf-w-ask [data-no]',(b)=>b===document.activeElement),'«لا» is ready');
 await page.keyboard.press('KeyY');await gonePop(page,'ask');await rowsAre(page,0);
 await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===3);
 mine=await saved(table);
 const cr=mine.find((r)=>r.customer_id===101);
 assert.ok(cr&&cr.limit_ok_at,'his approval goes with the bill');
 // 10) «*» the quick-sale grid; Shift+X cancels after a yes
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await page.keyboard.press('NumpadMultiply');await pop(page,'quick');
 // like PharmaFly the first column is on the left, the pages are under the grid, and → goes to the right
 const spot=(s)=>page.locator('#pf .pf-w-quick '+s).first().boundingBox();
 assert.ok((await spot('[data-col="0"]')).x<(await spot('[data-col="2"]')).x);
 assert.ok((await spot('.pf-pages')).y>(await spot('.pf-qgrid')).y);
 await shot(page,'desk-quick-grid');
 await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.activeElement.dataset.col),'2');
 await page.keyboard.press('ArrowLeft');assert.equal(await page.evaluate(()=>document.activeElement.dataset.col),'0');
 await page.keyboard.press('Enter');await gonePop(page,'quick');await rowsAre(page,1);
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await page.keyboard.press('Shift+KeyX');await pop(page,'ask');await page.keyboard.press('KeyY');await rowsAre(page,0);
 // 11) Ctrl+R the return screen, Ctrl+S back to the sale; a second bill beside a first (PageUp goes back to it)
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المرتجعات');
 await shot(page,'desk-cashier-return');
 await page.keyboard.press('Control+KeyS');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المبيعات');
 await typeCode(page,'4875');await rowsAre(page,1);
 await page.keyboard.press('Control+KeyS');await rowsAre(page,0);
 assert.match(await page.textContent('#pf .pf-billno'),/فاتورة 2 من 2/);
 await page.keyboard.press('PageUp');await rowsAre(page,1);
 // Ctrl+Q leaves the cashier; Ctrl+S finds the open bill as it was
 await page.keyboard.press('Control+KeyQ');await page.waitForSelector('#pf.hidden',{state:'attached'});
 assert.equal(await page.isVisible('#homePanel'),true);
 await page.keyboard.press('Control+KeyS');await page.waitForSelector('#pf:not(.hidden)');await rowsAre(page,1);
 assert.match(await page.textContent('#pf .pf-billno'),/فاتورة 1 من 2/);
 // 12) F1: the guide of the cashier, over it
 await page.keyboard.press('F1');await page.waitForSelector('#dkGuide .dk-g-box');
 assert.match((await page.textContent('#dkGuide')).replace(/\s+/g,' '),/في الكاشير.*Shift\+X ?إلغاء العملية/);
 await page.keyboard.press('Escape');await page.waitForSelector('#dkGuide',{state:'detached'});
 // «مبيعات» on the menu: the saved bills; Esc back to the cashier
 await page.click('#pf [data-pf-go="list"]');await page.waitForSelector('#tsList:not(.hidden)');await page.waitForSelector('#pf.hidden',{state:'attached'});
 await page.keyboard.press('Escape');await page.waitForSelector('#pf:not(.hidden)');
 assert.ok(await fits(page),'nothing spills sideways');
 // a narrower computer screen still holds the whole screen
 await page.setViewportSize({width:1120,height:640});
 const U=await box(page,'#pf .pf-keys'),G=await box(page,'#pf .pf-grid');
 assert.ok(U.bottom<=640&&G.height>=96,'the keys and the grid stay on the screen ('+Math.round(U.bottom)+' / '+Math.round(G.height)+')');
 await shot(page,'desk-cashier-small');
},{home:true});

// owner 2026-12-06: «انت شيلت صور الاصناف و البحث الصوتى ليه عاوز صور الاصناف و البحث الصوتى و اقتراح البدايل على نفس الشاشه دى»: the item photos, «🎤», the
// alternatives beside the sale and «تقريب لـ5» in the cash window. The microphone here is a made-up one that "hears" what the test says
const SUB_STOCK=[...POS_STOCK,
 {item_id:8001,name:'CREAM ALT A',arabic_name:'',price:15,packs:4,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'},
 {item_id:8002,name:'CREAM ALT B',arabic_name:'',price:30,packs:2,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'}];
const SUB_COUNT={...POS_COUNT,items:[...POS_COUNT.items,{i:8001,n:'CREAM ALT A',s:0,p:1,v:1,b:[{x:null,k:4,u:0}],vp:1},{i:8002,n:'CREAM ALT B',s:0,p:1,v:1,b:[{x:'2028-05-28',k:2,u:0}]}]};
const SUB_GEN=[4875,8001,8002].map((id)=>({item_id:id,gkey:'cream|example 1%',confident:id!==8001,ingredients:'example 1%',form:'cream'}));
const fakeMic=(page)=>page.evaluate(()=>{window.__say=[];window.__hold=false;window.SpeechRecognition=class{
 start(){window.__lateEnd=this;this.endLater=()=>{};setTimeout(()=>{const words=window.__say.shift();if(words==null)return;   // nothing said yet: it goes on listening
  if(this.onresult)this.onresult({results:[Object.assign([{transcript:words}],{isFinal:true})]});if(window.__hold){const h=this.onend,r=this.onresult;this.endLater=()=>{if(r)r({results:[Object.assign([{transcript:words}],{isFinal:true})]});if(h)h()};return}setTimeout(()=>this.stop(),10)},20)}
 stop(){setTimeout(()=>{const end=this.onend;this.onend=null;if(end)end()},0)}}});
const say=(page,words)=>page.evaluate((w)=>{window.__say=[w]},words);

run('Desk face: «الكاشير» keeps the phone\'s helps: item photos (a tap = the item\'s sheet), «🎤» for the item, the customer and the memo, the alternatives beside the sale, «تقريب لـ5» in the cash window',async({page,base,table})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');
 await page.evaluate(([s,k,g,c])=>{window.__tables.ar_stock=s;window.__tables.ar_temp_sales=[];window.__tables.ar_customers=c;window.__tables.ar_store_items=[];window.__tables.ar_customer_stops=[];window.__tables.ar_store_generic=g;window.__storage['count/stock.json']=JSON.stringify(k)},[SUB_STOCK,SUB_COUNT,SUB_GEN,[...POS_CUST,{id:102,name:'عميل تجربة تاني',credit_limit:0,balance:0}]]);
 await fakeMic(page);
 await page.keyboard.press('Control+KeyS');
 await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await page.waitForFunction(()=>window.AskerTempSale.desk.view().loaded&&document.activeElement&&document.activeElement.id==='pfCode');
 await page.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('asker-ts-batches')).rows.length===6}catch(e){return false}});
 // 1) «🎤 قول اسم الصنف» on the sale: the search opens already listening, and what he says is searched
 await say(page,'cream');
 await page.click('#pf [data-pf-say]');await pop(page,'search');
 await page.waitForFunction(()=>document.querySelectorAll('#pf .pf-w-search tbody tr').length===3);
 assert.equal(await page.inputValue('#pfQ'),'cream');
 assert.equal(await page.$$eval('#pf .pf-w-search tbody tr .im-th',(b)=>b.length),3,'a photo beside every item found');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfQ');
 await shot(page,'desk-extras-search');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await gonePop(page,'search');await rowsAre(page,1);
 assert.equal((await grid(page))[0][2],'CREAM SMALL');
 // 2) the photo: in the line and bigger under the grid; a tap opens the item's sheet, Esc closes it and the code cell has the cursor again
 assert.ok((await page.$('#pf .pf-rows tr .pf-name .im-th'))&&(await page.$('#pf .pf-info > .im-th')),'photos in the line and in the box under the grid');
 await page.click('#pf .pf-rows tr .im-th');await page.waitForSelector('#imSheet:not([hidden]) .im-title');
 assert.equal(await page.textContent('#imSheet .im-title'),'CREAM SMALL');
 await page.keyboard.press('Escape');await page.waitForSelector('#imSheet',{state:'hidden'});
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await rowsAre(page,1);
 // 3) the alternatives by themselves beside the sale, cheapest first; a tap puts one in the line's place, and its date is asked
 await page.waitForSelector('#pf .pf-subs:not(.hidden) [data-pf-swap="8001"]');
 const subs=()=>page.$$eval('#pf .pf-subs [data-pf-swap]',(b)=>b.map((x)=>x.textContent.replace(/\s+/g,' ').trim()));
 assert.deepEqual(await subs(),['CREAM ALT A15.00 · الموجود 4 علبأرخص بـ 5 ج · اتأكد','CREAM ALT B30.00 · الموجود 2 علبةأغلى بـ 10 ج']);
 assert.equal((await page.textContent('#pf .pf-why')).trim(),'example 1% · كريم');
 await shot(page,'desk-extras');
 // a narrower computer screen: the alternatives, the seller and the keys all stay on it
 await page.setViewportSize({width:1120,height:640});
 const S=await box(page,'#pf .pf-subs'),F=await box(page,'#pf .pf-foot'),K=await box(page,'#pf .pf-keys');
 assert.ok(S.height>=110&&F.bottom<=640&&K.bottom<=640&&await fits(page),'the alternatives fit ('+Math.round(S.height)+' / '+Math.round(F.bottom)+' / '+Math.round(K.bottom)+')');
 await shot(page,'desk-extras-small');
 await page.setViewportSize({width:1366,height:768});
 await page.dblclick('#pf [data-pf-swap="8002"]');   // a double tap is one tap: the date's window stays open
 await page.waitForSelector('#tsExp:not(.hidden) .ts-exp-row');await page.waitForTimeout(120);
 assert.ok(await page.isVisible('#tsExp .ts-exp-card'));
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>/05\/2028/.test(document.querySelector('#pf .pf-rows').textContent));
 assert.deepEqual((await grid(page))[0].slice(1,4),['8002','CREAM ALT B','1'],'in its place, with its quantity');
 assert.equal(await total(page),'30.00');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 // 4) «تقريب لـ5»: a second line makes 108; one tap down or up, again to take it back; a discount typed takes its place
 await typeCode(page,'7001');await rowsAre(page,2);
 assert.equal(await total(page),'108.00');
 await page.keyboard.press('F2');await pop(page,'discount');await page.keyboard.press('Enter');await page.waitForTimeout(30);await page.keyboard.type('1');await page.keyboard.press('Enter');await gonePop(page,'discount');
 await page.keyboard.press('KeyC');await pop(page,'cash');
 const chips=()=>page.$$eval('#pf .pf-w-cash [data-round]',(b)=>b.map((x)=>{const c=x.cloneNode(true);c.querySelectorAll('kbd').forEach((k)=>k.remove());return c.textContent.replace(/\s+/g,' ').trim()}));
 const value=()=>page.textContent('#pf .pf-w-cash [data-v]'),paid=()=>page.inputValue('#pf .pf-w-cash [data-paid]');
 assert.deepEqual([await value(),await chips()],['107.00',['تقريب لـ 105.00 خصم 2.00','تقريب لـ 110.00 زيادة 3.00']]);
 await page.dblclick('#pf .pf-w-cash [data-round="3"]');
 assert.deepEqual([await value(),await paid(),await chips()],['110.00','110.00',['تقريب لـ 110.00 زيادة 3.00']]);
 await page.click('#pf .pf-w-cash [data-round]');
 assert.deepEqual([await value(),(await chips()).length],['107.00',2],'a second tap takes it back');
 await page.click('#pf .pf-w-cash [data-v]');await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-paid'));
 await page.mouse.click(20,400);await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-paid'));
 await page.click('#pf .pf-w-cash [data-extra]');await page.keyboard.press('Tab');await page.waitForTimeout(30);await page.keyboard.type('8');
 assert.deepEqual([await value(),await chips()],['100.00',[]],'a discount typed is the bill\'s adjustment; 100 needs no rounding');
 await page.keyboard.press('Control+KeyA');await page.keyboard.press('Backspace');
 assert.equal(await value(),'108.00');
 await shot(page,'desk-extras-cash');
 // Enter on a focused rounding button presses it, it saves nothing
 await page.focus('#pf .pf-w-cash [data-round="-3"]');await page.keyboard.press('Enter');
 assert.deepEqual([await value(),await paid(),(await table('ar_temp_sales')).length],['105.00','105.00',0]);
 await page.waitForTimeout(30);await page.keyboard.press('Enter');await gonePop(page,'cash');await rowsAre(page,0);
 await page.waitForFunction(()=>(window.__tables.ar_temp_sales||[]).length===1);
 const bill=(await table('ar_temp_sales'))[0];
 assert.deepEqual([bill.total,bill.adjust,bill.customer_id,bill.items.map((x)=>x.c)],[105,-3,null,[8002,7001]],'a cash bill saved with the rounding as its one adjustment');
 // 5) «🎤» for the customer, his note and the memo
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await typeCode(page,'4875');await rowsAre(page,1);
 await page.keyboard.press('KeyR');await pop(page,'credit');
 await page.evaluate(()=>{window.__hold=true});await say(page,'عميل تجربة');await page.click('#pf [data-voice="#pfCustName"]');
 await page.waitForSelector('#pf .pf-chits:not(.hidden) [data-h="1"]');
 await page.click('#pf .pf-chits [data-h="1"]');
 const chosenCode=await page.inputValue('#pf .pf-w-credit [data-code]');
 await page.evaluate(()=>window.__lateEnd.endLater());
 assert.deepEqual([await page.inputValue('#pf .pf-w-credit [data-code]'),await page.evaluate(()=>window.AskerVoice.listening()),await page.evaluate(()=>window.AskerTempSale.desk.view().cust.id)],[chosenCode,false,Number(chosenCode)],'late words change nothing');
 await say(page,'بعدين');await page.click('#pf [data-voice="#pfNote"]');await page.waitForFunction(()=>document.getElementById('pfNote').value==='بعدين');
 await page.click('#pf .pf-w-credit [data-paid]');await page.waitForTimeout(30);await page.keyboard.type('5');await page.evaluate(()=>window.__lateEnd.endLater());await page.keyboard.type('0');
 assert.deepEqual([await page.inputValue('#pf .pf-w-credit [data-paid]'),await page.inputValue('#pfNote')],['50','بعدين'],'the cursor stays on the money');
 await page.evaluate(()=>{window.__hold=false});await page.fill('#pf .pf-w-credit [data-paid]','');await page.fill('#pfNote','');
 await say(page,'عميل تجربة');await page.click('#pf [data-voice="#pfCustName"]');
 await page.waitForSelector('#pf .pf-chits:not(.hidden) [data-h="0"]');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCustName');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('#pf .pf-w-credit [data-code]').value==='101');
 await say(page,'ياخده بكرة');await page.click('#pf [data-voice="#pfNote"]');
 await page.waitForFunction(()=>document.getElementById('pfNote').value==='ياخده بكرة'&&!window.AskerVoice.listening()&&document.activeElement.id==='pfNote');
 await shot(page,'desk-extras-credit');
 // Enter on a «🎤» presses it (it listens again), it does not save the bill
 await page.focus('#pf [data-voice="#pfNote"]');await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>window.AskerVoice.listening()),true);
 assert.equal((await table('ar_temp_sales')).length,1,'nothing saved');
 // closing the window stops the listening
 await page.keyboard.press('Escape');await gonePop(page,'credit');
 await page.waitForFunction(()=>!window.AskerVoice.listening());
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await page.keyboard.press('KeyM');await pop(page,'memo');
 await page.fill('#pfMemo','');await say(page,'يتصل بيه');await page.click('#pf [data-voice="#pfMemo"]');
 await page.waitForFunction(()=>document.getElementById('pfMemo').value==='يتصل بيه');
 await shot(page,'desk-extras-memo');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfMemo');
 await page.keyboard.press('Enter');await gonePop(page,'memo');
 await page.waitForFunction(()=>/فيها مذكرة/.test(document.querySelector('#pf .pf-billno').textContent));
 // a substitute with a changing price is asked its price, as when it is typed
 await page.click('#pf [data-pf-swap="8001"]');await pop(page,'price');
 assert.equal(await page.textContent('#pf .pf-w-price output'),'CREAM ALT A');
 await page.keyboard.press('Escape');await gonePop(page,'price');
 // the phone: the same sale screen as always
 await page.setViewportSize({width:412,height:915});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=0');await ready(page);
 await page.click('.bottomnav [data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$('#pf'),null,'no cashier on the phone');
 await shot(page,'phone-extras');
},{home:true});

// owner 2026-12-06: the sale screen moves by its title, Ctrl+S goes round the open bills, F2 has quick buttons (a key under each: «ادوس وينزل في الخصم على طول») and ↓ ↑ between its two boxes
const seedWith=(page,stock,count)=>page.evaluate(([s,h,c,k])=>{window.__tables.ar_stock=s;window.__tables.ar_temp_sales=h;window.__tables.ar_customers=k;window.__tables.ar_store_items=[];window.__tables.ar_customer_stops=[];window.__storage['count/stock.json']=JSON.stringify(c)},[stock,POS_HELD,count,POS_CUST]);
const openCashier=async(page,base,stock,count,batches)=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');await seedWith(page,stock,count);
 await page.keyboard.press('Control+KeyS');await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await page.waitForFunction(()=>window.AskerTempSale.desk.view().loaded&&document.activeElement&&document.activeElement.id==='pfCode');
 await page.waitForFunction((n)=>{try{return JSON.parse(localStorage.getItem('asker-ts-batches')).rows.length===n}catch(e){return false}},batches);
};

run('Desk face: «الكاشير»: the sale screen is dragged by its title (any side), keeps its place and comes back on a double click; Ctrl+S goes round the open bills',async({page,base})=>{
 await openCashier(page,base,POS_STOCK,POS_COUNT,4);
 // 1) the title moves it: left, then down; where it was left is saved
 const S=()=>box(page,'#pf .pf-sale'),T=()=>box(page,'#pf .pf-sale .pf-title');
 // a point of the title that is on the screen (a dragged title may stick out of it)
 const grip=async()=>{const t=await T();return [Math.max(t.left,0)+10,t.top+10]};
 const drag=async(dx,dy)=>{const [x,y]=await grip();await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();await page.waitForTimeout(30)};
 assert.equal(await page.$eval('#pf .pf-title',(t)=>getComputedStyle(t).cursor),'move','the title shows it can be dragged');
 const s0=await S();
 await drag(-150,40);
 const s1=await S();
 assert.ok(Math.abs(s1.left-s0.left+150)<=2&&Math.abs(s1.top-s0.top-40)<=2,'dragged ('+Math.round(s1.left-s0.left)+', '+Math.round(s1.top-s0.top)+')');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('asker-pf-sale'))),[-150,40]);
 await shot(page,'desk-cashier-moved');
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 // it opens where he left it, also after the page is loaded again
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');await seedPos(page);
 await page.keyboard.press('Control+KeyS');await page.waitForSelector('#pf:not(.hidden) #pfCode');
 const s2=await S();
 assert.ok(Math.abs(s2.left-s1.left)<=2&&Math.abs(s2.top-s1.top)<=2,'where he left it ('+Math.round(s2.left-s1.left)+', '+Math.round(s2.top-s1.top)+')');
 // never out of reach: a part of the frame and its title stay in the window
 await drag(-4000,-4000);
 const farT=await T();
 assert.ok(farT.right>=59&&farT.top>=-1&&farT.top<=100,'far left and up: its title is still there to hold ('+Math.round(farT.right)+' / '+Math.round(farT.top)+')');
 await drag(4000,4000);
 const nearT=await T();
 assert.ok(nearT.left<=1366-59&&nearT.top<=768-39&&nearT.top>=300,'far right and down: its title is still there to hold ('+Math.round(nearT.left)+' / '+Math.round(nearT.top)+')');
 // a double click on the title brings it back
 {const [x,y]=await grip();await page.mouse.dblclick(x,y)}
 const s3=await S();
 assert.ok(Math.abs(s3.left-s0.left)<=1&&Math.abs(s3.top-s0.top)<=1,'back in its place');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('asker-pf-sale'))),[0,0]);
 // it still takes the keys: the cursor is in the code cell, a code adds a line
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await typeCode(page,'4875');await rowsAre(page,1);

 // 2) Ctrl+S: the open bill after this one (1 → 2 → 3 → 1); on the last one, with something in it, a new bill (3 at most)
 const bill=()=>page.textContent('#pf .pf-billno');
 const is=async(n,of,rows,why)=>{await rowsAre(page,rows);await page.waitForFunction(([a,b])=>new RegExp('فاتورة '+a+' من '+b).test(document.querySelector('#pf .pf-billno').textContent),[n,of]);
  await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');assert.match(await bill(),new RegExp('فاتورة '+n+' من '+of),why)};
 await is(1,1,1,'one bill with a line');
 await page.keyboard.press('Control+KeyS');await is(2,2,0,'the last bill has something in it: a new one');
 await typeCode(page,'7001');await rowsAre(page,1);
 await page.keyboard.press('Control+KeyS');await is(3,3,0,'a third');
 await page.keyboard.press('Control+KeyS');await is(1,3,1,'the last one is empty: round to the first');
 assert.deepEqual((await grid(page))[0].slice(1,3),['4875','CREAM SMALL'],'the bill he left keeps its line');
 await page.keyboard.press('Control+KeyS');await is(2,3,1);
 assert.deepEqual((await grid(page))[0].slice(1,3),['7001','EXAMPLE FEN 400 30TAB']);
 await page.keyboard.press('Control+KeyS');await is(3,3,0);
 await typeCode(page,'4875');await rowsAre(page,1);
 await page.keyboard.press('Control+KeyS');await is(1,3,1,'3 bills open, the last one has a line: no fourth, round to the first');
 // PageDown and PageUp are as they were
 await page.keyboard.press('PageDown');await is(2,3,1);
 await page.keyboard.press('PageUp');await is(1,3,1);
 // Ctrl+R then Ctrl+S: the empty return screen is a sale again, on the same bill
 // a bill cancelled while the others are open has no window now: the next one is live; Ctrl+S comes round to the empty place and a new bill opens there
 await page.keyboard.press('Shift+KeyX');await pop(page,'ask');await page.keyboard.press('KeyY');await is(2,3,1,'the next window is live');
 await page.keyboard.press('Control+KeyS');await is(3,3,1);
 await page.keyboard.press('Control+KeyS');await is(1,3,0,'the empty place is where the next bill opens');
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المرتجعات');
 await page.keyboard.press('Control+KeyS');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المبيعات');
 assert.match(await bill(),/فاتورة 1 من 3/);
 await shot(page,'desk-cashier-bills');
 // an empty return bill that was LEFT stays a return when Ctrl+S comes round to it (it is not turned into a sale behind his back)
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المرتجعات');
 await page.keyboard.press('PageDown');await is(2,3,1);
 await page.keyboard.press('Control+KeyS');await is(3,3,1);
 await page.keyboard.press('Control+KeyS');await is(1,3,0);
 assert.equal(await page.textContent('#pf .pf-title'),'تسجيل المرتجعات','still the return screen');
},{home:true});

// a one-pound item: a quick discount never takes the bill below nothing to pay
const PENNY_STOCK=[...POS_STOCK,{item_id:9001,name:'PENNY ITEM',arabic_name:'',price:2,packs:9,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'}];
const PENNY_COUNT={...POS_COUNT,items:[...POS_COUNT.items,{i:9001,n:'PENNY ITEM',s:0,p:1,v:1,b:[{x:null,k:9,u:0}]}]};
const quickOf=(page,w)=>page.$$eval(`#pf .pf-w-${w} [data-quick]`,(b)=>b.map((x)=>[x.dataset.quick,x.querySelector('kbd').textContent,x.textContent.replace(/\s+/g,' ').trim()]));
const roundsOf=(page,w)=>page.$$eval(`#pf .pf-w-${w} [data-round]`,(b)=>b.map((x)=>[x.querySelector('kbd').textContent,[...x.childNodes].filter((n)=>n.nodeName!=='KBD').map((n)=>n.textContent).join('').replace(/\s+/g,' ').trim()]));
const QUICK_SEEN=[['-0.5','Q','خصم ½Q'],['-1','W','خصم 1W'],['-2','E','خصم 2E'],['-3','R','خصم 3R'],['0.5','A','زوّد ½A'],['1','S','زوّد 1S'],['2','D','زوّد 2D'],['3','F','زوّد 3F']];

run('Desk face: «الكاشير»: F2 has «خصم ½ 1 2 3» and «زوّد ½ 1 2 3» with a key under each (a press goes onto the bill and the window closes), ↓ ↑ between the two boxes; the cash window has the same; nothing goes below zero',async({page,base,table})=>{
 await openCashier(page,base,PENNY_STOCK,PENNY_COUNT,5);
 await typeCode(page,'4875');await rowsAre(page,1);await typeCode(page,'7001');await rowsAre(page,2);
 assert.equal(await total(page),'98.00');
 const focusedBox=()=>page.evaluate(()=>{const a=document.activeElement;return a&&['data-pc','data-am','data-paid'].find((k)=>a.hasAttribute(k))});
 const sub=async()=>(await page.textContent('#pf .pf-sub')).replace(/\s+/g,' ');
 const f2=async()=>{await page.keyboard.press('F2');await pop(page,'discount')};
 const gone=async(t)=>{await gonePop(page,'discount');await page.waitForFunction((x)=>document.querySelector('#pf .pf-total strong').textContent===x,t);await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode')};
 // 1) F2: the percentage first, ↓ goes to the amount and ↑ back (as PharmaFly); the eight buttons, each with its key; the two roundings
 await f2();
 assert.equal(await focusedBox(),'data-pc');
 await page.keyboard.press('ArrowDown');assert.equal(await focusedBox(),'data-am');
 await page.keyboard.press('ArrowUp');assert.equal(await focusedBox(),'data-pc');
 assert.deepEqual(await quickOf(page,'discount'),QUICK_SEEN);
 assert.deepEqual(await roundsOf(page,'discount'),[['Z','تقريب لـ 95.00 خصم 3.00'],['X','تقريب لـ 100.00 زيادة 2.00']]);
 assert.equal(await page.textContent('#pf .pf-w-discount [data-v]'),'98.00');
 await shot(page,'desk-f2-quick');
 // 2) a key goes onto the bill at once, the window closes: «خصم 1» = W
 await page.keyboard.press('KeyW');await gone('97.00');
 assert.match(await sub(),/خصم 1\.00 من 98\.00/);
 // a double click on a button is one press; the bill under the window is not touched
 await page.evaluate(()=>{window.__dbl=0;document.addEventListener('dblclick',()=>{window.__dbl++},true)});
 await f2();await page.dblclick('#pf .pf-w-discount [data-quick="-2"]');await gone('96.00');
 assert.equal((await grid(page)).length,2);
 assert.equal(await page.evaluate(()=>window.__dbl),0,'the browser\'s «dblclick» that follows is not heard by what is under the closed window');
 // «زوّد 3» = F, then «خصم 2» = E: each is the bill's whole adjustment (not added to the one before)
 await f2();await page.keyboard.press('KeyF');await gone('101.00');
 assert.match(await sub(),/زيادة 3\.00 من 98\.00/);
 await f2();await page.keyboard.press('KeyE');await gone('96.00');
 // «تقريب لـ5» down = Z, from what the bill is now
 await f2();
 assert.deepEqual(await roundsOf(page,'discount'),[['Z','تقريب لـ 95.00 خصم 1.00'],['X','تقريب لـ 100.00 زيادة 4.00']]);
 await page.keyboard.press('KeyZ');await gone('95.00');
 // a typed amount still works: ↓ to the amount, 7, Enter
 await f2();await page.keyboard.press('ArrowDown');await page.waitForTimeout(30);await page.keyboard.type('7');await page.keyboard.press('Enter');await gone('91.00');
 assert.match(await sub(),/خصم 7\.00 من 98\.00/);
 // Enter on a focused button presses it and takes the window with it
 await f2();await page.focus('#pf .pf-w-discount [data-quick="1"]');await page.keyboard.press('Enter');await gone('99.00');
 assert.equal((await table('ar_temp_sales')).filter((r)=>r.id!=='held-1').length,0,'nothing was saved by any of it');

 // 3) the cash window: the same buttons; a second press takes it back; a typed discount takes its place; ↓ ↑ in its discount boxes; Z / X the roundings
 await page.keyboard.press('KeyC');await pop(page,'cash');
 const value=()=>page.textContent('#pf .pf-w-cash [data-v]'),paid=()=>page.inputValue('#pf .pf-w-cash [data-paid]');
 assert.deepEqual([await value(),await paid()],['99.00','99.00']);
 assert.deepEqual(await quickOf(page,'cash'),QUICK_SEEN);
 await shot(page,'desk-cash-quick');
 await page.keyboard.press('KeyW');
 assert.deepEqual([await value(),await paid(),await focusedBox()],['97.00','97.00','data-paid'],'the window stays; the cursor is on the money');
 assert.equal(await page.$eval('#pf .pf-w-cash [data-quick="-1"]',(b)=>b.classList.contains('on')),true);
 await page.keyboard.press('KeyW');
 assert.deepEqual([await value(),await page.$eval('#pf .pf-w-cash [data-quick="-1"]',(b)=>b.classList.contains('on'))],['99.00',false],'a second press takes it back, to what the bill was');
 await page.keyboard.press('KeyW');
 await page.keyboard.press('F2');assert.equal(await focusedBox(),'data-pc');
 await page.keyboard.press('ArrowDown');assert.equal(await focusedBox(),'data-am');
 await page.waitForTimeout(30);await page.keyboard.type('8');
 assert.deepEqual([await value(),await roundsOf(page,'cash'),await page.$$eval('#pf .pf-w-cash [data-quick].on',(b)=>b.length)],['90.00',[],0],'a typed discount takes the button\'s place');
 await page.keyboard.press('Control+KeyA');await page.keyboard.press('Backspace');
 assert.equal(await value(),'98.00');
 await page.keyboard.press('ArrowUp');assert.equal(await focusedBox(),'data-pc');
 await page.keyboard.press('KeyS');
 assert.deepEqual([await value(),await roundsOf(page,'cash')],['99.00',[['Z','تقريب لـ 95.00 خصم 4.00'],['X','تقريب لـ 100.00 زيادة 1.00']]]);
 await page.keyboard.press('KeyX');
 assert.deepEqual([await value(),await paid(),await roundsOf(page,'cash')],['100.00','100.00',[['Z','تقريب لـ 100.00 زيادة 1.00']]]);
 await page.focus('#pf .pf-w-cash [data-paid]');await page.keyboard.press('Enter');await gonePop(page,'cash');await rowsAre(page,0);
 await page.waitForFunction(()=>(window.__tables.ar_temp_sales||[]).filter((r)=>r.id!=='held-1').length===1);
 const one=(await table('ar_temp_sales')).filter((r)=>r.id!=='held-1')[0];
 assert.deepEqual([one.total,one.adjust,one.items.map((x)=>x.c)],[100,2,[4875,7001]],'saved with the button\'s figure as its one adjustment');

 // 3b) S inside the cash window = «زوّد 1»; a key held down is one press
 await typeCode(page,'9001');await rowsAre(page,1);
 assert.equal(await total(page),'2.00');
 await page.keyboard.press('KeyC');await pop(page,'cash');await page.keyboard.press('KeyC');
 assert.equal(await value(),'2.00','the letter that opened it did nothing inside it');
 await page.waitForTimeout(800);await page.keyboard.press('KeyS');
 assert.equal(await value(),'3.00','a later S does');
 await page.keyboard.down('KeyW');await page.keyboard.down('KeyW');await page.keyboard.up('KeyW');
 assert.equal(await value(),'1.00','a held key is one press, not a press and a press back');
 await page.keyboard.press('Escape');await gonePop(page,'cash');
 assert.equal(await total(page),'2.00','closing the window changed nothing on the bill');
 // S = «حفظ للإسترجاع» (owner 2026-12-24: it opened the cash window exactly like C): put aside by name, no sale, and back from «خيارات»
 {const n0=(await table('ar_temp_sales')).length,held=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('asker-ts-held')||'[]').map((h)=>[h.name,h.bill.cart.length]));
  await page.keyboard.press('KeyS');await pop(page,'hold');assert.equal(await page.locator('#pf .pf-w-cash').count(),0,'S takes no money');
  await page.keyboard.press('Enter');assert.match(await page.textContent('#pf .pf-w-hold .pf-err'),/ادخل اسم/);
  await page.keyboard.type('زبون الحفظ',{delay:20});await page.keyboard.press('Enter');await gonePop(page,'hold');await rowsAre(page,0);
  assert.deepEqual(await held(),[['زبون الحفظ',1]]);assert.equal((await table('ar_temp_sales')).length,n0,'no sale was saved');
  await page.evaluate(()=>[...document.querySelectorAll('#pf button')].find((b)=>/^خيارات/.test(b.textContent.trim())).click());await pop(page,'options');
  await page.evaluate(()=>[...document.querySelectorAll('#pf .pf-w-options [data-m]')].find((b)=>/تذاكر مبيعات محفوظة/.test(b.textContent)).click());await pop(page,'held');
  assert.match((await page.textContent('#pf .pf-w-held tbody')).replace(/\s+/g,' '),/زبون الحفظ.*2\.00/);await shot(page,'desk-cashier-held');
  await page.keyboard.press('Enter');await gonePop(page,'held');await rowsAre(page,1);assert.equal(await total(page),'2.00');assert.deepEqual(await held(),[]);
  await page.keyboard.press('KeyS');await pop(page,'hold');assert.equal(await page.inputValue('#pf .pf-w-hold [data-n]'),'زبون الحفظ','held again under the same name');
  await page.keyboard.press('Escape');await gonePop(page,'hold');await rowsAre(page,1)}
 // 3c) an item's name that starts with a command letter (C R S M) is typed, not run, and nothing is saved (owner 2026-12-23)
 {const cellIs=(w)=>page.waitForFunction((x)=>!document.querySelector('#pf .pf-pop')&&document.querySelector('#pfCode').value===x,w),atCell=()=>page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
  const was=(await table('ar_temp_sales')).length;
  for(const [w,delay] of [['cefax',0],['cefax',280],['cat',280],['sera',0],['rivo',0],['mobic',0]]){
   await atCell();await page.keyboard.type(w,{delay});await cellIs(w);await page.keyboard.press('Enter');await pop(page,'search');assert.equal(await page.inputValue('#pfQ'),w);
   await page.keyboard.press('Escape');await gonePop(page,'search')}
  assert.equal((await table('ar_temp_sales')).length,was,'typing a name saved no bill');assert.equal(await total(page),'2.00');
  // a capital X is Shift+X, «cancel the bill»: alone it asks, with more letters it is a name (Xarelto)
  await atCell();await page.keyboard.press('Shift+KeyX');await page.keyboard.type('arelto');await cellIs('Xarelto');await page.keyboard.press('Enter');await pop(page,'search');
  await page.keyboard.press('Escape');await gonePop(page,'search');assert.equal(await total(page),'2.00');
  // «10%» typed as it is said is 10 per cent
  await atCell();await f2();await page.keyboard.type('10%');assert.equal(await page.inputValue('#pf .pf-w-discount [data-pc]'),'10');await page.keyboard.press('Escape');await gonePop(page,'discount');
  // the letter alone still opens its window; an amount right after C goes into «المدفوع»; Esc before it opens calls it off
  await atCell();await page.keyboard.press('KeyM');await pop(page,'memo');await page.keyboard.press('Escape');await gonePop(page,'memo');
  await atCell();await page.keyboard.press('KeyC');await page.waitForTimeout(80);await page.keyboard.type('50');await pop(page,'cash');
  await page.waitForFunction(()=>document.querySelector('#pf .pf-w-cash [data-paid]').value==='50');await page.keyboard.press('Escape');await gonePop(page,'cash');
  await atCell();await page.keyboard.press('KeyC');await page.keyboard.press('Escape');await page.waitForTimeout(350);assert.equal(await page.locator('#pf .pf-pop').count(),0);
  // a customer's name typed in the code box moves to the name box
  await atCell();await page.keyboard.press('KeyR');await pop(page,'credit');await page.keyboard.type('عميل');
  assert.deepEqual([await page.inputValue('#pf .pf-w-credit [data-code]'),await page.inputValue('#pf .pf-w-credit [data-name]')],['','عميل']);
  await page.keyboard.press('Escape');await gonePop(page,'credit')}
 // 4) a discount never takes the bill below nothing to pay: «خصم 3» on a 2-pound bill is 2
 await f2();await page.keyboard.press('KeyR');await gone('0.00');
 assert.match(await sub(),/خصم 2\.00 من 2\.00/);
 // 5) the credit window: ↓ ↑ between its discount boxes too
 await page.keyboard.press('KeyR');await pop(page,'credit');
 await page.focus('#pf .pf-w-credit [data-pc]');
 await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-am')),true);
 await page.keyboard.press('ArrowUp');assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-pc')),true);
 await page.keyboard.press('Escape');await gonePop(page,'credit');
 // 6) a narrower computer screen holds the whole F2 window
 await page.setViewportSize({width:1120,height:640});
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 await f2();
 const W=await box(page,'#pf .pf-w-discount');
 assert.ok(W.top>=0&&W.bottom<=640&&W.right<=1120&&W.left>=0&&await fits(page),'the F2 window fits ('+Math.round(W.top)+' / '+Math.round(W.bottom)+')');
 await shot(page,'desk-f2-quick-small');
 await page.keyboard.press('Escape');await gonePop(page,'discount');
 // 7) the phone: nothing of it
 await page.setViewportSize({width:412,height:915});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=0');await ready(page);
 await page.click('.bottomnav [data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$('#pf'),null,'no cashier on the phone');
 assert.equal(await page.$('.pf-quick'),null,'and none of its buttons');
 await shot(page,'phone-quick');
},{home:true});

// each open bill (and each return) is a window of its own: dragged by its title on its own, a press makes it the live one, a saved or cancelled bill's window closes
run('Desk face: «الكاشير»: with two or three bills open each bill (and each return) is a window of its own, dragged by its title on its own; a press makes it the live one; a saved or cancelled bill\'s window closes',async({page,base,table})=>{
 await openCashier(page,base,POS_STOCK,POS_COUNT,4);
 const multi=()=>page.$eval('#pf .pf-body',(b)=>b.classList.contains('pf-multi'));
 const ghosts=()=>page.$$eval('#pf .pf-g',(g)=>g.map((x)=>({slot:Number(x.dataset.slot),ret:x.classList.contains('pf-g-ret'),text:x.textContent.replace(/\s+/g,' ').trim(),total:x.querySelector('.pf-g-total strong').textContent,rows:x.querySelectorAll('tbody tr').length})));
 const slots=async()=>(await ghosts()).map((g)=>g.slot).sort();
 const bill=()=>page.textContent('#pf .pf-billno');
 const wins=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('asker-pf-wins')||'{}'));
 const S=()=>box(page,'#pf .pf-sale'),T=()=>box(page,'#pf .pf-sale .pf-title');
 const G=(n)=>box(page,`#pf .pf-g[data-slot="${n}"]`),GT=(n)=>box(page,`#pf .pf-g[data-slot="${n}"] .pf-g-title`);
 const near=(a,b,why)=>assert.ok(Math.abs(a.left-b.left)<=2&&Math.abs(a.top-b.top)<=2&&Math.abs(a.width-b.width)<=2,why+' ('+Math.round(a.left-b.left)+', '+Math.round(a.top-b.top)+')');
 const mid=(t)=>[t.left+t.width/2,t.top+t.height/2];
 const drag=async(t,dx,dy,top)=>{const [x,y0]=mid(t),y=top?t.top+4:y0;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();await page.waitForTimeout(40)};
 const inCell=()=>page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='pfCode');
 const title=()=>page.textContent('#pf .pf-sale .pf-title');
 const toBill=(n)=>page.waitForFunction((k)=>new RegExp('فاتورة '+k+' من 3').test(document.querySelector('#pf .pf-billno').textContent),n);
 // 1) one bill: the screen as it always was, no other window
 await typeCode(page,'4875');await rowsAre(page,1);
 assert.deepEqual([await multi(),await ghosts(),await page.isVisible('#pf .pf-live')],[false,[],false],'one bill: no windows beside it');
 const alone=await S();
 assert.ok(alone.width>900,'one bill fills the screen ('+Math.round(alone.width)+')');
 // 2) Ctrl+S: a second bill. The first stays on the screen in a window of its own, the new one is the live one
 await page.keyboard.press('Control+KeyS');await rowsAre(page,0);
 assert.match(await bill(),/فاتورة 2 من 2/);
 assert.equal(await multi(),true);
 let g=await ghosts();
 assert.deepEqual([g.length,g[0].slot,g[0].total,g[0].rows],[1,0,'20.00',1]);
 assert.match(g[0].text,/CREAM SMALL/);
 assert.equal(await page.isVisible('#pf .pf-live'),true,'the live one says so');
 const s2=await S(),g0=await G(0);
 assert.ok(s2.width<800&&s2.width>600&&s2.top>=46&&s2.bottom<=768,'a bit smaller, inside the screen ('+Math.round(s2.width)+' x '+Math.round(s2.height)+')');
 assert.ok(Math.abs(g0.width-s2.width)<=2&&Math.abs(g0.height-s2.height)<=2,'the other window is the same size');
 assert.ok(s2.left>g0.left&&s2.top>g0.top,'each sits a little after the one before');
 assert.ok(Math.abs(((await T()).top-s2.top)-((await GT(0)).top-g0.top))<=2,'the live title sits where a look-only window\'s title sits (the badge does not push it down)');
 // 3) a second line, a third bill, a return in it
 await typeCode(page,'7001');await rowsAre(page,1);
 await page.keyboard.press('Control+KeyS');await rowsAre(page,0);
 assert.match(await bill(),/فاتورة 3 من 3/);
 assert.deepEqual(await slots(),[0,1]);
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('#pf .pf-title').textContent==='تسجيل المرتجعات');
 await typeCode(page,'4875');await rowsAre(page,1);
 assert.equal(await multi(),true);
 await shot(page,'desk-cashier-windows');
 // 4) each is dragged on its own, by its title: the live one (the return)…
 const w2=await S();
 await drag(await T(),-100,20);
 const w2b=await S();
 assert.ok(Math.abs(w2b.left-w2.left+100)<=2&&Math.abs(w2b.top-w2.top-20)<=2,'the live window moved ('+Math.round(w2b.left-w2.left)+', '+Math.round(w2b.top-w2.top)+')');
 assert.deepEqual((await wins())['2'],[-100,20],'kept by the bill\'s number');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('asker-pf-sale')||'[0,0]')),[0,0],'the single-bill place is not touched');
 await inCell();
 // …and another one (bill 1): it moves alone, nothing else moves, nothing is switched
 const a1=await G(1),b0=await G(0);
 await drag(await GT(0),40,30);
 const b0b=await G(0);
 assert.ok(Math.abs(b0b.left-b0.left-40)<=2&&Math.abs(b0b.top-b0.top-30)<=2,'the other window moved ('+Math.round(b0b.left-b0.left)+', '+Math.round(b0b.top-b0.top)+')');
 near(await G(1),a1,'the third window stayed');near(await S(),w2b,'the live one stayed');
 assert.match(await bill(),/فاتورة 3 من 3/,'a drag does not switch the bill');
 assert.deepEqual((await wins())['0'],[40,30]);
 assert.equal(await title(),'تسجيل المرتجعات');
 // 5) a press on a window makes it the live one: the window he left stays where he left it, the cursor is in the code cell
 {const [x,y]=mid(await GT(1));await page.mouse.click(x,y)}
 await page.waitForFunction(()=>/فاتورة 2 من 3/.test(document.querySelector('#pf .pf-billno').textContent));
 await rowsAre(page,1);await inCell();
 assert.equal((await grid(page))[0][1],'7001','the second bill\'s line');
 assert.equal(await title(),'تسجيل المبيعات');
 assert.deepEqual(await slots(),[0,2]);
 g=await ghosts();
 assert.deepEqual([g.find((x)=>x.slot===2).ret,g.find((x)=>x.slot===2).rows,g.find((x)=>x.slot===2).total],[true,1,'20.00'],'the return is a window with a red title');
 near(await G(2),w2b,'the return stays where he left it');
 near(await S(),a1,'the bill pressed is where it was');
 // 6) the keys go to the live window only; the others are look-only
 await typeCode(page,'4875');await rowsAre(page,2);
 g=await ghosts();
 assert.deepEqual([g.find((x)=>x.slot===0).rows,g.find((x)=>x.slot===2).rows],[1,1],'the other windows did not change');
 // 7) the place is kept when the page is loaded again; a double click on the live title brings the window back to its place
 await drag(await T(),60,10);
 assert.deepEqual((await wins())['1'],[60,10]);
 const moved=await S();
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');await seedPos(page);
 await page.keyboard.press('Control+KeyS');await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await rowsAre(page,2);await toBill(2);await inCell();
 near(await S(),moved,'it opens where he left it');
 assert.deepEqual(await slots(),[0,2],'the other bills are still there');
 {const t=await T();const [x,y]=mid(t);await page.mouse.dblclick(x,y)}
 assert.deepEqual((await wins())['1'],[0,0]);
 near(await S(),a1,'back in its place');
 // a press on the BODY of a window works too, not only on its title; Ctrl+S then goes on to the next bill
 {const g=await G(0);await page.mouse.click(g.left+30,g.top+g.height/2)}
 await toBill(1);await rowsAre(page,1);await inCell();
 await page.keyboard.press('Control+KeyS');await toBill(2);await rowsAre(page,2);await inCell();
 // a window of the screen is open (the cash window): another bill's window must not switch the bill under it, even when its title is up in the strip the shade does not cover
 const g0home=await G(0);
 await drag(await GT(0),0,-400,true);
 const up0=await GT(0);
 assert.ok(up0.top<46,'the title is up in the strip over the shade ('+Math.round(up0.top)+')');
 await page.keyboard.press('KeyC');await pop(page,'cash');
 const owed=await page.textContent('#pf .pf-w-cash [data-v]');
 await page.mouse.click(up0.left+up0.width/2,up0.top+4);
 await page.waitForTimeout(80);
 assert.deepEqual([await page.isVisible('#pf .pf-w-cash'),await bill(),await page.textContent('#pf .pf-w-cash [data-v]')],[true,'فاتورة 2 من 3',owed],'the window and its bill are untouched');
 await page.keyboard.press('Escape');await gonePop(page,'cash');await inCell();
 await drag(await GT(0),0,g0home.top-(await G(0)).top,true);
 near(await G(0),g0home,'the window is back where it was');
 // 8) a smaller screen: every window is inside it
 await page.setViewportSize({width:1120,height:640});
 await inCell();
 const small=[await S(),await G(0)];
 assert.ok(small.every((b)=>b.top>=0&&b.bottom<=640&&b.left>=0&&b.right<=1120)&&await fits(page),'the windows fit 1120 x 640 ('+small.map((b)=>Math.round(b.width)+'x'+Math.round(b.height)).join(' ')+')');
 await shot(page,'desk-cashier-windows-small');
 await page.setViewportSize({width:1366,height:768});
 await inCell();
 // 9) a cancelled bill (not the only one): its window closes and the next window is the live one
 await page.keyboard.press('Shift+KeyX');await pop(page,'ask');await page.keyboard.press('KeyY');await gonePop(page,'ask');
 await page.waitForFunction(()=>/فاتورة 3 من 3/.test(document.querySelector('#pf .pf-billno').textContent));
 await rowsAre(page,1);
 assert.deepEqual([await title(),await slots()],['تسجيل المرتجعات',[0]],'the cancelled bill has no window now');
 // 10) Ctrl+S from the last window: a new bill takes the empty place, where its window was
 await page.keyboard.press('Control+KeyS');await rowsAre(page,0);
 assert.match(await bill(),/فاتورة 2 من 3/);
 assert.deepEqual([await title(),await slots()],['تسجيل المبيعات',[0,2]]);
 near(await S(),a1,'the new bill opens where bill 2 was');
 // 11) a saved bill (not the only one): its window closes too, and the bill is on the system
 await typeCode(page,'7001');await rowsAre(page,1);
 await page.keyboard.press('KeyC');await pop(page,'cash');await page.keyboard.press('Enter');await gonePop(page,'cash');
 await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===2);
 await page.waitForFunction(()=>/فاتورة 3 من 3/.test(document.querySelector('#pf .pf-billno').textContent));
 await rowsAre(page,1);
 assert.deepEqual([await title(),await slots()],['تسجيل المرتجعات',[0]],'the saved bill has no window now');
 const mine=await saved(table);
 assert.deepEqual([mine.length,mine[0].kind,mine[0].items.map((x)=>[x.c,x.q,x.u,x.p]),mine[0].total],[1,'sale',[[7001,1,'pack',78]],78],'the bill itself is saved as it always was');
 // bill 2 is empty now, between two full ones: Ctrl+S still reaches every bill that has something (not only the last two)
 await page.keyboard.press('Control+KeyS');await toBill(2);await rowsAre(page,0);
 await page.keyboard.press('Control+KeyS');await toBill(1);await rowsAre(page,1);
 await page.keyboard.press('Control+KeyS');await toBill(3);await rowsAre(page,1);
 // 12) the last other bill goes: one window again, full size, in the place it always had
 await page.keyboard.press('Shift+KeyX');await pop(page,'ask');await page.keyboard.press('KeyY');await gonePop(page,'ask');
 await page.waitForFunction(()=>/فاتورة 1 من 3/.test(document.querySelector('#pf .pf-billno').textContent));
 await rowsAre(page,1);
 assert.deepEqual([await multi(),await ghosts()],[false,[]]);
 near(await S(),alone,'one window again, as it was');
},{home:true});
