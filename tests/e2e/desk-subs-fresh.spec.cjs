// «أجزا على الكمبيوتر»: the cashier's side column «بدايل الصنف المختار» follows the ingredient list when a newer one is read in the background (owner 2026-12-11: the window
// stays open for days, and new ingredient lines uploaded to the server never reached it). Made-up items only: the repository is public.
// DESK_SHOTS=<folder> saves a screenshot of the cashier there.
const {run,assert}=require('./harness.cjs');
const path=require('node:path');
const ready=(page)=>page.waitForFunction(()=>window.__tables&&/\d/.test(document.getElementById('shStats')?.textContent||''));
const shot=async(page,name)=>{if(process.env.DESK_SHOTS)await page.screenshot({path:path.join(process.env.DESK_SHOTS,name+'.png')})};
const at='2026-12-11 12:00:00';
const STOCK=[
 {item_id:91001,name:'PANTO A 40MG 14TAB',arabic_name:'',price:102,packs:2,units:0,parts:1,exp_near:null,other:[],data_at:at},
 {item_id:91002,name:'PANTO B 40MG 14TAB',arabic_name:'',price:96,packs:13,units:0,parts:1,exp_near:null,other:[],data_at:at},
 {item_id:91003,name:'PANTO C 40MG 14TAB',arabic_name:'',price:188,packs:29,units:0,parts:1,exp_near:null,other:[],data_at:at}];
const COUNT={generated_at:new Date().toISOString(),data_at:'2026-12-11T12:00:00',store:1,sections:[],z:[],items:[
 {i:91001,n:'PANTO A 40MG 14TAB',s:0,p:1,v:204,b:[{x:null,k:2,u:0}]},
 {i:91002,n:'PANTO B 40MG 14TAB',s:0,p:1,v:1248,b:[{x:null,k:13,u:0}]},
 {i:91003,n:'PANTO C 40MG 14TAB',s:0,p:1,v:5452,b:[{x:null,k:29,u:0}]}]};
const gen=(id,confident=true)=>({item_id:id,gkey:'tab|pantoprazole 40mg',confident,ingredients:'pantoprazole 40mg',form:'tab'});
const later=(page,min)=>page.evaluate((m)=>{if(!window.__realNow)window.__realNow=Date.now.bind(Date);window.__skew=(window.__skew||0)+m*60000;Date.now=()=>window.__realNow()+window.__skew},min);
const subs=(page)=>page.$$eval('#pf .pf-subs [data-pf-swap]',(b)=>b.map((x)=>x.querySelector('b').textContent.trim()));

run('Desk cashier: the side column «بدايل الصنف المختار» takes the newer ingredient list read in the background, with no key pressed',async({page,base})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await ready(page);await page.waitForSelector('html.desk-in #deskSide .dk-pos');
 // the window opened when the server knew PANTO A and B only
 await page.evaluate(([s,c,g])=>{window.__tables.ar_stock=s;window.__tables.ar_temp_sales=[];window.__tables.ar_customers=[];window.__tables.ar_store_items=[];window.__tables.ar_customer_stops=[];window.__tables.ar_store_generic=g;window.__storage['count/stock.json']=JSON.stringify(c)},[STOCK,COUNT,[gen(91001),gen(91002,false)]]);
 await page.keyboard.press('Control+KeyS');
 await page.waitForSelector('#pf:not(.hidden) #pfCode');
 await page.waitForFunction(()=>window.AskerTempSale.desk.view().loaded&&document.activeElement&&document.activeElement.id==='pfCode');
 await page.waitForFunction(()=>{try{return JSON.parse(localStorage.getItem('asker-ts-batches')).rows.length===3}catch(e){return false}});
 await page.keyboard.type('91001');await page.keyboard.press('Enter');
 await page.waitForSelector('#pf .pf-subs:not(.hidden) [data-pf-swap="91002"]');
 assert.deepEqual(await subs(page),['PANTO B 40MG 14TAB'],'PANTO C is not known as the same ingredient yet');
 await shot(page,'desk-subs-before');
 // the line for PANTO C is uploaded; the window is left alone for 40 minutes, then it comes to the front again
 // (the column is drawn again through the sale's own redraw: ar/tempsale.js «asker-subs» → drawCart → persist → «asker-ts-change» → ar/desk-pos.js render; this test keeps that chain)
 await page.evaluate((l)=>{window.__tables.ar_store_generic.push(l);const c=window.AskerApp.client,f=c.from.bind(c);window.__gReads=0;c.from=(t)=>{const b=f(t);if(t==='ar_store_generic'){const q=b.select;b.select=(cols,...a)=>{if(cols!=='updated_at')window.__gReads++;return q(cols,...a)}}return b}},gen(91003));
 await later(page,40);
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.waitForSelector('#pf .pf-subs [data-pf-swap="91003"]');
 assert.deepEqual(await subs(page),['PANTO B 40MG 14TAB','PANTO C 40MG 14TAB'],'cheapest first');
 assert.equal(await page.evaluate(()=>window.__gReads),1,'one read');
 assert.match((await page.textContent('#pf .pf-why')).trim(),/pantoprazole 40mg/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'nothing spills sideways');
 await shot(page,'desk-subs-after');
 await page.screenshot({path:'test-results/desk-subs-fresh.png'});
 // the bill itself was not touched by the redraw
 assert.equal(await page.$$eval('#pf .pf-rows tr',(r)=>r.length),1);
},{home:true});
