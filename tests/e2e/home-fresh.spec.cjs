// «أجزا على الكمبيوتر» is ONE window left open for days (owner 2026-12-11): the lists the search holds in memory (the items, the last purchases) are read again in the
// background once the copy is older than 30 minutes, like the ingredient list (tests/e2e/home-subs.spec.cjs). The clock is moved by hand (Date.now only: the page asks the
// age from there). Made-up items only: the repository is public.
const {run,assert}=require('./harness.cjs');
const Y=new Date().getFullYear();
const seed=(page)=>page.evaluate((Y)=>{
 const T={};
 T.ar_store_items=[
  {id:101,name:'BRUFEN 400MG 30TAB',arabic_name:'بروفين ٤٠٠ مجم',price:52,status:'available',is_listed:true,hidden:false},
  {id:201,name:'FLAGYL 125MG SYP',arabic_name:null,price:30,status:'on_order',is_listed:true,hidden:false},
 ];
 T.ar_item_buys=[{item_id:201,supplier:'AMG',last_date:Y+'-11-09',discount_pct:21,bonus:0}];
 localStorage.setItem('__fakeTables',JSON.stringify(T));
},Y);
const ready=(page)=>page.waitForFunction(()=>/\d/.test(document.getElementById('shStats')?.textContent||''));
const later=(page,min)=>page.evaluate((m)=>{if(!window.__realNow)window.__realNow=Date.now.bind(Date);window.__skew=(window.__skew||0)+m*60000;Date.now=()=>window.__realNow()+window.__skew},min);
// how many times the page read each table since this call (the fake holds far less than a page, so one read = one call of from(table)); the small question «the newest date» before a reading is not counted
const countReads=(page)=>page.evaluate(()=>{const c=window.AskerApp.client,f=c.from.bind(c);window.__tblReads={};c.from=(t)=>{const b=f(t),s=b.select;b.select=(cols,...a)=>{if(cols!=='updated_at')window.__tblReads[t]=(window.__tblReads[t]||0)+1;return s(cols,...a)};return b}});
const reads=(page,t)=>page.evaluate((t)=>window.__tblReads[t]||0,t);
const names=(page)=>page.$$eval('#hsItems .hs-item strong',x=>x.map(e=>e.textContent.trim()));
const search=async(page,q)=>{await page.fill('#hsQ',q);await page.waitForFunction(()=>document.querySelectorAll('#hsItems .hs-item').length>0||/مفيش/.test(document.getElementById('hsStatus')?.textContent||''))};
const buysText=(page)=>page.$eval('#hsItems .hs-buys',e=>e.textContent.replace(/\s+/g,' ').trim()).catch(()=>null);

run('search lists: the last purchases read again after 30 minutes (not after 10), a new purchase shows on the card without a reload',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await search(page,'FLAGYL');
 await page.waitForFunction(()=>/آخر شرا/.test(document.getElementById('hsItems').textContent));
 assert.match(await buysText(page),/AMG 21%/);
 assert.doesNotMatch(await buysText(page),/25%/);
 // a purchase is entered meanwhile (the server table gets a newer row)
 await page.evaluate((Y)=>window.__tables.ar_item_buys.push({item_id:201,supplier:'REDA',last_date:Y+'-12-01',discount_pct:25,bonus:0}),Y);
 await countReads(page);
 await later(page,10);await search(page,'FLAGYL ');await page.waitForTimeout(400);
 assert.equal(await reads(page,'ar_item_buys'),0,'10 minutes is too soon');
 assert.doesNotMatch(await buysText(page),/25%/);
 await later(page,25);await search(page,'FLAGYL');
 await page.waitForFunction(()=>/25%/.test(document.querySelector('#hsItems .hs-buys')?.textContent||''));
 assert.match(await buysText(page),/25%.*AMG 21%/,'the newest first');
 assert.equal(await reads(page,'ar_item_buys'),1);
 // the copy kept on the machine was renewed too
 assert.equal(await page.evaluate(async()=>{const c=await window.AskerCache.get('hs-buys-v1');return c&&c.rows.length}),2);
 await search(page,'FLAGYL ');await search(page,'FLAGYL');await page.waitForTimeout(300);
 assert.equal(await reads(page,'ar_item_buys'),1,'one read for the whole stale spell');
},{home:true});

