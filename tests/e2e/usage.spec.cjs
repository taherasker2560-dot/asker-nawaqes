// «🧮 استهلاك كلود» (owner 2026-12-19, «ابدا» on the mockup): a card of «الفلوس والربح» in «📊 التقارير» opens what the pharmacy's daily work with Claude used, month beside month, from the laptop's file
// usage/usage.json (the sample is made up): the lines, what is not recorded, the cost of one invoice, how it was worked out, the computer's width, no file yet, English, and a staff member does not reach it.
const fs=require('node:fs');
const {run,assert}=require('./harness.cjs');
const flat=(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()};
const txt=(page,sel)=>page.$eval(sel,(x,f)=>new Function('x','return ('+f+')(x)')(x),flat.toString());
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png',fullPage:true})};
const seed=(page,file)=>page.evaluate((s)=>{window.__storage['usage/usage.json']=s},fs.readFileSync(file,'utf8'));
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const table=(page)=>page.waitForSelector('#usagePanel:not(.hidden) #ugMain .ug-tbl');

run('Claude usage: the card opens the lines month beside month, what is not recorded, the invoice cost; phone and computer',async({page,base,fixture})=>{
 await seed(page,fixture('usage_sample.json'));
 await page.click('#spareBar .sp-slot >> nth=0');await page.waitForSelector('#reportsPanel:not(.hidden) .rp-card');
 assert.equal(await txt(page,'#rpMain [data-rp="usage"]'),'استهلاك كلود تكلفة شغل الصيدلية');
 await page.click('#rpMain [data-rp="usage"]');await table(page);
 assert.ok(await page.isVisible('#rpBack'),'«‹ التقارير» on top');
 await page.waitForFunction(()=>document.querySelector('.brand p').textContent.trim()==='التقارير · استهلاك كلود');
 assert.deepEqual(await page.$$eval('#ugMain .ug-tbl tbody tr',(r)=>r.map((x)=>x.dataset.ug)),['helper','prep','inbox','store','ask','extra','pharmacy']);
 assert.equal(await txt(page,'#ugMain tr[data-ug="helper"]'),'مساعد إدخال الفواتير والتنبيه $120 ≈ 300 ج $80 ≈ 400 ج');
 assert.match(await txt(page,'#ugMain tr[data-ug="prep"]'),/مش متسجل 7 تجهيز · 90 ورقة \$6\.3/);
 assert.equal(await page.$$eval('#ugMain .ug-two > div',(x)=>x.length),4,'the invoice by month, the question by model');
 assert.ok(await fits(page),'fits the phone');
 await shot(page,'usage-phone');
 await page.click('#ugMain .ug-how summary');
 assert.equal(await page.$$eval('#ugMain .ug-how .hint',(p)=>p.length),6);
 assert.ok(await fits(page),'fits the phone with the explanation open');
 await shot(page,'usage-phone-how');
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForFunction(()=>window.__tables&&/\d/.test(document.getElementById('shStats')?.textContent||''));
 await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 await seed(page,fixture('usage_sample.json'));
 await page.evaluate(()=>window.AskerApp.showTab('usage'));await table(page);
 assert.ok(await fits(page),'fits the computer');
 await shot(page,'usage-desk');
});

run('Claude usage: no file yet says so; English shows no Arabic of the page\'s own; a staff member does not reach it',async({page,fixture})=>{
 await page.evaluate(()=>window.AskerApp.showTab('usage'));
 await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('ugMain').textContent));
 await seed(page,fixture('usage_sample.json'));
 await page.click('#ugRefresh');await table(page);
 await page.evaluate(()=>{window.__storage['usage/usage.json']='{"v":1}'});
 await page.click('#ugRefresh');await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('ugMain').textContent));
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.reload();await page.waitForFunction(()=>window.__tables);
 await seed(page,fixture('usage_sample.json'));
 await page.evaluate(()=>window.AskerApp.showTab('usage'));await table(page);
 await page.click('#ugMain .ug-how summary');
 const stripped=()=>{const c=document.getElementById('usagePanel').cloneNode(true);c.querySelectorAll('.notr').forEach((n)=>n.remove());return c.textContent};
 await page.waitForFunction(`!/[\\u0600-\\u06FF]/.test((${stripped.toString()})())`);
 assert.match(await txt(page,'#usagePanel'),/Claude usage.*Invoice entry helper/);
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true;window.AskerStaff.fixTab=(t)=>window.AskerStaffLib.fixTab(t,[]);window.AskerApp.showTab('usage')});
 assert.equal(await page.$eval('#usagePanel',(x)=>x.classList.contains('hidden')),true);
});
