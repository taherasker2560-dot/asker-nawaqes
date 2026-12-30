// The bottom bar has 5 sections (owner 2026-11-12): «الرئيسية» (one search for an item, first screen), «المشتريات» in two
// groups (نواقص: النواقص، الوارد، الترجمة، الحقائب / طلبيات: الطلبيات، الفواتير، قوايم المخازن),
// «الحسابات» (العملاء، الموردين), «المبيعات» (الموقع، البيع المؤقت، رسايل العملاء، الانتظار; the reports moved to «📊 التقارير», 2026-11-27) and «المخزون»
// (المخزون، جرد المخزون، الصلاحيات، البدائل; a section of its own since 2026-12-29, in the place of «خدمة العملاء»). Each section, and each group of
// «المشتريات», remembers the small tab you were on. «حدّث النواقص دلوقتي» is gone (the list is sent every hour).
const {run,assert}=require('./harness.cjs');
const vis=(page,id)=>page.isVisible('#'+id);
const names=(page,sel)=>page.$$eval(sel,b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
run('bottom bar: five sections, «الرئيسية» first, «المشتريات» in two groups',async({page})=>{
 assert.deepEqual(await names(page,'.bottomnav button'),['الرئيسية','المشتريات','الحسابات','المبيعات','المخزون']);
 // the first screen: «الرئيسية» with its one search, no small tabs
 assert.ok(await vis(page,'homePanel'));assert.ok(await vis(page,'hsQ'));assert.ok(!(await vis(page,'shortPanel')));
 assert.ok(!(await page.isVisible('.subbar[data-for="purchases"]')));
 assert.ok(!(await page.$eval('[data-group="home"]',b=>b.classList.contains('secondary'))));
 assert.equal(await page.$('#rfBtn'),null,'no «حدّث النواقص دلوقتي» button any more');
 assert.equal(await page.$('#gsQ'),null,'the old search boxes on top are gone');assert.equal(await page.$('#gwQ'),null);
 // «المشتريات»: the two groups, «نواقص» open on «النواقص»
 await page.click('[data-group="purchases"]');
 assert.ok(await vis(page,'shortPanel'));assert.ok(!(await vis(page,'homePanel')));assert.ok(await vis(page,'hsQ'),'the search stays on top of every section');
 assert.deepEqual(await names(page,'[data-pgroup]'),['نواقص','طلبيات']);
 // «الحقائب» (2026-11-15): the other bags' shortages, owner only
 assert.deepEqual(await names(page,'[data-pfor="short"] [data-tab]'),['النواقص','الوارد','الترجمة','الحقائب']);
 assert.deepEqual(await names(page,'[data-pfor="orders"] [data-tab]:not(.stf-only)'),['الطلبيات','الفواتير','قوايم المخازن']);
 assert.ok(await page.isVisible('[data-pfor="short"]'));assert.ok(!(await page.isVisible('[data-pfor="orders"]')));
 await page.click('[data-tab="translate"]');assert.ok(await vis(page,'translatePanel'));assert.ok(!(await vis(page,'shortPanel')));
 // «طلبيات» opens on «الطلبيات»
 await page.click('[data-pgroup="orders"]');assert.ok(await vis(page,'draftsPanel'));assert.ok(await page.isVisible('[data-pfor="orders"]'));assert.ok(!(await page.isVisible('[data-pfor="short"]')));
 await page.click('[data-tab="suppliers"]');assert.ok(await vis(page,'suppliersPanel'));assert.ok(!(await vis(page,'draftsPanel')));
 // each group remembers its small tab
 await page.click('[data-pgroup="short"]');assert.ok(await vis(page,'translatePanel'),'back on «الترجمة»');
 await page.click('[data-pgroup="orders"]');assert.ok(await vis(page,'suppliersPanel'),'back on «قوايم المخازن»');
 // the other sections
 await page.click('[data-group="accounts"]');assert.ok(await vis(page,'customersPanel'));assert.ok(!(await page.isVisible('.subbar[data-for="purchases"]')));
 await page.click('[data-group="sales"]');assert.ok(await vis(page,'storeOrdersPanel'));
 assert.deepEqual(await names(page,'.subbar[data-for="sales"] [data-tab]'),['الموقع','البيع المؤقت','رسايل العملاء','الانتظار']);
 await page.click('[data-tab="tempsale"]');assert.ok(await vis(page,'tempSalePanel'));assert.ok(!(await vis(page,'storeOrdersPanel')));
 await page.click('[data-tab="care"]');assert.ok(await vis(page,'carePanel'));assert.ok(!(await vis(page,'tempSalePanel')));
 await page.click('[data-tab="wait"]');assert.ok(await vis(page,'waitPanel'));assert.ok(!(await vis(page,'carePanel')));
 // «المخزون»: the stock first, then the count, the expiry and the substitutes
 await page.click('[data-group="stock"]');assert.ok(await vis(page,'stockPanel'));assert.ok(!(await vis(page,'waitPanel')));
 assert.deepEqual(await names(page,'.subbar[data-for="stock"] [data-tab]'),['المخزون','جرد المخزون','الصلاحيات','البدائل']);
 await page.click('[data-tab="count"]');assert.ok(await vis(page,'countPanel'));assert.ok(!(await vis(page,'stockPanel')));
 await page.click('[data-tab="subsreview"]');assert.ok(await vis(page,'subsReviewPanel'));assert.ok(await page.isVisible('.subbar[data-for="stock"]'),'its section\'s tabs stay on top');
 // each section remembers its small tab
 await page.click('[data-group="sales"]');assert.ok(await vis(page,'waitPanel'),'back on «الانتظار»');
 await page.click('[data-group="stock"]');assert.ok(await vis(page,'subsReviewPanel'),'back on «البدائل»');
 // «المشتريات» comes back where it was; «الرئيسية» comes back with its search
 await page.click('[data-group="purchases"]');assert.ok(await vis(page,'suppliersPanel'));
 await page.click('[data-group="home"]');assert.ok(await vis(page,'homePanel'));assert.ok(!(await vis(page,'suppliersPanel')));
 // the whole page still fits the phone, in every section
 for(const g of ['home','purchases','accounts','sales','stock']){
  await page.click(`[data-group="${g}"]`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'fits the screen in '+g);
 }
},{home:true});

// 2026-12-29 («وفي تقارير بره التقارير محطوطة في حتت تانية عايزها تنضم للتقارير»): what sat inside a work screen is a report of its own; the old places still lead to it
run('old places: a saved button, an old notification and an old link open the new place, never an empty screen',async({page})=>{
 const ready=()=>page.waitForFunction(()=>window.AskerApp&&window.AskerShortcuts&&document.querySelector('#homePanel .qa'));
 await ready();
 // the work screens hold no report any more
 assert.deepEqual(await page.evaluate(()=>['seasonBox','repBox','cmpBox','rtBox','siteUsers'].map(id=>document.getElementById(id).closest('section').id)),['seasonPanel','repInvPanel','comparePanel','retListPanel','siteUsersPanel']);
 // buttons he saved before the move: the same ids, each on a screen that says something
 const WHERE={users:'siteUsersPanel',compare:'comparePanel',repinv:'repInvPanel',returns:'retListPanel',care:'carePanel',wait:'waitPanel',stock:'stockPanel',count:'countPanel',expiry:'expiryPanel'};
 await page.evaluate((ids)=>localStorage.setItem('asker-home-buttons',JSON.stringify(ids)),Object.keys(WHERE));
 await page.reload();await ready();
 assert.deepEqual(await page.$$eval('#homePanel .qa > button[data-qa]',b=>b.map(x=>x.dataset.qa)),Object.keys(WHERE),'none of them is dropped, in his order');
 for(const [id,panel] of Object.entries(WHERE)){
  await page.click('[data-group="home"]');await page.click(`#homePanel [data-qa="${id}"]`);
  await page.waitForSelector(`#${panel}:not(.hidden)`);await page.waitForTimeout(150);
  assert.ok((await page.$eval('#'+panel,e=>e.innerText.trim())).length>10,id+' opens a screen that says something');
 }
 // a phone notification sent before the move («قبل الموسم» was a view of «النواقص»), and the messages'
 const at=(q)=>page.evaluate((q)=>window.AskerApp.showTab(q),q);
 for(const [q,panel] of [['tab=short&view=season','seasonPanel'],['tab=care','carePanel'],['tab=drafts','draftsPanel']]){
  await page.goto(page.url().split(/[?#]/)[0]+'?'+q);
  await page.waitForSelector('#'+panel+':not(.hidden)');
 }
},{home:true});

// owner only stays owner only: a staff member reaches none of the reports, whatever asks for them
run('staff: the reports that moved are never reached, and «المخزون» shows only what is open for him',async({page})=>{
 await page.evaluate(()=>localStorage.setItem('__fakeTables',JSON.stringify({ar_staff:[{user_id:'u1',name:'موظف تجربة',perms:['stock','expiry','returns','drafts','short','storeorders','care'],active:true}]})));
 await page.reload();
 await page.waitForSelector('#staffHomePanel:not(.hidden) [data-stf-go]');
 for(const t of ['reports','season','repinv','compare','retlist','siteusers','itemmove','stafflog','agzacodes','subsreview']){
  await page.evaluate((t)=>window.AskerApp.showTab(t),t);
  assert.deepEqual(await page.evaluate(()=>['reportsPanel','seasonPanel','repInvPanel','comparePanel','retListPanel','siteUsersPanel','itemMovePanel','staffLogPanel','agzaCodesPanel','subsReviewPanel'].filter(id=>!document.getElementById(id).classList.contains('hidden'))),[],t+' stays closed for him');
 }
 await page.click('[data-group="stock"]');
 assert.deepEqual(await page.$$eval('.subbar[data-for="stock"] [data-tab]',b=>b.filter(x=>x.offsetParent).map(x=>x.dataset.tab)),['stock','expiry']);
 await page.click('[data-group="sales"]');
 assert.deepEqual(await page.$$eval('.subbar[data-for="sales"] [data-tab]',b=>b.filter(x=>x.offsetParent).map(x=>x.dataset.tab)),['storeorders','care']);
 await page.evaluate(()=>localStorage.removeItem('__fakeTables'));
},{home:true});
