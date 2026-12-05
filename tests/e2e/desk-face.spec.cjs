// «أجزا على الكمبيوتر» (owner 2026-11-29 «اى تعديل عالسيستم يتنسخ للبرنامج و العكس»; the way, 2026-12-05 «ابدأ»): ONE page, two faces.
// On the phone nothing changes; on the laptop (?desk=1, or a wide screen with a mouse) the same page gets the side list on the right,
// which presses the phone's own buttons, the keys Alt+1…6 / F2 / F3, and a wider page. Every new or changed screen is looked at in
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
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec',(b)=>b.map((x)=>x.querySelector('span').textContent.trim())),['الكاشير','الرئيسية','المشتريات','الحسابات','المبيعات','خدمة العملاء','التقارير','الإعدادات']);
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec kbd',(b)=>b.map((x)=>x.textContent)),['F2','Alt+1','Alt+2','Alt+3','Alt+4','Alt+5','Alt+6','Alt+0']);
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

 // 4) the keys: Alt+number = the sections, Alt+6 = the reports, F2 = the temporary sale, F3 = the search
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
 await page.keyboard.press('F2');
 await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$eval('.subbar [data-tab="tempsale"]',(b)=>b.classList.contains('on')),true);
 await page.keyboard.press('Alt+Digit1'); // from inside the sale's search box too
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
 await page.keyboard.press('Alt+KeyN');
 await page.waitForSelector('#homePanel:not(.hidden)');
 const notesShown=await page.waitForSelector('#notesCard:not(.hidden)',{timeout:4000}).then(()=>true,()=>false);
 if(notesShown)await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='ntText');
 console.log('  Alt+N: home'+(notesShown?' + the cursor in «ملاحظاتي»':' (the notes card stays hidden in the fake)'));
},{home:true});

