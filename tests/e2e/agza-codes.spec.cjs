// «🔑 أكواد أجزا» (owner 2026-12-30, ar/agza-codes.js) in the real page: a pasted message is read at once, one press makes the reply, WhatsApp opens with it (a password's code: on the owner's own number),
// an earlier code opens from the list; a wrong message and a server with no codes yet say so; the phone and the computer widths. Made-up pharmacies; the server is a fake.
const {run,assert}=require('./harness.cjs');
const CODE='7K3Q-M2XR-9TBW-4HNC-8VDJ\n5ZPA-6EFG-1S0Y-K4M7-Q2XT';
const MSG='محتاج كود أجزا\nالصيدلية: صيدلية التجربة\nالسبب: صيانة\nمين: مندوب 1\nإمتى: 2026-12-27 16:10\nاتعمل إيه: استرجاع نسخة احتياطية\nالجهاز: K4M7Q\nالكود:\n'+CODE;
const shots=process.env.CODES_SHOTS||'';
const shot=(page,n)=>shots?page.screenshot({path:shots+'/'+n+'.png',fullPage:true}):null;
const fake=(page)=>page.evaluate(()=>{
 const rows=[{id:7,kind:'open',reasons:['trial'],pharmacy:'صيدلية التجربة 3',who:'مندوب 2',what:'أول تشغيل',edition:'standalone',reply:'1234567890',at:'2026-12-20T10:00:00Z'},{id:6,kind:'owner',reasons:[],pharmacy:'صيدلية التجربة 2',who:'',what:'',edition:null,reply:'1111122222',at:'2026-12-18T10:00:00Z'}];
 window.__opened=[];window.open=(u)=>{window.__opened.push(u);return null};
 window.__fakeRpcs={ar_agza_code:({p})=>{
  if(p.do==='list')return JSON.parse(JSON.stringify(rows));
  if(!/7K3Q/.test(p.text))return {error:'مفيش كود طلب في الرسالة دي'};
  const pw=/كلمة سر المالك/.test(p.text),r={code:'7K3QM2XR9TBW4HNC8VDJ5ZPA6EFG1S0YK4M7Q2XT',device:'K4M7Q',kind:pw?'owner':'open',reasons:pw?[]:['maint'],pharmacy:'صيدلية التجربة',who:pw?'':'مندوب 1',what:pw?'':'استرجاع نسخة احتياطية',asked:'2026-12-27 16:10',phone:pw?'01000000123':'',before:[]};
  if(p.do==='look')return r;
  if(!rows.some(x=>x.id===8))rows.unshift({...r,id:8,edition:p.edition,reply:'4820751936',at:new Date().toISOString()});
  return {...r,edition:p.edition,reply:'4820751936',replied_at:new Date().toISOString()};
 }};
});
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);

run('Agza codes: the message is read as it is pasted, one press makes the reply, WhatsApp opens with it, and it is kept in the list',async({page})=>{
 await fake(page);
 await page.evaluate(()=>window.AskerApp.showTab('reports'));
 await page.click('#rpMain [data-rp="agzacodes"]');await page.waitForSelector('#agzaCodesPanel:not(.hidden) .ac-row');
 assert.equal(await page.isVisible('#rpBack'),true);assert.equal(await page.locator('#acList .ac-row').count(),2);
 await shot(page,'1_empty');
 await page.fill('#acText','صباح الخير');await page.waitForFunction(()=>/مفيش كود طلب/.test(document.getElementById('acMsg').textContent));assert.equal(await page.$('#acAsk .ac-card'),null);
 // the button reads what he copied in WhatsApp
 await page.evaluate((m)=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=>m,writeText:async(t)=>{window.__copied=t}}})},MSG);
 await page.click('[data-ac="paste"]');await page.waitForSelector('#acAsk .ac-card');
 assert.equal(await page.inputValue('#acText'),MSG);assert.equal((await page.textContent('#acMsg')).trim(),'');
 assert.deepEqual(await page.$$eval('#acAsk dd',d=>d.map(x=>x.textContent)),['صيدلية التجربة','صيانة','مندوب 1','27/12 16:10','استرجاع نسخة احتياطية','K4M7Q']);
 assert.equal(await page.isDisabled('.ac-ed:not(.on)'),true,'«سحابية» waits for its version');assert.ok(await fits(page));
 await shot(page,'2_request');
 await page.click('[data-ac="make"]');await page.waitForSelector('#acAsk .ac-digits');
 assert.equal(await page.textContent('#acAsk .ac-digits'),'48207 51936');
 await page.waitForFunction(()=>document.querySelectorAll('#acList .ac-row').length===3);
 const w=await page.evaluate(()=>window.__fakeWrites.filter(x=>x.rpc==='ar_agza_code').map(x=>x.args.p).filter(p=>p.do==='reply'));
 assert.equal(w.length,1);assert.equal(w[0].edition,'standalone');assert.equal(w[0].text,MSG.trim());
 await page.click('#acAsk [data-ac="copy"]');assert.equal(await page.evaluate(()=>window.__copied),'كود أجزا: 48207 51936\nاكتبه في خانة «كود الرد» في أجزا.');
 await page.click('#acAsk [data-ac="wa"]');const u=new URL((await page.evaluate(()=>window.__opened))[0]);
 assert.equal(u.host+u.pathname,'wa.me/');assert.match(u.searchParams.get('text'),/^كود أجزا: 48207 51936\n/);assert.ok(await fits(page));
 await shot(page,'3_reply');
 // an earlier one: its digits again
 await page.click('.ac-row[data-id="7"] .ac-line');assert.equal(await page.textContent('.ac-row[data-id="7"] .ac-digits'),'12345 67890');
 await page.click('.ac-row[data-id="7"] .ac-line');assert.equal(await page.$('.ac-row[data-id="7"] .ac-digits'),null);
 await page.click('[data-ac="clear"]');assert.equal(await page.inputValue('#acText'),'');assert.equal(await page.$('#acAsk .ac-card'),null);
},{home:true});

run('Agza codes: a password\'s code goes to the owner\'s own number, with no version to pick; the computer width',async({page})=>{
 await fake(page);await page.setViewportSize({width:1366,height:800});
 await page.evaluate(()=>window.AskerApp.showTab('agzacodes'));await page.waitForSelector('#acList .ac-row');
 await page.fill('#acText','محتاج كود أجزا\nالصيدلية: صيدلية التجربة\nموبايل المالك: 01000000123\nالسبب: كلمة سر المالك\nالكود:\n'+CODE);await page.waitForSelector('#acAsk .ac-warn');
 assert.match(await page.textContent('#acAsk .ac-warn'),/ابعته على موبايل المالك نفسه/);assert.equal(await page.$('.ac-ed'),null);
 await page.click('[data-ac="make"]');await page.waitForSelector('#acAsk .ac-digits');await page.click('#acAsk [data-ac="wa"]');
 assert.equal(new URL((await page.evaluate(()=>window.__opened))[0]).pathname,'/201000000123');assert.ok(await fits(page));
 await shot(page,'4_password_1366');
},{home:true});

run('Agza codes: a server that has no codes yet says so',async({page})=>{
 await page.evaluate(()=>window.AskerApp.showTab('agzacodes'));await page.waitForFunction(()=>/السيرفر لسه ما اتجهزش/.test(document.getElementById('acMsg').textContent));
},{home:true});
