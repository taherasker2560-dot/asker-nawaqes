// «ردّ على طلبيتك» (owner 2026-12-03): «علّمها اتطلب» keeps who / how many on the purchase-order lines; when the laptop has read the rep's
// paper (item.reply, item.tried) the card at the top of «الطلبيات» shows what went where, the missing item shows in the next supplier's order
// although it was marked today, its button opens that supplier's WhatsApp, and his tap settles a line the system was not sure of.
// The laptop's two writes are played here by hand. Made-up items only.
const {run,text,waitStatus,assert}=require('./harness.cjs');
const item=(id,name,qty,extra={})=>({item_id:id,name_pf:name,qty,need:qty,have:0,avg30:4,min:0,public_price:100,discount:30,source:'list',source_date:'2026-12-01',stale:false,bonus:0,mismatch:false,
 list:{discount:30,date:'2026-12-01'},buy:null,est_cost:qty*70,fallback:null,offers:{},...extra});
const drafts=(reda,amg)=>({generated_at:new Date().toISOString(),suppliers:[{id:'REDA',label:'رضا عطية',count:reda.length,items:reda},{id:'AMG',label:'AMG',count:amg.length,items:amg}],no_offer:[]});
const NAMES=['ALPHA 10 TAB','BETA SYR','GAMMA CREAM'];
const all=NAMES.map((n,i)=>item(11+i,n,2+i));
const put=(page,o)=>page.evaluate(o=>{window.__storage['orders/drafts.json']=JSON.stringify(o)},o);
run('rep reply: the sending is kept, the missing line moves to the next supplier, his tap settles the unsure one',async({page,table})=>{
 await put(page,drafts(all,[item(14,'DELTA DROPS',1)]));
 await page.evaluate(([names])=>{window.__tables.ar_orders=[];window.__tables.ar_suppliers=[{name:'مخزن ايه ام جروب (رمضان)',phone:'01000000003'}];window.__opened=[];window.open=u=>{window.__opened.push(u)};
  window.__tables.ar_po_items=names.map((n,i)=>({id:i+1,item_id:11+i,item_name:n,qty:2+i,status:'open',item:{have:0,auto:true},updated_at:new Date().toISOString()}))},[NAMES]);
 await page.click('[data-group="purchases"]');await page.click('[data-pgroup="orders"]');await page.click('[data-tab="drafts"]');
 await page.waitForSelector('#odChips [data-sup]');
 assert.ok(!(await page.isVisible('#odReply')),'no answer yet = no card');
 await page.click('#odChips [data-sup="REDA"]');await page.click('#odMark');await waitStatus(page,/اتعلّم 3 صنف «اتطلب» من رضا عطية/,'odStatus');
 let po=await table('ar_po_items');
 assert.deepEqual(po.map(r=>[r.item.sent.s,r.item.sent.q,r.item.sent.p,r.item.sent.n,r.item.have]),[['REDA',2,100,'ALPHA 10 TAB',0],['REDA',3,100,'BETA SYR',0],['REDA',4,100,'GAMMA CREAM',0]]);
 // the laptop read the rep's paper: ALPHA came, BETA did not, GAMMA is not sure; its next build moves BETA to AMG
 await page.evaluate(()=>{const at=new Date().toISOString();window.__tables.ar_po_items.forEach(r=>{const base={s:'REDA',q:r.item.sent.q,at,sat:r.item.sent.at};
  if(r.item_id===11)r.item.reply={...base,r:'ok',got:r.item.sent.q};
  if(r.item_id===12){r.item.reply={...base,r:'missing',got:0};r.item.tried=['REDA'];r.item.left=3}
  if(r.item_id===13){r.item.reply={...base,r:'unsure',got:0,line:'جاما'};r.item.tried=[]}
  r.updated_at=at})});
 await put(page,drafts([all[0],all[2]],[item(14,'DELTA DROPS',1),item(12,'BETA SYR',3,{discount:24,bounced:['REDA']})]));
 await page.evaluate(()=>window.AskerOrderDrafts.open());
 await page.waitForSelector('#odReply .rr-card[data-rr-sup="REDA"]');
 const card=await text(page,'#odReply');
 assert.match(card,/رضا عطية ردّ على طلبيتك/);assert.match(card,/1 موجود/);assert.match(card,/1 ناقص/);assert.match(card,/1 مش متأكد/);
 assert.match(card,/BETA SYR ?طلبت 3 · مش في الفاتورة ?← AMG · خصم 24%/);
 assert.match(card,/مش متأكد إن سطر «جاما» في ورقته هو ده/);
 assert.match(card,/الناقص اتنقل للي بعده ?AMG ?لسه ما بعتهاش: الناقص انضم لطلبيتها ?ابعت طلبية AMG \(2\)/);
 const box=await page.evaluate(()=>({r:document.getElementById('odReply').getBoundingClientRect().right,vw:document.documentElement.clientWidth,sw:document.documentElement.scrollWidth}));
 assert.ok(box.r<=box.vw&&box.sw<=box.vw,'fits the phone: '+JSON.stringify(box));
 // its button: that supplier's order with the moved item, WhatsApp opened, nothing marked by itself
 await page.click('#odReply [data-rr-send="AMG"]');await waitStatus(page,/اتفتحت محادثة مخزن ايه ام جروب/,'odStatus');
 assert.match(decodeURIComponent(await page.evaluate(()=>window.__opened[0])),/DELTA DROPS × 1\n• BETA SYR × 3/);
 assert.equal((await table('ar_orders')).length,3);
 // marking it sends it to AMG on the line, and the card has nothing left to send for it
 await page.click('#odMark');await waitStatus(page,/اتعلّم 2 صنف «اتطلب» من AMG/,'odStatus');
 po=await table('ar_po_items');assert.equal(po[1].item.sent.s,'AMG');assert.equal(po[1].item.sent.q,3);assert.deepEqual(po[1].item.tried,['REDA']);
 await page.waitForFunction(()=>/اتبعت لـ AMG/.test(document.getElementById('odReply').textContent));
 assert.equal(await page.$$eval('#odReply [data-rr-send]',b=>b.length),0);
 // «لا، ناقص» on the unsure line: his tap, kept on the line
 await page.click('#odReply [data-rr-no="3"]');
 await page.waitForFunction(()=>window.__tables.ar_po_items[2].item.reply.by==='owner');
 po=await table('ar_po_items');assert.deepEqual([po[2].item.reply.r,po[2].item.tried,po[2].item.left],['missing',['REDA'],4]);
 assert.match(await text(page,'#odReply'),/GAMMA CREAM ?طلبت 4 · مش في الفاتورة ?الطلبية بتتجهز، دقيقة/);
});
