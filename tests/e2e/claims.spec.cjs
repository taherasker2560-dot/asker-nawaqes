// «🧾 مطالبات وكشوف الشركات» (owner 2026-12-01, mockup mockups/claims_card_2026-12-01.png): the first card of «المشتريات والموردين» in «📊 التقارير» opens one expandable row per company claim or
// statement from the laptop's file claims/claims.json (version 1; the sample is tests/e2e/fixtures/claims_sample.json, played here the way the laptop writes it): the chips, the figures on the left, the rows
// that open, the filter «الكل / مراكز التوزيع / المخازن» (kept in memory), the refresh, no file yet, English, and a staff member does not reach it. Review only: nothing is written.
const fs=require('node:fs');
const {run,assert}=require('./harness.cjs');
const flat=(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()};
const txt=(page,sel)=>page.$eval(sel,(x,f)=>new Function('x','return ('+f+')(x)')(x),flat.toString());
const all=(page,sel)=>page.$$eval(sel,(b,f)=>b.map(new Function('x','return ('+f+')(x)')),flat.toString());
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png',fullPage:true})};
const seed=(page,file)=>page.evaluate((s)=>{window.__storage['claims/claims.json']=s},fs.readFileSync(file,'utf8'));
const rowsAre=(page,n)=>page.waitForFunction((n)=>document.querySelectorAll('#claimsMain .cl-row').length===n,n);
const openRows=(page)=>page.$$eval('#claimsMain details.cl-row[open]',(b)=>b.map((x)=>x.dataset.cl));
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const goReport=async(page)=>{
 await page.click('#spareBar .sp-slot >> nth=0');await page.waitForSelector('#reportsPanel:not(.hidden) .rp-card');
 await page.click('#rpMain [data-rp="claims"]');await page.waitForSelector('#claimsPanel:not(.hidden) #claimsMain .cl-row');
};