run('search lists: the items read again after 30 minutes: an item added to the system is found without a reload',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await search(page,'ZETA');
 assert.deepEqual(await names(page),[],'not in the system yet');
 await page.evaluate(()=>window.__tables.ar_store_items.push({id:301,name:'ZETA 10MG 10TAB',arabic_name:null,price:20,status:'available',is_listed:true,hidden:false}));
 await countReads(page);
 await later(page,35);await search(page,'ZETA ');
 await page.waitForFunction(()=>/ZETA 10MG/.test(document.getElementById('hsItems').textContent));
 assert.deepEqual(await names(page),['ZETA 10MG 10TAB']);
 assert.equal(await reads(page,'ar_store_items'),1);
 assert.equal(await page.evaluate(async()=>{const c=await window.AskerCache.get('hs-catalog-v1');return c&&c.rows.length}),3,'the kept copy holds the new item too');
},{home:true});

run('search lists: nothing changed on the server: the window comes back after 30 minutes, the lists are read and NOT drawn again',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await search(page,'FLAGYL');
 await page.waitForFunction(()=>/آخر شرا/.test(document.getElementById('hsItems').textContent));
 await page.waitForTimeout(500);
 await countReads(page);
 await later(page,31);
 await page.evaluate(()=>{window.__muts=0;new MutationObserver((m)=>{window.__muts+=m.length}).observe(document.getElementById('hsItems'),{childList:true,subtree:true,characterData:true});});
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.waitForFunction(()=>window.__tblReads['ar_store_items']>=1&&window.__tblReads['ar_item_buys']>=1);
 await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>window.__muts),0,'the answers were the same: no card was redrawn');
 // and the window is not asked again at once (the age was renewed)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.waitForTimeout(300);
 assert.equal(await reads(page,'ar_store_items'),1);
},{home:true});

// a name fixed on the item sheet (ar/item-media.js → «asker-item-name») while a catalog read is on its way: that answer may still hold the old name, so it is dropped
run('search lists: an Arabic name fixed while the items are being read again is not undone by that answer',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await search(page,'BRUFEN');
 // the first card may come from the shortages list (English name only) before the items arrive: wait for the items' Arabic name (on a slow CI the read came after it)
 await page.waitForFunction(()=>document.querySelector('#hsItems .hs-item strong')?.textContent.trim()==='بروفين ٤٠٠ مجم');
 assert.deepEqual(await names(page),['بروفين ٤٠٠ مجم']);
 await page.waitForTimeout(500);
 await countReads(page);
 await later(page,31);
 // every read waits at the gate, so the fix can land in the middle of the one that starts now
 await page.evaluate(()=>{window.__gate=new Promise((r)=>{window.__open=r});const o=window.AskerCache.limited;window.AskerCache.limited=(fn,ms)=>o(fn,ms).then(async(r)=>{await window.__gate;return r})});
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('asker-item-name',{detail:{id:101,ar:'اسم متصلح'}})));
 await page.waitForFunction(()=>document.querySelector('#hsItems .hs-item strong')?.textContent.trim()==='اسم متصلح');
 await page.evaluate(()=>window.__open());
 await page.waitForTimeout(600);
 assert.deepEqual(await names(page),['اسم متصلح'],'the old name in the answer did not come back');
 assert.equal(await reads(page,'ar_store_items'),1);
 // the server has the fix by now; 6 minutes later (the retry time) the next search reads again and agrees
 await page.evaluate(()=>{window.__tables.ar_store_items.find((r)=>r.id===101).arabic_name='اسم متصلح'});
 await later(page,6);await search(page,'BRUFEN ');
 await page.waitForFunction(()=>window.__tblReads['ar_store_items']===2);
 await page.waitForTimeout(400);
 assert.deepEqual(await names(page),['اسم متصلح']);
},{home:true});
