// «الأصناف» in a customer's account (owner 2026-12-30: «تاب فى حساب كل عميل انا او العميل ندوس عليه يظهرلنا بيان بالاصناف اللى مرت عالحساب بالصور متقسمه حسب كل قسم»;
// picture mockups/account_items_2026-12-30): on his statement screen and on the customer's own page, phone and computer. Made-up customers and items only.
const {run,text,assert}=require('./harness.cjs');
const fs=require('node:fs'),path=require('node:path');
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:path.join(process.env.SHOT_DIR,name+'.png'),fullPage:true})};
const pics=Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname,'..','..','store','img','index.json'),'utf8'))).slice(0,40).map(Number);
const Y=new Date().getFullYear(),AT=`${Y}-01-05T18:05:00`,OLD=`${Y-2}-03-09T10:00:00`;
const IT=(n,o)=>({n,q:2,k:1,c:2,v:50,at:AT,...o});
// 9 tablets (more than one fold on a phone), 2 syrups, the fridge, the loose strips, an accessory, one with no section and no picture
const TABS=Array.from({length:9},(_,i)=>IT('TABLET '+(i+1),{ar:'أقراص تجربة '+(i+1),i:pics[i],s:3,l:1,c:9-i,q:9-i,v:100-i}));
const YEAR=[IT('TABLET BIG 30 TAB',{ar:'أقراص كبيرة ٣٠ قرص',i:pics[20],s:3,l:1,k:3,q:2.3333,r:0.3333,c:12,v:210.5}),...TABS,
 IT('SYRUP ONE',{ar:'شراب واحد',i:pics[21],s:8,l:1,c:4,q:4}),IT('SYRUP GONE ملغى',{i:pics[22],s:8,c:1,q:1,at:OLD}),
 IT('FRIDGE AMP',{ar:'أمبول تلاجة',i:pics[23],s:122,l:1}),IT('LOOSE STRIP',{i:pics[24],s:133,q:0,r:2,v:0}),IT('OLD BUY',{i:pics[24],s:133,q:-1,r:1,c:0,v:-20}),IT('SOMETHING NEW',{q:1,c:1,v:7})];
const M3=[YEAR[0],YEAR[10]],ALL=[...YEAR,IT('FROM LONG AGO',{s:33,i:pics[25],at:OLD,c:1,q:1})];
const ROWS=[{at:AT,kind:'return',p:0,u:-1,k:3,v:-21},...Array.from({length:12},(_,i)=>({at:AT,kind:'sale',p:0,u:1+i%2,k:3,v:21*(1+i%2)}))];
const fakes=([d])=>{window.__asked=[];window.__fakeRpcs=Object.assign(window.__fakeRpcs||{},{ar_customer_items:(a)=>{window.__asked.push(a);
 if(window.__itemsDown)throw new Error('net');if(a.p_item)return {ok:true,rows:d.ROWS};return {ok:true,items:a.p_months===3?d.M3:a.p_months===12?d.YEAR:d.ALL}}})};
const sections=(page)=>page.$$eval('.ai-sec',e=>e.map(s=>[s.querySelector('h3 > span').textContent,s.querySelectorAll('.ai-it').length,s.querySelector('h3 small').textContent.replace(/\s+/g,' ').trim()]));
const names=(page)=>page.$$eval('.ai-it .ai-n',e=>e.map(x=>x.textContent));
const fits=async(page)=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'no sideways scroll');
const loaded=(page)=>page.waitForFunction(()=>{const i=[...document.querySelectorAll('.ai-ph img')];return i.length&&i.filter(x=>x.getBoundingClientRect().top<innerHeight).every(x=>x.complete)});
const CUSTOMERS=[{id:101,name:'أحمد محمود',credit_limit:5000,balance:7174.5,last_at:AT,last_kind:'sale',moves:2},{id:102,name:'سامية عبد الله',credit_limit:1000,balance:9500,last_at:AT,last_kind:'sale',moves:1}];
const MOVES=[{id:11,customer_id:101,at:AT,kind:'sale',total:166.7,paid:0,balance:7174.5,items:[{n:'TABLET 1',p:1,u:0,k:1,s:166.7,d:0}]},{id:12,customer_id:102,at:AT,kind:'sale',total:5,paid:0,balance:9500,items:[{n:'TABLET 2',p:1,u:0,k:1,s:5,d:0}]}];