run('Claims: the card is the first of «المشتريات والموردين»; one row per claim or statement with its chip and figures; rows open; the filter and the refresh keep what is open',async({page,fixture})=>{
 await seed(page,fixture('claims_sample.json'));
 await page.click('#spareBar .sp-slot >> nth=0');await page.waitForSelector('#reportsPanel:not(.hidden) .rp-card');
 assert.deepEqual(await all(page,'#rpMain .rp-g:text-is("المشتريات والموردين") + .rp-grid .rp-card b'),['مطالبات وكشوف الشركات','المرتجعات المطلوبة','كشف حساب مورد','كشف المرتجعات','الصنف جه من مين','الطلب × المشتريات','فواتير المندوبين','صلاحيات الفواتير'],'the first card of its group');
 assert.equal(await txt(page,'#rpMain [data-rp="claims"] small'),'مراجعة والإكسباير');
 await shot(page,'reports-card');
 await page.click('#rpMain [data-rp="claims"]');await page.waitForSelector('#claimsPanel:not(.hidden) #claimsMain .cl-row');
 assert.ok(await page.isVisible('#rpBack'),'«‹ التقارير» on top');
 assert.equal(await txt(page,'#claimsPanel .sa-head h2'),'🧾 مطالبات وكشوف الشركات');
 // the filter and the two captions
 assert.deepEqual(await all(page,'#claimsMain .cl-seg button'),['الكل','مراكز التوزيع','المخازن']);
 assert.equal(await page.$eval('[data-cl-f="all"]',(b)=>b.classList.contains('on')),true);
 assert.deepEqual(await all(page,'#claimsMain .cl-cap'),['مراكز التوزيع · بتتبعت صور في الجروب','المخازن · كشف حساب وبيان مرتجعات · مراجعة بس (مفيش مرتجع إكسباير)']);
 // one row each, in the file's order; the chips; the figures on the left
 await rowsAre(page,4);
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-h b'),['فارما أوفرسيز · فارما 1','ابن سينا · IBN SINA','فارما أوفرسيز · فارما 2','A M group · AMG']);
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-h small'),['مطالبة 18/10 ← 17/11 ⚠ فيها فروق','المطالبة الجاية ⏳ مستنية الصور في الجروب','مطالبة 18/11 ← 17/12 ⚠ صفحات 2, 4 ناقصة','كشف 1/11 ← 30/11 كشف حساب + بيان مرتجعات ⚠ فيها فروق']);
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-t'),['50,123.456 4 من 4 صفحات','—','—','فرق 200.50 رصيدهم 125,000.50 رصيدنا 124,800.00']);
 assert.equal(await page.$$eval('#claimsMain details.cl-row',(b)=>b.length),3,'the waiting row has nothing to open');
 assert.deepEqual(await openRows(page),[]);
 assert.equal(await txt(page,'#claimsMain .cl-stamp'),'آخر مراجعة 1/12 11:10 م');
 await shot(page,'claims-closed');
 // the center's row opens: the lines, then the notes
 await page.click('[data-cl="ph-2271-20261117"] summary');
 assert.deepEqual(await openRows(page),['ph-2271-20261117']);
 const ph='[data-cl="ph-2271-20261117"]';
 assert.deepEqual(await all(page,ph+' .rep-ln'),['الفواتير 47 من 47 ✓ كل فاتورة مطابقة بالرقم والقيمة لفارمافلاي','الإشعارات 17 15 إكسباير ( 1,234.567 ) + 2 مرتجع سليم ( 510.10 · 304.60 )','الإكسباير = مخزن الانتظار بالظبط ✓ 16 تشغيلة · 28 علبة · نفس الأصناف والعدد']);
 assert.deepEqual(await all(page,ph+' .rep-note'),['إشعار 8800000001: 510.10 عندهم و510.14 عندنا','↩️ مرتجع الإكسباير اتدخل: 11/26/8600000001 · −1,234.567','فرق 0.04 جنيه عن فارمافلاي.','فاتورة 21/10 (483.50): كودها مقصوص أو مختلف عندنا في فارمافلاي، القيمة صح.','💰 لو اتدفع قبل 3/12: 49,000.907 أونلاين (خصم 900.936)']);
 assert.deepEqual(await page.$$eval(ph+' .rep-note',(b)=>b.map((x)=>x.className.replace('rep-note','').trim())),['warn','good','','warn','good']);
 await shot(page,'claims-center-open');
 // the incomplete row says what to send; the waiting one is a plain row
 await page.click('[data-cl="ph-incomplete-example"] summary');
 assert.equal(await txt(page,'[data-cl="ph-incomplete-example"] .rep-note'),'ما اتحسبتش لسه. ابعت صفحات 2, 4 في الجروب وهكمّل لوحدي.');
 await page.click('[data-cl="ph-incomplete-example"] summary');
 // the filter keeps what is open (in memory), shows one caption and the rows of that kind
 await page.click('[data-cl-f="center"]');await rowsAre(page,3);
 assert.deepEqual(await all(page,'#claimsMain .cl-cap'),['مراكز التوزيع · بتتبعت صور في الجروب']);
 assert.equal(await page.$eval('[data-cl-f="center"]',(b)=>b.classList.contains('on')&&b.getAttribute('aria-pressed')==='true'),true);
 assert.deepEqual(await openRows(page),['ph-2271-20261117'],'the open row stays open');
 await page.click('[data-cl-f="warehouse"]');await rowsAre(page,1);
 assert.deepEqual(await all(page,'#claimsMain .cl-cap'),['المخازن · كشف حساب وبيان مرتجعات · مراجعة بس (مفيش مرتجع إكسباير)']);
 // the warehouse: invoices, returns (folded), payments, how the difference adds up, the review-only line, never the expiry
 await page.click('[data-cl="wh-AMG-20261130"] summary');
 const wh='[data-cl="wh-AMG-20261130"]';
 assert.deepEqual(await all(page,wh+' .rep-ln'),['الفواتير 11 من 12 عندهم مش عندنا 1 223012 · 10/11 · 1,149.15 عندنا مش عندهم 1 224001 · 12/11 · 310.00 القيمة مختلفة 1 223500 · 11/11 · 420.00 عندهم · 402.00 عندنا رقمها مكتوب غلط عندنا والقيمة مطابقة: 2 اتدخلت بعد تاريخ الكشف: 1 مكررة اتشالت من رصيدك 1 11/26/224100 · 13/11 · 75.00',
  'المرتجعات اطلبها من المندوب 1 · 40.00 EXAMPLE OLD SYRUP · 2/10 · × 1 · 40.00 لسه عندك، جهّزها للمندوب 1 · 95.00 EXAMPLE NEW 20TAB · 25/11 · × 2 · 95.00 خصموها ومش مسجلة عندنا 1 · 33.50 صنف مثال · 18/11 · × 1 · 33.50 العدد أو السعر مختلف 1 EXAMPLE PAIR CREAM · عندهم × 3 90.00 · عندنا × 1 30.00',
  'المدفوعات ✓ مفيش فروق · 5,000.00',
  'الفرق جاي من من قبل أول الكشف · +15.25 فواتير عندهم مش عندنا · +1,149.15 فواتير عندنا مش في كشفهم · −310.00 مرتجعات ما خصموهاش · +135.00 خصموها ومش مسجلة عندنا · −33.50 فرق العدد أو السعر في المرتجعات · −60.00']);
 assert.deepEqual(await page.$$eval(wh+' .cl-more',(d)=>d.map((x)=>x.open)),[false,false,false,false],'the long lists start folded');
 await page.click(wh+' .cl-more summary >> nth=1');
 assert.deepEqual(await page.$$eval(wh+' .cl-more',(d)=>d.map((x)=>x.open)),[false,true,false,false]);
 assert.deepEqual(await openRows(page),['wh-AMG-20261130'],'opening a list does not close its row');
 assert.equal(await txt(page,wh+' .rep-note:last-child'),'القرار في أي فرق بتاعك: ما بعدّلش حاجة في فارمافلاي.');
 assert.equal(await page.$eval(wh,(x)=>x.textContent.includes('إكسباير')),false,'a warehouse row never speaks of expiry returns');
 assert.equal(await page.$eval(wh+' .rep-note .notr',(x)=>x.textContent),'مثال: ملاحظة بنص حر من اللاب','the laptop\'s own text, as it is');
 assert.ok(await fits(page),'fits the phone');
 await shot(page,'claims-warehouse-open');
 await page.click('[data-cl-f="all"]');await rowsAre(page,4);
 assert.deepEqual(await openRows(page),['ph-2271-20261117','wh-AMG-20261130'],'both open rows are kept through the filter');
 // the refresh reads the file again: a changed file is what shows; the open row stays open
 await page.evaluate(()=>{const o=JSON.parse(window.__storage['claims/claims.json']);o.data_at='2026-12-02T09:05:00';o.items=o.items.slice(0,2);o.items[0].status='ok';o.items[0].notices.diff=[];o.items[0].gap=0;o.items[0].notes=[];window.__storage['claims/claims.json']=JSON.stringify(o)});
 await page.click('#claimsRefresh');await rowsAre(page,2);
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-h small'),['مطالبة 18/10 ← 17/11 ✓ مطابقة','المطالبة الجاية ⏳ مستنية الصور في الجروب']);
 assert.deepEqual(await openRows(page),['ph-2271-20261117']);
 assert.equal(await txt(page,'#claimsMain .cl-stamp'),'آخر مراجعة 2/12 9:05 ص');
 assert.deepEqual(await all(page,'[data-cl="ph-2271-20261117"] .rep-note'),['↩️ مرتجع الإكسباير اتدخل: 11/26/8600000001 · −1,234.567','💰 لو اتدفع قبل 3/12: 49,000.907 أونلاين (خصم 900.936)'],'no gap, no notice difference: no such notes');
 await page.click('[data-cl-f="warehouse"]');await page.waitForFunction(()=>/مفيش حاجة في القسم ده\./.test(document.getElementById('claimsMain').textContent));
 assert.ok(await fits(page));
});

