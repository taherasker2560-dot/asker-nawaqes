// «شهر الإكسباير» (owner 2026-11-28: «في كل شهر 11 الم شهر 11 بسهوله … الأقراص تحت بعضها والكريمات تحت بعضها والمراهم تحت بعضها»,
// and the waiting stores «انتظار ابن سينا / فارما / سوفيكو» hold returns kept for the company: never on the month's list): a button per
// month, the default store's lines grouped like the shelves, the statement for the one collecting. Made-up items only (a public repo).
const {run,assert}=require('./harness.cjs');
const text=(page,sel)=>page.innerText(sel).then(s=>s.replace(/\s+/g,' ').trim());
const B=(exp,packs,units,store)=>({store:store||1,store_name:store===6?'مخزن انتظار فارما':'Main - افتراضى',exp,packs,units:units||0});
const file=()=>({generated_at:new Date().toISOString(),data_at:'2026-11-28T21:00:00',day_start:'2026-11-28T06:00:00',next_month:'2026-12-01',soon_until:'2027-03-01',
 tasks:{expiry_mix:[],negative:[],expired_sold:[]},
 expiry:{store:1,store_name:'Main - افتراضى',forms:{'3':'TABLETS + CAPSULES','33':'CREAMS','74':'hair care'},
  expired:[
   {id:801,name:'EXAMPLE ZETA 30 TAB',g:'3',parts:3,price:30,exp:'2026-11-28',packs:1,value:30,batches:[B('2026-11-28',1)]},
   {id:802,name:'EXAMPLE ALFA CAP',g:'3',parts:2,price:20,exp:'2026-11-28',packs:0.5,value:10,batches:[B('2026-11-28',0,1)]},
   {id:803,name:'EXAMPLE BETA OINTMENT',g:'oint',parts:1,price:15,exp:'2026-11-28',packs:2,value:30,batches:[B('2026-11-28',2)]},
   {id:804,name:'EXAMPLE GAMMA CREAM',g:'33',parts:1,price:40,exp:'2026-11-28',packs:1,value:40,batches:[B('2026-11-28',1)]},
   {id:805,name:'EXAMPLE OLD SYRUP',g:'8',parts:1,price:25,exp:'2026-06-28',packs:1,value:25,batches:[B('2026-06-28',1)]}],
  soon:[{id:806,name:'EXAMPLE DEC VIAL',g:'2',parts:1,price:13,exp:'2026-12-28',packs:2,value:26,batches:[B('2026-12-28',2)]}]},
 customers:{owing:0,owed:0,prepaid:0,over:[],near:[]},counts:{}});
const open=async(page,f)=>{
 await page.evaluate((o)=>{window.__storage['alerts/alerts.json']=JSON.stringify(o)},f);
 await page.evaluate(()=>window.AskerAlerts.load(true));
 await page.click('[data-group="stock"]');await page.click('[data-tab="expiry"]');await page.click('#alViews [data-al-view="expired"]');
 await page.waitForSelector('#alExpiry [data-al-month]');
};
run('Expiry month: the default store only, grouped like the shelves, a statement per month',async({page})=>{
 await open(page,file());
 assert.equal((await page.textContent('#alViews [data-al-view="expired"]')).replace(/\s+/g,' ').trim(),'شهر الإكسباير 4','the tab: this month\'s items');
 assert.deepEqual(await page.$$eval('#alExpiry [data-al-month]',b=>b.map(x=>[x.textContent.replace(/\s+/g,' ').trim(),!x.classList.contains('secondary')])),[['نوفمبر 11 4',true],['ديسمبر 12 1',false],['يناير 1 0',false]]);
 // the shelves' order: tablets, creams, ointments; each group by name
 assert.deepEqual(await page.$$eval('#alExpiry > h3.al-h',h=>h.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['💊 أقراص وكبسول 2','🧪 كريمات وجل 1','🩹 مراهم 1']);
 const all=await text(page,'#alExpiry');
 assert.match(all,/أقراص وكبسول 2 .*EXAMPLE ALFA CAP .*EXAMPLE ZETA 30 TAB/);
 assert.ok(!/EXAMPLE OLD SYRUP/.test(all),'06/2026 is older: folded, not in the month');
 // the statement for the one collecting: the same order, plain group names
 await page.click('#alExpiry [data-al-stmt]');
 const st=await page.inputValue('#alExpiry [data-al-text]');
 assert.match(st,/^إكسباير شهر 11\/2026 \(من المخزن الافتراضي\):\n\nأقراص وكبسول:\n1\) EXAMPLE ALFA CAP \| .+\n2\) EXAMPLE ZETA 30 TAB \| .+\n\nكريمات وجل:\n1\) EXAMPLE GAMMA CREAM \| .+\n\nمراهم:\n1\) EXAMPLE BETA OINTMENT \| .+\n\nالإجمالي: 4 صنف$/);
 assert.ok((await page.getAttribute('#alExpiry .rm-statement a','href')).startsWith('https://wa.me/?text='+encodeURIComponent('إكسباير شهر 11/2026')));
 // the older ones, folded under the month
 await page.click('#alExpiry details.al-week > summary');
 assert.match(await text(page,'#alExpiry details.al-week'),/أقدم من الشهر ده ولسه على السيستم في الافتراضي: 1 صنف 🧴 شراب ومعلّق 1 .*EXAMPLE OLD SYRUP 06\/2026 · /);
 // December: its own list, no fold of older ones
 await page.click('#alExpiry [data-al-month="2026-12"]');
 assert.deepEqual(await page.$$eval('#alExpiry > h3.al-h',h=>h.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['💉 فيال 1']);
 assert.equal(await page.$$eval('#alExpiry details.al-week',d=>d.length),0);
 assert.equal(await page.$$eval('#alExpiry [data-al-text]',t=>t.length),0,'a new month closes the statement');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'no side scroll on a phone');
});
run('Expiry month: an older file with a waiting store batch never counts it',async({page})=>{
 const f=file();
 f.expiry.expired[0].batches.push(B('2026-11-28',8,0,6));          // the same item: 8 boxes in «انتظار فارما»
 f.expiry.expired.push({id:807,name:'EXAMPLE ONLY WAITING',g:'3',parts:1,exp:'2026-11-28',packs:1,value:1,batches:[B('2026-11-28',1,0,6)]});
 await open(page,f);
 const all=await text(page,'#alExpiry');
 assert.ok(!/EXAMPLE ONLY WAITING/.test(all),'only in a waiting store: not on the list');
 assert.match(all,/EXAMPLE ZETA 30 TAB 1 /,'ZETA: its 1 box of the default store, not 9');
});
// «✅ تم التحضير» (owner 2026-12-01: «تجهيز الاكسبير كل صنف تحت زر تم التحضير يدوس عليه يبعتلى»): under each line, the counter, «تراجع»
const fakeMark=()=>{window.__fakeRpcs={...(window.__fakeRpcs||{}),ar_expiry_mark:(a)=>{const t=window.__tables.ar_expiry_done||(window.__tables.ar_expiry_done=[]);const i=t.findIndex(r=>r.item_id===a.p_item&&r.ym===a.p_ym);
 if(a.p_on&&i<0)t.push({item_id:a.p_item,ym:a.p_ym,name:a.p_name,done_by:'u1',done_by_name:'موظف تجربة',done_at:new Date().toISOString()});if(!a.p_on&&i>=0&&t[i].done_by==='u1')t.splice(i,1);
 const r=t.find(x=>x.item_id===a.p_item&&x.ym===a.p_ym);return {ok:true,done:!!r,by:r?r.done_by_name:null,by_id:r?r.done_by:null,at:r?r.done_at:null}}}};