run('Account items, his screen: the tab beside the payments, sections with pictures and money, the search, a section, the times of an item, the period, the computer width',async({page})=>{
 await page.evaluate(fakes,[{YEAR,M3,ALL,ROWS}]);
 await page.evaluate(([c,m])=>{window.__tables.ar_customers=c;window.__tables.ar_customer_moves=m},[CUSTOMERS,MOVES]);
 await page.click('[data-group="accounts"]');await page.waitForSelector('#cuBox:not(.hidden)');
 await page.click('#cuRows [data-cu="101"]');await page.waitForSelector('#cuMoves .cu-mv, #cuMoves > div');
 assert.deepEqual(await page.$$eval('.cu-filter .chip',e=>e.map(x=>x.textContent)),['الكل','المبيعات','المدفوعات','🧾 الأصناف']);
 assert.equal((await page.evaluate(()=>window.__asked.length)),0,'nothing is asked before he opens the tab');
 await page.click('[data-cu-filter="items"]');await page.waitForSelector('.ai-it');
 assert.deepEqual(await page.evaluate(()=>window.__asked),[{p_customer_id:101,p_months:12}],'the last year, this customer');
 assert.equal(await page.$('#cuMoves'),null,'the movements give way to the items');
 // PharmaFly's sections, the fullest first, no section last; six and then «اعرض كمان»; the money on the section and on every card
 assert.deepEqual(await sections(page),[['أقراص وكبسول',6,'10 أصناف · 1,074.50 ج'],['شراب ومعلق',2,'صنفين · 100 ج'],['الفرط',2,'صنفين · \u200e-20 ج'],['التلاجة',1,'صنف واحد · 50 ج'],['أصناف تانية',1,'صنف واحد · 7 ج']]);
 assert.deepEqual(await page.$$eval('.ai-chip',e=>e.map(x=>x.textContent)),['الكل 16','أقراص وكبسول 10','شراب ومعلق 2','الفرط 2','التلاجة 1','أصناف تانية 1']);
 assert.equal(await page.$eval('.ai-it',e=>e.innerText.replace(/\s+/g,' ').trim()),'أقراص كبيرة ٣٠ قرص 2 علبة و1 وحدة 12 مرة آخر مرة 5/1 رجع 1 وحدة 210.50 ج');
 assert.ok((await names(page)).includes('SYRUP GONE'),'«ملغى» is not a part of the name');
 assert.match(await page.$$eval('.ai-it',e=>e.find(x=>/LOOSE/.test(x.textContent)).textContent),/رجع كله/);
 assert.equal(await page.$$eval('.ai-it',e=>e.find(x=>/OLD BUY/.test(x.textContent)).innerText.replace(/\s+/g,' ').trim()),'OLD BUY رجع 1 علبة 5/1 \u200e-20 ج','a part of an older purchase came back: not «all»');
 assert.match(await page.$$eval('.ai-it',e=>e.find(x=>/GONE/.test(x.textContent)).textContent),new RegExp('آخر مرة 9/3/'+(Y-2)));
 await loaded(page);assert.ok(await page.$eval('.ai-it .ai-ph img',e=>e.naturalWidth>0),'the store picture');
 assert.equal(await page.$$eval('.ai-it',e=>e.find(x=>/SOMETHING/.test(x.textContent)).querySelectorAll('svg').length),1,'no picture: the box');
 await fits(page);assert.equal(await page.$eval('.ai-grid',e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),3,'three in a row on the phone');
 const last=await page.$eval('[data-cu-filter="items"]',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth});assert.ok(last,'the fourth chip is seen whole');
 await shot(page,'his_phone');if(process.env.SHOT_DIR)await page.locator('.ai-sec').nth(3).screenshot({path:path.join(process.env.SHOT_DIR,'minus.png')});
 await page.click('[data-ai-more="3"]');assert.equal((await sections(page))[0][1],10);assert.equal(await page.$('[data-ai-more]'),null);
 // the times of one item open under its row; the first ten, then all
 await page.click('.ai-it');await page.waitForSelector('.ai-r');
 assert.deepEqual(await page.evaluate(()=>window.__asked[1]),{p_customer_id:101,p_months:12,p_item:'TABLET BIG 30 TAB'});
 assert.equal(await page.$$eval('.ai-r',e=>e.length),10);assert.equal(await page.$eval('.ai-r',e=>e.innerText.replace(/\s+/g,' ').trim()),`5/1/${Y} مرتجع 1 وحدة 21 ج`);
 assert.match(await text(page,'.ai-det-h'),/أقراص كبيرة ٣٠ قرص ?TABLET BIG 30 TAB/);assert.equal(await page.$('.ai-again'),null,'no order button on his screen');
 const under=await page.evaluate(()=>{const c=document.querySelectorAll('.ai-it')[2].getBoundingClientRect(),d=document.querySelector('.ai-det').getBoundingClientRect(),n=document.querySelectorAll('.ai-it')[3].getBoundingClientRect();return d.top>=c.bottom-1&&n.top>=d.bottom-1});assert.ok(under,'the box is under the whole row');
 await shot(page,'his_phone_open');
 await page.click('[data-ai-all]');assert.equal(await page.$$eval('.ai-r',e=>e.length),13);
 await page.click('.ai-it');assert.equal(await page.$('.ai-det'),null,'a second tap closes it');
 // one section, then the search inside everything; the box he writes in is never cut
 await page.click('[data-ai-sec="8"]');assert.deepEqual((await sections(page)).map(s=>s[0]),['شراب ومعلق']);await page.click('[data-ai-sec=""]');
 await page.click('[data-ai-find]');await page.keyboard.type('تجربة 4',{delay:20});
 assert.deepEqual(await names(page),['أقراص تجربة 4']);assert.equal(await page.$eval('[data-ai-find]',e=>e===document.activeElement&&e.value),'تجربة 4');
 // something arrives from the server while he writes: the screen is drawn again, his box stays with what is in it
 await page.evaluate(()=>window.AskerCustomers&&window.AskerCustomers.redraw?.());
 await page.keyboard.type(' x');assert.equal(await page.$eval('[data-ai-find]',e=>e.value),'تجربة 4 x');assert.match(await text(page,'.ai-out'),/مفيش صنف بالاسم ده/);
 await page.fill('[data-ai-find]','');
 // the periods; each is asked once
 await page.click('[data-ai-months="3"]');await page.waitForFunction(()=>document.querySelectorAll('.ai-it').length===2);
 await page.click('[data-ai-months="0"]');await page.waitForFunction(()=>/كريمات/.test(document.querySelector('.ai-out').textContent));
 await page.click('[data-ai-months="12"]');await page.waitForFunction(()=>!/كريمات/.test(document.querySelector('.ai-out').textContent));
 assert.deepEqual((await page.evaluate(()=>window.__asked)).filter(a=>!a.p_item).map(a=>a.p_months),[12,3,null]);
 // the other tabs are as they were; another customer starts from the beginning with his own items
 await page.click('[data-cu-filter="sales"]');assert.ok(await page.$('#cuMoves'));assert.equal(await page.$('.ai'),null);
 await page.click('[data-cu-filter="items"]');assert.ok(await page.$('.ai-it'),'kept while the statement is open');
 await page.click('[data-cu-back]');await page.waitForSelector('#cuRows [data-cu="102"]');await page.click('#cuRows [data-cu="102"]');await page.waitForSelector('#cuMoves');
 await page.click('[data-cu-filter="items"]');await page.waitForSelector('.ai-it');assert.equal((await page.evaluate(()=>window.__asked.at(-1))).p_customer_id,102);
},{home:true});