run('Claims: the reasons of an unread row, a tiny difference on a matching row, a row with no card and no dates, and a file with junk in it',async({page})=>{
 await page.evaluate(()=>{window.__storage['claims/claims.json']=JSON.stringify({v:1,data_at:'2026-12-02T00:02:11',items:[
  {id:'a',kind:'center',company:'شركة مثال',card:'مثال 1',from:'2026-10-18',to:'2026-11-17',status:'ok',pages:{have:[1,2],total:2},net:1000.5,inv:{n:9,of:9},inv_theirs:[],inv_ours:[],inv_diff:[],
   notices:{n:2,expiry:0,other:[{no:'111',value:10.1}],diff:[{no:'111',theirs:10.1,ours:10.137},{no:'222',theirs:50,ours:null}]},expiry:{state:'none',lines:0,packs:0,total:null,no:''},gap:0.037,notes:[{t:'good',c:'brand_new_code',a:{}}]},
  {id:'b',kind:'center',company:'شركة تانية',card:'',status:'unread',reason:'sum',net:5,read_sum:4},
  {id:'c',kind:'warehouse',company:'مخزن مثال',card:'',status:'unread',reason:'review_soon',files:{statement:true,returns:false}},
  {id:'d',kind:'center',company:'شركة ثالثة',card:'',status:'diff',pages:{have:[1],total:1},net:7,inv:{n:1,of:1},expiry:{state:'mismatch',lines:2,packs:3,total:10,no:'',problems:['صنف مثال: 3 عندهم و2 عندنا','صنف تاني ناقص']}},
  null,5,{id:'bad'},{id:'e',kind:'center',company:'شركة رابعة',status:'whatever'}]})});
 await page.evaluate(()=>window.AskerApp.showTab('claims'));
 await rowsAre(page,5);
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-h small'),['مطالبة 18/10 ← 17/11 ✓ مطابقة','⏳ الأرقام ما قفلتش، بتتراجع','⚠ فيها فروق','⏳ بتتقرا','كشف حساب ⏳ وصل الكشف · المراجعة بتتجهز'],'centers first, then the warehouses; the reason is a code the page words itself; any other: being read');
 assert.deepEqual(await all(page,'#claimsMain .cl-row .rep-t'),['1,000.50 2 من 2 صفحات','—','7.00 1 من 1 صفحة','—','—'],'an unread row shows no figures, even when the laptop sent some');
 assert.equal(await page.$$eval('#claimsMain details.cl-row',(b)=>b.length),2,'the others have nothing to open');
 // the matching row: a plain note for the tiny difference and for the gap, the tick stays, no line for «none», the unknown note code is ignored
 await page.click('[data-cl="a"] summary');
 assert.deepEqual(await page.$$eval('[data-cl="a"] .rep-note',(b)=>b.map((x)=>[x.className.replace('rep-note','').trim(),x.textContent.replace(/\s+/g,' ').trim()])),
  [['','إشعار 111: 10.10 عندهم و10.137 عندنا'],['','إشعار 222: 50.00 عندهم ومش عندنا في فارمافلاي'],['','فرق 0.037 جنيه عن فارمافلاي.']]);
 assert.equal(await txt(page,'[data-cl="a"] .rep-line .rep-ln:nth-child(2) b'),'الإشعارات 2 ✓');
 assert.equal(await page.$eval('[data-cl="a"]',(x)=>x.textContent.includes('الإكسباير')),false);
 // the mismatch: the laptop's words, raw, under the expiry line
 await page.click('[data-cl="d"] summary');
 assert.deepEqual(await page.$$eval('[data-cl="d"] .cl-prob',(b)=>b.map((x)=>[x.textContent,x.classList.contains('notr')])),[['صنف مثال: 3 عندهم و2 عندنا',true],['صنف تاني ناقص',true]]);
 assert.ok(await fits(page));
 await shot(page,'claims-contract-cases');
});