run('Expiry month: «تم التحضير» under each line, the counter and the undo',async({page})=>{
 await page.evaluate(fakeMark);
 await open(page,file());
 await page.waitForSelector('#alExpiry [data-al-done]');
 assert.equal(await page.$$eval('#alExpiry > .al-item [data-al-done]',b=>b.length),4,'a button under each line of the month');
 assert.equal((await text(page,'#alExpiry .al-count')),'اتحضّر 0 من 4');
 await page.click('#alExpiry [data-al-done="802|2026-11"]');
 await page.waitForSelector('#alExpiry [data-al-undo="802|2026-11"]');
 assert.equal(await text(page,'#alExpiry .al-count'),'اتحضّر 1 من 4');
 assert.match(await text(page,'#alExpiry .al-mrow.al-ok'),/EXAMPLE ALFA CAP .*✓ تم التحضير · موظف تجربة · \d{1,2}:\d{2} [صم] تراجع/);
 const sent=await page.evaluate(()=>window.__fakeWrites.filter(w=>w.rpc==='ar_expiry_mark').map(w=>w.args));
 assert.deepEqual(sent,[{p_item:802,p_ym:'2026-11',p_name:'EXAMPLE ALFA CAP',p_on:true}]);
 await page.click('#alExpiry [data-al-undo="802|2026-11"]');
 await page.waitForSelector('#alExpiry [data-al-done="802|2026-11"]');
 assert.equal(await text(page,'#alExpiry .al-count'),'اتحضّر 0 من 4');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'no side scroll on a phone');
});
run('A user with «الصلاحيات»: the alerts button on his home, another user\'s mark has no undo, a new alert is said',async({page})=>{
 await page.evaluate((f)=>localStorage.setItem('__fakeTables',JSON.stringify({ar_staff:[{user_id:'u1',name:'موظف تجربة',perms:['expiry'],active:true}],
  ar_expiry_done:[{item_id:801,ym:'2026-11',done_by:'u2',done_by_name:'زميل تجربة',done_at:'2026-11-27T10:00:00Z'}],
  ar_work_alerts:[{id:3,kind:'expiry',say:'كشف تجربة جاهز',created_at:new Date().toISOString()}]})),null);
 await page.reload();
 await page.waitForFunction(()=>document.documentElement.classList.contains('staff'));
 await page.click('[data-group="home"]');
 await page.waitForSelector('#staffHomePanel [data-work-push]');
 await page.evaluate(()=>{window.__said=[];window.speechSynthesis.speak=(x)=>window.__said.push(x.text);localStorage.removeItem('asker-work-seen');return window.AskerWorkAlerts.check()});
 await page.waitForFunction(()=>window.__said.includes('كشف تجربة جاهز'),null,{timeout:8000});
 await page.evaluate(fakeMark);
 await page.evaluate((o)=>{window.__storage['alerts/expiry.json']=JSON.stringify(o)},file());
 await page.evaluate(()=>window.AskerAlerts.load(true));
 await page.click('[data-group="stock"]');await page.click('[data-tab="expiry"]');await page.click('#alViews [data-al-view="expired"]');
 await page.waitForSelector('#alExpiry [data-al-done]');
 assert.match(await text(page,'#alExpiry .al-mrow.al-ok'),/EXAMPLE ZETA 30 TAB .*✓ تم التحضير · زميل تجربة · /);
 assert.equal(await page.$('#alExpiry [data-al-undo]'),null,'only the one who marked it takes it back');
 await page.evaluate(()=>localStorage.removeItem('__fakeTables'));
},{home:true}); // the only section open for him is «المخزون» since 2026-12-29: no «المشتريات» button to press after a reload