run('Account items on the computer (the desk face): the same tab, more in a row and more before the fold',async({page,base})=>{
 await page.setViewportSize({width:1366,height:768});await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 await page.evaluate(fakes,[{YEAR,M3,ALL,ROWS}]);await page.evaluate(([c,m])=>{window.__tables.ar_customers=c;window.__tables.ar_customer_moves=m},[CUSTOMERS,MOVES]);
 await page.click('#deskSide [data-dgroup="accounts"]');await page.waitForSelector('#cuRows [data-cu="101"]');await page.click('#cuRows [data-cu="101"]');
 await page.click('[data-cu-filter="items"]');await page.waitForSelector('.ai-it');
 assert.equal((await sections(page))[0][1],10,'the whole section fits');const cols=await page.$eval('.ai-grid',e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);assert.ok(cols>=5,'columns: '+cols);await fits(page);
 await page.click('.ai-it');await page.waitForSelector('.ai-r');await loaded(page);await shot(page,'his_desk');
},{home:true});

const tok='c'.repeat(64);
const store=async(page,base)=>{await page.addInitScript(fakes,[{YEAR,M3,ALL,ROWS}]);
 await page.evaluate(([c,m,t])=>localStorage.setItem('__fakeTables',JSON.stringify({ar_customers:c,ar_customer_moves:m,ar_customer_phones:[],ar_customer_links:[{customer_id:101,token:t}],ar_customer_stops:[],ar_store_orders:[]})),[CUSTOMERS,MOVES,tok]);
 await page.goto(base+'store.html#me='+tok);await page.waitForSelector('[data-view="account"]:not([hidden]) .ac-bal')};