// «الكاشير» (owner 2026-12-05: «تعمل بيع حقيقي كاشير وهو مربوط باللي على الموبايل», then «ا، ابدأ» on the mockup): the same «البيع المؤقت», a till's
// face and keys on the laptop (ar/desk-pos.js). Each bill saved goes to the system at once (the phone sees it), and the stock shown drops by the bills
// PharmaFly's copy does not have yet. Made-up items only.
const POS_STOCK=[
 {item_id:1060,name:'ITEM ONE 14TAB',arabic_name:'صنف تجربة',price:210,packs:5,units:1,parts:2,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'},
 {item_id:4875,name:'CREAM SMALL',arabic_name:'كريم صغير',price:20,packs:3,units:0,parts:1,exp_near:null,other:[],data_at:'2026-11-12 22:00:00'}];
// a bill another phone saved, the robot has not typed it into PharmaFly yet: its box is not on the shelf any more
const POS_HELD=[{id:'held-1',no:1,sold_at:new Date().toISOString(),kind:'sale',customer_id:null,customer_name:null,items:[{c:4875,n:'CREAM SMALL',q:1,u:'pack',p:20}],total:20,paid:20,adjust:0,note:null,status:'pending'}];
const seedPos=(page)=>page.evaluate(([s,h])=>{window.__tables.ar_stock=s;window.__tables.ar_temp_sales=h;window.__tables.ar_customers=[]},[POS_STOCK,POS_HELD]);
const focused=(page)=>page.evaluate(()=>document.activeElement&&document.activeElement.id);
const qOf=(page,i)=>page.$eval(`#tsCart .ts-line[data-i="${i}"] [data-ts-n="q"]`,(x)=>x.value);

run('Desk face: «الكاشير»: F2, the item box always ready for the reader, the till keys, the money beside the bill, saved to the system, the stock less the waiting bills; the phone unchanged',async({page,base,table})=>{
 await ready(page);await seedPos(page);
 // 1) the phone: the same sale screen as always, no money side, no till
 await page.click('.bottomnav [data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');
 await page.waitForSelector('#tempSalePanel:not(.hidden)');
 assert.equal(await page.$('#dkPay'),null,'no money side on the phone');
 assert.notEqual(await page.$eval('#tsNew',(e)=>getComputedStyle(e).display),'grid');
 await shot(page,'phone-cashier');

 // 2) the laptop: F2 from anywhere opens it, the cursor in the item box
 await page.setViewportSize({width:1366,height:800});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');await seedPos(page);
 await page.keyboard.press('F2');
 await page.waitForSelector('#tempSalePanel:not(.hidden) #dkPay .dk-pay-due');
 await page.waitForFunction(()=>!/بيحمّل الأصناف/.test(document.getElementById('tsFind').textContent));
 await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='tsQ');
 await page.waitForFunction(()=>document.querySelector('#deskSide .dk-pos').classList.contains('on'));
 const M=await box(page,'#tsNew .ts-main'),P=await box(page,'#tsPay');
 assert.ok(M.left>=P.right-1&&P.width>=320&&M.width>=500,'the bill on the right, the money beside it ('+Math.round(M.width)+' / '+Math.round(P.width)+')');
 assert.match((await page.textContent('#dkKeys')).replace(/\s+/g,' '),/F2 ?بيعة جديدة.*Ctrl\+Enter ?احفظ.*Esc ?امسح الصنف/);
 // 3) a code typed + Enter (the counter's reader types the same): the line goes in, the cursor stays in the box
 await page.keyboard.type('4875');await page.keyboard.press('Enter');
 await page.waitForSelector('#tsCart .ts-line[data-i="0"]');
 assert.equal(await page.inputValue('#tsQ'),'','the box is empty again');
 assert.equal(await focused(page),'tsQ','and keeps the cursor');
 // the stock: 3 boxes in PharmaFly's copy, 1 taken by the waiting bill -> 2; 1 on this bill -> 1 left
 await page.waitForSelector('#tsCart .ts-line[data-i="0"] .ts-held');
 const info=(await page.textContent('#tsCart .ts-line[data-i="0"] .ts-info')).replace(/\s+/g,' ');
 assert.match(info,/رصيد 2 علب/);assert.match(info,/1 علبة في بيعات لسه ما دخلتش فارمافلاي/);assert.match(info,/الباقي بعد البيعة: 1 علبة/);
 // + − on the newest line (the box is empty)
 await page.keyboard.press('NumpadAdd');await page.waitForFunction(()=>document.querySelector('#tsCart .ts-line[data-i="0"] [data-ts-n="q"]').value==='2');
 await page.keyboard.press('NumpadSubtract');await page.waitForFunction(()=>document.querySelector('#tsCart .ts-line[data-i="0"] [data-ts-n="q"]').value==='1');
 // the sticker's number (100000 + code) is a code too; ↓ chooses a line, Del takes it out
 await page.keyboard.type('101060');await page.keyboard.press('Enter');
 await page.waitForSelector('#tsCart .ts-line[data-i="1"]');
 await page.keyboard.press('ArrowDown');await page.waitForSelector('#tsCart .ts-line.dk-sel');
 const picked=await page.$eval('#tsCart .ts-line.dk-sel',(e)=>e.dataset.i);
 await page.keyboard.press('Delete');
 await page.waitForFunction(()=>document.querySelectorAll('#tsCart .ts-line').length===1);
 assert.match(await page.textContent('#tsCart'),picked==='1'?/كريم صغير/:/صنف تجربة/,'the chosen line went');
 if(picked!=='1'){await page.keyboard.press('Delete');await page.keyboard.type('4875');await page.keyboard.press('Enter');await page.waitForSelector('#tsCart .ts-line[data-i="0"]')}
 // Esc empties the item box
 await page.keyboard.type('كري');await page.keyboard.press('Escape');
 assert.equal(await page.inputValue('#tsQ'),'');
 // 4) the money: «المطلوب» big; what he paid (Alt+R) and his change
 assert.match(await page.textContent('#dkPay .dk-pay-due'),/المطلوب\s*20 ج/);
 await page.keyboard.press('Alt+KeyR');await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='dkGiven');
 await page.keyboard.type('50');
 await page.waitForFunction(()=>/30 ج/.test(document.getElementById('dkChange').textContent));
 await shot(page,'desk-cashier');
 // 5) F2 a second bill (the first waits), PgUp back to it
 await page.keyboard.press('Escape');
 await page.keyboard.press('F2');
 await page.waitForFunction(()=>document.querySelectorAll('#tsBills [data-ts-bill]').length===2&&!document.querySelector('#tsCart .ts-line'));
 await page.keyboard.press('PageUp');
 await page.waitForSelector('#tsCart .ts-line[data-i="0"]');
 assert.match(await page.textContent('#tsCart'),/كريم صغير/);
 // Ctrl+R: sale ↔ return (never the browser's reload)
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('[data-ts-type="return"]').classList.contains('on'));
 assert.match(await page.textContent('#dkPay .dk-pay-due'),/هيرجع للعميل/);
 await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('[data-ts-type="sale"]').classList.contains('on'));
 // 6) Ctrl+Enter saves: a row on the system at once (the phone's «البيعات» reads it), the robot's queue grows, the stock follows
 await page.keyboard.press('Control+Enter');
 await page.waitForFunction(()=>/اتحفظت ✓/.test(document.getElementById('tsStatus').textContent));
 const rows=await table('ar_temp_sales');
 const mine=rows.find((r)=>r.id!=='held-1');
 assert.ok(mine,'the bill is on the system');
 assert.deepEqual(mine.items,[{c:4875,n:'CREAM SMALL',q:1,u:'pack',p:20}]);
 assert.equal(mine.status,'pending','waiting for the robot');
 await page.waitForFunction(()=>/2\s*مستنية الروبوت/.test(document.querySelector('#dkPay .dk-sync').textContent));
 await page.keyboard.type('4875');await page.keyboard.press('Enter');
 await page.waitForSelector('#tsCart .ts-line[data-i="0"] .ts-held');
 assert.match((await page.textContent('#tsCart .ts-line[data-i="0"] .ts-info')).replace(/\s+/g,' '),/رصيد 1 علبة.*2 علبة في بيعات لسه ما دخلتش فارمافلاي.*الباقي بعد البيعة: مفيش/,'the box just sold is off the stock shown');
 // 7) F1: the guide of the till
 await page.keyboard.press('F1');await page.waitForSelector('#dkGuide .dk-g-box');
 assert.match((await page.textContent('#dkGuide')).replace(/\s+/g,' '),/في الكاشير.*PgDn.*Ctrl\+Enter ?احفظ البيعة/);
 await page.keyboard.press('Escape');await page.waitForSelector('#dkGuide',{state:'detached'});
 assert.ok(await fits(page),'nothing spills sideways');
},{home:true});