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
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec',(b)=>b.map((x)=>x.querySelector('span').textContent.trim())),['الرئيسية','المشتريات','الحسابات','المبيعات','خدمة العملاء','التقارير']);
 assert.deepEqual(await page.$$eval('#deskSide .dk-sec kbd',(b)=>b.map((x)=>x.textContent)),['Alt+1','Alt+2','Alt+3','Alt+4','Alt+5','Alt+6']);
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