run('Account items, the customer: «أصنافي» between the purchases and the payments, his words for the sections, no money before he opens an item, «اطلبه تاني», the net down',async({page,base})=>{
 await store(page,base);
 assert.deepEqual(await page.$$eval('.ac-tab',e=>e.map(x=>x.textContent)),['الرئيسية','الكل','المشتريات','أصنافي','المدفوعات']);
 await fits(page);
 await page.evaluate(()=>{window.__itemsDown=true});await page.click('[data-acct-filter="items"]');await page.waitForSelector('.ai-note.bad');
 await page.evaluate(()=>{window.__itemsDown=false});await page.click('[data-ai-retry]');await page.waitForSelector('.ai-it');
 assert.deepEqual(await page.evaluate(()=>window.__asked.at(-1)),{p_token:tok,p_months:12},'his link only, never a number');
 assert.deepEqual((await sections(page)).map(s=>[s[0],s[2]]),[['أقراص وكبسول','12 صنف'],['شراب ومعلق','صنفين'],['أدوية التلاجة','صنف واحد'],['أصناف تانية','صنف واحد']]);
 assert.ok(!/\d ج/.test(await text(page,'.ai-out')),'no money on the page');assert.equal(await page.$eval('.ai-grid',e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),3);assert.equal(await page.evaluate(()=>Math.round(scrollY)),0);
 await loaded(page);await fits(page);await shot(page,'customer_phone');
 await page.click('.ai-it');await page.waitForSelector('.ai-r');assert.match(await text(page,'.ai-r'),/21 ج/);
 assert.equal(await page.getAttribute('.ai-again','href'),'#item='+pics[20]);await shot(page,'customer_phone_open');
 // an item the store does not show has no order button
 await page.fill('[data-ai-find]','GONE');await page.click('.ai-it');await page.waitForSelector('.ai-r');assert.equal(await page.$('.ai-again'),null);
 // his account is read again (the page comes back): the search he wrote and the item he opened stay
 await page.evaluate(()=>window.AskerStoreAccount.refresh());await page.waitForFunction(()=>window.__asked.filter(a=>!a.p_item).length===3);await page.waitForTimeout(200);
 assert.equal(await page.inputValue('[data-ai-find]'),'GONE');assert.ok(await page.$('.ai-det .ai-r'));
 await page.setViewportSize({width:1366,height:768});await page.fill('[data-ai-find]','');await loaded(page);await fits(page);await shot(page,'customer_wide');
 await page.click('[data-acct-filter="payments"]');assert.equal(await page.$('.ai'),null);
 // the link is stopped while the page is open: the account says so
 await page.click('[data-acct-filter="items"]');await page.waitForSelector('.ai-it');
 await page.evaluate(()=>{const no=()=>({ok:false,error:'link'});window.__fakeRpcs.ar_customer_items=no;window.__fakeRpcs.ar_customer_view=no});
 await page.click('[data-ai-months="0"]');await page.waitForFunction(()=>!document.querySelector('.ai')&&!document.querySelector('.ac-bal'));assert.equal(await page.evaluate(()=>window.AskerStoreAccount.token()),null);
},{home:true});

run('Account items in English',async({page,base})=>{
 await page.addInitScript(()=>{try{localStorage.setItem('asker-lang','en')}catch(e){}});await store(page,base);
 await page.click('[data-acct-filter="items"]');await page.waitForSelector('.ai-it');await page.click('.ai-it');await page.waitForSelector('.ai-r');await page.waitForTimeout(300);
 assert.deepEqual(await page.$$eval('.ac-tab',e=>e.map(x=>x.textContent)),['Home','All','Purchases','My items','Payments']);
 assert.equal(await text(page,'.ai-it .ai-n'),'TABLET BIG 30 TAB','the English name');
 const left=await page.$eval('.ai',e=>e.innerText.split('\n').filter(l=>/[\u0600-\u06ff]/.test(l)));assert.deepEqual(left,[]);
 await fits(page);await shot(page,'customer_en');
},{home:true});
