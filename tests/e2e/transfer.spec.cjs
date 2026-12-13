// «🔁 تحويل بين الخزن» (owner 2026-12-13): the card on «الحسابات ← الخزن» in the real page, phone width and computer width. Made-up boxes.
// It sits above the list of boxes, goes away when a box's statement opens and comes back with «رجوع»; one press sends one request; it fits both widths.
// With TRANSFER_SHOTS=<folder> the test also saves a picture of each width there (for the owner, never in the repo).
const {run,assert}=require('./harness.cjs');
const path=require('node:path'),fs=require('node:fs');
run('Transfer between boxes: the card above the boxes, a request in two presses, phone and computer widths',async({page})=>{
 await page.evaluate(()=>{
  window.__tables.ar_cash_accounts=[
   {id:1,name:'درج خزينة النقدية',type:0,balance:2150,last_at:null},
   {id:2,name:'الخزينة الرئيسية',type:0,balance:580.5,last_at:null},
   {id:4,name:'احتياطى',type:1,balance:90000,last_at:null},
   {id:11,name:'محفظة تجربة',type:0,balance:12000,last_at:null},
   {id:12,name:'خزنة تجربة',type:1,balance:4301,last_at:null}];
  window.__tables.ar_cash_moves=[];
  window.__tables.ar_transfers=[{id:3,amount:2000,from_id:12,from_name:'خزنة تجربة',to_id:11,to_name:'محفظة تجربة',status:'done',typed:true,why:null,created_at:new Date(Date.now()-864e5).toISOString()}];
  window.__fakeRpcs=window.__fakeRpcs||{};
  window.__fakeRpcs.ar_transfer_request=(a)=>{
   const name=id=>window.__tables.ar_cash_accounts.find(x=>x.id===id).name;
   window.__tables.ar_transfers.unshift({id:9,amount:a.p_amount,from_id:a.p_from,from_name:name(a.p_from),to_id:a.p_to,to_name:name(a.p_to),status:'requested',typed:false,why:null,created_at:new Date().toISOString()});
   return {ok:true,id:9,status:'requested'}};});
 await page.click('[data-group="accounts"]');await page.click('[data-tab="cash"]');
 await page.waitForSelector('#csXfer [data-tx-from]');
 assert.ok(await page.isVisible('#csXfer'));
 // above the list of boxes
 assert.ok(await page.evaluate(()=>{const a=document.getElementById('csXfer').getBoundingClientRect(),b=document.getElementById('csList').getBoundingClientRect();return a.bottom<=b.top+1}),'the card is above the list');
 assert.equal(await page.$$eval('#csXfer [data-tx-from]',b=>b.length),5);
 assert.match(await page.textContent('#csXfer'),/آخر التحويلات/);
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
 assert.ok(await fits(),'fits the phone');
 // two presses: nothing goes before «أيوه»
 await page.click('#csXfer [data-tx-from="12"]');await page.click('#csXfer [data-tx-to="11"]');await page.fill('#txAmount','4300');
 if(process.env.TRANSFER_SHOTS){fs.mkdirSync(process.env.TRANSFER_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.TRANSFER_SHOTS,'transfer_phone_form.png')})}
 await page.click('#csXfer [data-tx-start]');
 assert.match(await page.textContent('#csXfer .dd-confirm'),/4,300.*خزنة تجربة.*محفظة تجربة/);
 assert.equal(await page.evaluate(()=>window.__fakeWrites.filter(w=>w.rpc==='ar_transfer_request').length),0,'nothing is sent before «أيوه»');
 if(process.env.TRANSFER_SHOTS)await page.screenshot({path:path.join(process.env.TRANSFER_SHOTS,'transfer_phone_confirm.png')});
 await page.click('#csXfer [data-tx-yes]');
 await page.waitForSelector('#csXfer [data-tx-cancel]');
 const writes=await page.evaluate(()=>JSON.parse(JSON.stringify(window.__fakeWrites.filter(w=>w.rpc==='ar_transfer_request'))));
 assert.equal(writes.length,1,'one press, one request');
 assert.deepEqual(writes[0].args,{p_amount:4300,p_from:12,p_to:11,p_again:false});
 assert.match(await page.textContent('#csXfer'),/مستني اللاب/);
 if(process.env.TRANSFER_SHOTS)await page.screenshot({path:path.join(process.env.TRANSFER_SHOTS,'transfer_phone_waiting.png')});
 // a box's statement: the card goes, «رجوع» brings it back
 await page.click('#csList [data-cs-open="4"]');await page.waitForSelector('#csStatement .cs-head');
 assert.ok(!(await page.isVisible('#csXfer')),'no card inside a statement');
 await page.click('#csStatement [data-cs-back]');
 await page.waitForSelector('#csXfer [data-tx-cancel]');
 assert.ok(await page.isVisible('#csXfer'));
 // the computer's width
 await page.setViewportSize({width:1366,height:768});
 await page.waitForTimeout(200);
 assert.ok(await fits(),'fits the computer');
 if(process.env.TRANSFER_SHOTS)await page.screenshot({path:path.join(process.env.TRANSFER_SHOTS,'transfer_desktop_waiting.png')});
 await page.setViewportSize({width:412,height:915});
});