run('Claims: no file yet says so, a refresh finds it; English shows no Arabic of the page\'s own; a staff member does not reach it',async({page,fixture})=>{
 await page.evaluate(()=>window.AskerApp.showTab('claims'));
 await page.waitForFunction(()=>/الصفحة محتاجة ملف المطالبات من اللاب: لسه ما وصلش\./.test(document.getElementById('claimsMain').textContent));
 assert.equal(await page.$('#claimsMain .cl-row'),null);
 await seed(page,fixture('claims_sample.json'));
 await page.click('#claimsRefresh');await rowsAre(page,4);
 // a file with only junk is the same as no file
 await page.evaluate(()=>{window.__storage['claims/claims.json']='{"v":1,"items":[null,5,{"id":"x"}]}'});
 await page.click('#claimsRefresh');await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('claimsMain').textContent));
 await page.evaluate(()=>{window.__storage['claims/claims.json']='not json at all'});
 await page.click('#claimsRefresh');await page.waitForFunction(()=>/لسه ما وصلش\./.test(document.getElementById('claimsMain').textContent));
 // English: every piece of the page's own has its English (a company name and the laptop's own text stay as they are)
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.reload();await page.waitForFunction(()=>window.__tables);
 await seed(page,fixture('claims_sample.json'));
 await page.evaluate(()=>window.AskerApp.showTab('claims'));await rowsAre(page,4);
 await page.evaluate(()=>document.querySelectorAll('#claimsMain details.cl-row').forEach((d)=>{d.open=true}));
 const stripped=()=>{const c=document.getElementById('claimsPanel').cloneNode(true);c.querySelectorAll('.notr').forEach((n)=>n.remove());return c.textContent};
 await page.waitForFunction(`!/[\\u0600-\\u06FF]/.test((${stripped.toString()})())`);   // the translator works on what the page just drew a moment later
 assert.equal(await page.evaluate(`((${stripped.toString()})().match(/[\\u0600-\\u06FF]+/g)||[]).join(' ')`),'','no Arabic left but the names and the laptop\'s own text');
 assert.match(await txt(page,'#claimsPanel'),/Company claims and statements/);
 assert.match(await txt(page,'[data-cl="ph-2271-20261117"] summary'),/⚠ Has differences.*50,123\.456 4 of 4 pages/);
 assert.match(await txt(page,'[data-cl="ph-incomplete-example"] summary'),/⚠ Pages 2, 4 missing/);
 assert.match(await txt(page,'[data-cl="ph-2271-20261117"]'),/Invoices 47 \w+ 47 ✓ Every invoice matches PharmaFly by number and value/);
 assert.match(await txt(page,'[data-cl="ph-2271-20261117"]'),/16 lines · 28 packs/);
 // a staff member never reaches it
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true;window.AskerStaff.fixTab=(t)=>window.AskerStaffLib.fixTab(t,[]);window.AskerApp.showTab('claims')});
 assert.equal(await page.$eval('#claimsPanel',(x)=>x.classList.contains('hidden')),true);
});
