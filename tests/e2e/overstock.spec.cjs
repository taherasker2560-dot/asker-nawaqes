// «📦 الأوفر ستوك» (owner 2026-12-29: «للعرض بس»): the card of «المخزون» in «📊 التقارير» opens what is over on the shelf: the value, the count, the whole
// stock and the data's time, two months to begin with, the line of the recorded days, the items with a search; phone cards and a wide table; a failed read;
// English; a staff member does not reach it. Nothing is written. Made-up items.
const {run,assert}=require('./harness.cjs');
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png',fullPage:true})};
const flat=(page,sel)=>page.$eval(sel,(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()});
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const stub=(page)=>page.evaluate(()=>{
 const rows=[[2,'EXAMPLE BIG 20TAB',null,9,3,100,'2027-04-01',7,6,5],[1,'EXAMPLE SMALL SYRUP','مثال صغير',20,36,2.5,null,10,8,0],[3,'EXAMPLE CREAM 20G',null,4.5,0,50,'2028-01-01',3,0,0]];
 for(let i=0;i<70;i++)rows.push([100+i,'EXAMPLE FILLER '+i,null,3,1,1,null,2,1,0]);
 window.__over={day:'2026-03-10',data_at:'2026-03-10 09:05:00',total:123456,rows,days:[['2026-03-08',900,900,4,500,3,100,1],['2026-03-09',950,950,4,900,3,400,1]]};
 window.__fakeRpcs={ar_overstock:()=>window.__over};
});

run('Overstock: the card opens two months, the other choices, the line and the items with their search',async({page})=>{
 await stub(page);
 await page.click('#spareBar .sp-slot >> nth=0');await page.waitForSelector('#reportsPanel:not(.hidden) .rp-card');
 assert.equal(await flat(page,'#rpMain [data-rp="overstock"]'),'الأوفر ستوك الزيادة عن حاجتك');
 await page.click('#rpMain [data-rp="overstock"]');await page.waitForSelector('#overstockPanel:not(.hidden) #osRows .os-tbl');
 assert.ok(await page.isVisible('#rpBack'),'«‹ التقارير» on top');
 await page.waitForFunction(()=>document.querySelector('.brand p').textContent.trim()==='التقارير · الأوفر ستوك');
 assert.equal(await flat(page,'#osMain .os-top'),'قيمة الزيادة بالتكلفة 690 ج');       // 6×100 + 8×2.5 + 70
 assert.equal(await flat(page,'#osMain .os-two'),'عدد الأصناف 72 المخزون كله 123,456');
 assert.match(await flat(page,'#osMain .os-at'),/^البيانات لحد .*10 مارس.*9:05 ص$/);
 assert.equal(await page.$eval('#osMain .os-seg button.on',(x)=>x.textContent),'شهرين','two months to begin with');
 assert.equal(await flat(page,'#osMain .os-move'),'زادت 190 من يوم 08/03');              // two months was 500 on the first record, 690 now
 assert.equal(await page.$$eval('#osRows tbody tr',(r)=>r.length),60);
 assert.equal(await flat(page,'#osRows tbody tr:first-child'),'EXAMPLE BIG 20TAB الرصيد 9 مبيعات السنة 3 الزيادة 6 تكلفة العلبة 100 600 أقرب صلاحية 04/2027');
 assert.ok(await fits(page),'fits the phone');
 await shot(page,'overstock-phone');
 await page.click('#osRows [data-os-more]');
 assert.equal(await page.$$eval('#osRows tbody tr',(r)=>r.length),72);
 await page.click('#osMain [data-os-months="1"]');
 assert.equal(await flat(page,'#osMain .os-top'),'قيمة الزيادة بالتكلفة 1,015 ج');
 await page.click('#osMain [data-os-months="3"]');
 assert.equal(await flat(page,'#osMain .os-top'),'قيمة الزيادة بالتكلفة 500 ج');
 assert.equal(await page.$$eval('#osRows tbody tr',(r)=>r.length),1);
 await page.click('#osMain [data-os-months="2"]');
 await page.fill('#osQ','syrup');await page.waitForFunction(()=>document.querySelectorAll('#osRows tbody tr').length===1);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'osQ','typing keeps the cursor in the box');
 await page.fill('#osQ','zzz');await page.waitForFunction(()=>/مفيش صنف بالاسم ده\./.test(document.getElementById('osRows').textContent));
 await page.fill('#osQ','');await page.waitForFunction(()=>document.querySelectorAll('#osRows tbody tr').length===60);
 // wide screen: a table with its head, nothing sticking out
 await page.setViewportSize({width:1366,height:800});
 await page.waitForSelector('#osRows thead th');
 assert.ok(await page.isVisible('#osRows thead'),'a head on a wide screen');
 assert.ok(await fits(page),'fits the computer');
 await shot(page,'overstock-wide');
 // nothing is written: only the one read
 assert.deepEqual(await page.evaluate(()=>[...new Set(window.__fakeWrites.filter((w)=>/overstock/.test(JSON.stringify(w))).map((w)=>w.rpc))]),['ar_overstock']);
});

run('Overstock: a failed read keeps what is on the screen; English; a staff member does not reach it',async({page})=>{
 await stub(page);
 await page.evaluate(()=>window.AskerApp.showTab('overstock'));
 await page.waitForSelector('#osRows .os-tbl');
 await page.evaluate(()=>{window.__fakeRpcs={ar_overstock:()=>{throw new Error('net')}}});
 await page.click('#osRefresh');
 await page.waitForFunction(()=>/مقدرتش أجيب الأرقام/.test(document.getElementById('osMain').textContent));
 assert.equal(await page.$$eval('#osRows tbody tr',(r)=>r.length),60,'the last figures stay');
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.reload();await page.waitForFunction(()=>window.__tables);
 await stub(page);
 await page.evaluate(()=>window.AskerApp.showTab('overstock'));await page.waitForSelector('#osRows .os-tbl');
 const stripped=()=>{const c=document.getElementById('overstockPanel').cloneNode(true);c.querySelectorAll('.notr').forEach((n)=>n.remove());return c.textContent};
 await page.waitForFunction(`!/[\\u0600-\\u06FF]/.test((${stripped.toString()})())`);
 assert.match(await flat(page,'#overstockPanel'),/Overstock.*Overstock value at cost.*Two months/);
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true;window.AskerStaff.fixTab=(t)=>window.AskerStaffLib.fixTab(t,[]);window.AskerApp.showTab('overstock')});
 assert.equal(await page.$eval('#overstockPanel',(x)=>x.classList.contains('hidden')),true);
});
