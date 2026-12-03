// «🕰️ قبل السيستم» (owner 2026-12-03, «ا» on the mockup): a card of «الفلوس والربح» in «📊 التقارير» opens the 12 months before the system from the laptop's file day/before.json (the sample is made up): the four
// cards, the stopped items that open with a search, the debt at the two ends, month by month, how it was worked out, no file yet, English, and a staff member does not reach it. Nothing is written.
const fs=require('node:fs');
const {run,assert}=require('./harness.cjs');
const flat=(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()};
const txt=(page,sel)=>page.$eval(sel,(x,f)=>new Function('x','return ('+f+')(x)')(x),flat.toString());
const all=(page,sel)=>page.$$eval(sel,(b,f)=>b.map(new Function('x','return ('+f+')(x)')),flat.toString());
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png',fullPage:true})};
const seed=(page,file)=>page.evaluate((s)=>{window.__storage['day/before.json']=s},fs.readFileSync(file,'utf8'));
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const cards=(page,n)=>page.waitForFunction((n)=>document.querySelectorAll('#bfMain .bf-card').length===n,n);

run('Before the system: the card opens the four numbers, the stopped items with their search, the debt and the months',async({page,fixture})=>{
 await seed(page,fixture('before_sample.json'));
 await page.click('#spareBar .sp-slot >> nth=0');await page.waitForSelector('#reportsPanel:not(.hidden) .rp-card');
 assert.equal(await txt(page,'#rpMain [data-rp="before"]'),'قبل السيستم 12 شهر للمقارنة');
 await page.click('#rpMain [data-rp="before"]');await page.waitForSelector('#beforePanel:not(.hidden) #bfMain .bf-card');
 assert.ok(await page.isVisible('#rpBack'),'«‹ التقارير» on top');
 await page.waitForFunction(()=>document.querySelector('.brand p').textContent.trim()==='التقارير · قبل السيستم');
 await cards(page,4);
 assert.equal(await txt(page,'#bfMain .dy-stamp'),'من نوفمبر 2025 لحد أكتوبر 2026 من بيانات فارما فلاي، قبل ما السيستم يشتغل');
 assert.deepEqual(await all(page,'#bfMain .bf-card h3'),['خصم المشتريات','الإكسباير','ديون اتحصّلت','أصناف راكدة']);
 assert.deepEqual(await all(page,'#bfMain .bf-v'),['21.5%','12,345 ج','440,000 ج','4,322 ج']);
 assert.equal(await page.$('#bfRows'),null,'the items open only when asked');
 assert.match(await txt(page,'#bfMain .bf-card:nth-child(3)'),/منها تسوية: 9,000/);
 await shot(page,'before-closed');
 // the stopped items: open, search, nothing found, close
 await page.click('#bfMain [data-bf-open]');await page.waitForSelector('#bfRows .bf-item');
 assert.deepEqual(await all(page,'#bfRows .bf-item b'),['EXAMPLE OLD 20TAB','صنف مثال شراب','EXAMPLE CREAM 20G']);
 assert.equal(await txt(page,'#bfRows .bf-item:first-child'),'3,000 EXAMPLE OLD 20TAB الكمية 5 آخر بيعة 14/1/2026');
 await page.fill('#bfQ','cream');
 await page.waitForFunction(()=>document.querySelectorAll('#bfRows .bf-item').length===1);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'bfQ','typing keeps the cursor in the box');
 await page.fill('#bfQ','zzz');await page.waitForFunction(()=>/مفيش صنف بالاسم ده\./.test(document.getElementById('bfRows').textContent));
 await page.fill('#bfQ','');await page.waitForFunction(()=>document.querySelectorAll('#bfRows .bf-item').length===3);
 assert.ok(await fits(page),'fits the phone with the list open');
 await shot(page,'before-items');
 await page.click('#bfMain [data-bf-open]');await page.waitForFunction(()=>!document.getElementById('bfRows'));
 // the debt and the months
 assert.deepEqual(await all(page,'#bfMain .bf-debt .bf-ln'),['أول الفترة 100,000','آخر الفترة 160,000','الدين زاد 60,000']);
 assert.equal(await page.$$eval('#bfMain .bf-tbl tbody tr',(r)=>r.length),4);
 assert.equal(await txt(page,'#bfMain .bf-tbl tbody tr:nth-child(2)'),'ديسمبر 2025 20.9% 2,501 هالك 2,100 37,000 تسوية 9,000 41,000');
 assert.equal(await txt(page,'#bfMain .bf-tbl tbody tr:nth-child(3) td:nth-child(2)'),'—');
 await page.click('#bfMain .bf-how summary');
 assert.equal(await page.$$eval('#bfMain .bf-how .hint',(p)=>p.length),5);
 assert.ok(await fits(page),'fits the phone');
 await shot(page,'before-full');
});

run('Before the system: no file yet says so; English shows no Arabic of the page\'s own; a staff member does not reach it',async({page,fixture})=>{
 await page.evaluate(()=>window.AskerApp.showTab('before'));
 await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('bfMain').textContent));
 await seed(page,fixture('before_sample.json'));
 await page.click('#bfRefresh');await cards(page,4);
 await page.evaluate(()=>{window.__storage['day/before.json']='{"v":1}'});
 await page.click('#bfRefresh');await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('bfMain').textContent));
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.reload();await page.waitForFunction(()=>window.__tables);
 await seed(page,fixture('before_sample.json'));
 await page.evaluate(()=>window.AskerApp.showTab('before'));await cards(page,4);
 await page.click('#bfMain [data-bf-open]');await page.waitForSelector('#bfRows .bf-item');
 await page.click('#bfMain .bf-how summary');
 const stripped=()=>{const c=document.getElementById('beforePanel').cloneNode(true);c.querySelectorAll('.notr').forEach((n)=>n.remove());return c.textContent};
 await page.waitForFunction(`!/[\\u0600-\\u06FF]/.test((${stripped.toString()})())`);
 assert.match(await txt(page,'#beforePanel'),/Before the system.*Purchase discount/);
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true;window.AskerStaff.fixTab=(t)=>window.AskerStaffLib.fixTab(t,[]);window.AskerApp.showTab('before')});
 assert.equal(await page.$eval('#beforePanel',(x)=>x.classList.contains('hidden')),true);
});
