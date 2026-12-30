// «💸 ادفعله» in a supplier's account (owner 2026-12-30, mockup supplier_payment_2026-12-30): the amount, the box, the debt and the box before and after, his press as the
// approval, then where the robot got to, step by step; the same payment today asked about; a stop with its buttons; a difference; the same order on «المدفوعات».
// The server's functions are played here (the real ones: tests/vendor-pay-robot-migration.cjs). Made-up suppliers and boxes only.
const {run,assert}=require('./harness.cjs');
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png'})};
const text=(page,sel)=>page.$eval(sel,(e)=>e.innerText.replace(/\s+/g,' ').trim());
const has=(page,sel,re)=>page.waitForFunction(([s,r])=>{const n=document.querySelector(s);return n&&new RegExp(r).test(n.innerText.replace(/\s+/g,' '))},[sel,re.source],{timeout:15000});
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const calls=(page)=>page.evaluate(()=>JSON.parse(JSON.stringify(window.__calls)));
// what the laptop reports, put on the newest order
const robot=async(page,o)=>{await page.evaluate((x)=>{const t=window.__tables.ar_pay_orders;Object.assign(t[t.length-1],{updated_at:new Date().toISOString()},x)},o)};
async function setup(page){
 await page.evaluate(()=>{
  const T=window.__tables,day=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());   // the pharmacy's day, on any machine
  
  Object.assign(T,{ar_vendors:[{id:50,name:'مخزن تجربة',short:'TST',active:true,balance:45000,invoices:2,last_invoice_at:day+'T10:00:00',last_payment_at:null,last_payment:null}],ar_vendor_moves:[],ar_robot_reports:[],ar_cash_moves:[],ar_cash_cats:[{id:5,name:'بوفيه'}],
   ar_cash_accounts:[{id:9,name:'خزنة بعيدة',balance:70},{id:1,name:'درج الكاشير',balance:900},{id:3,name:'محفظة فودافون',balance:7000},{id:4,name:'احتياطي',balance:20000},{id:11,name:'محفظة انستا',balance:3000}],ar_pay_orders:[]});
  window.__calls=[];let seq=0;const R=window.__fakeRpcs=window.__fakeRpcs||{},iso=()=>new Date().toISOString();
  const same=(v,a,self)=>T.ar_pay_orders.some((o)=>o.vendor_id===v&&o.amount===a&&o.status!=='cancelled'&&o.id!==self);
  R.ar_pay_order_save=(a)=>{window.__calls.push(a);if(window.__down){throw new Error('net')}
   if(a.p_again===false&&same(a.p_party,a.p_amount))return {ok:false,error:'same_today',at:day+'T14:05:00'};
   const id=++seq,yes=a.p_approve||a.p_robot;T.ar_pay_orders.push({id,kind:'vendor',vendor_id:a.p_party,cat_id:null,account_id:a.p_account,account_name:T.ar_cash_accounts.find((x)=>x.id===a.p_account).name,who:'مخزن تجربة',amount:a.p_amount,memo:a.p_memo,status:yes?'approved':'waiting',created_at:iso(),approved_at:yes?iso():null,updated_at:iso(),closed_at:null,move_id:null,move:null,robot:a.p_robot?'asked':null,robot_at:a.p_robot?iso():null,robot_typed:false,robot_code:null,robot_why:null,robot_saved_at:null});
   return {ok:true,id,status:yes?'approved':'waiting'}};
  R.ar_pay_order_act=(a)=>{window.__calls.push(a);const o=T.ar_pay_orders.find((x)=>x.id===a.p_id);
   if(a.p_action==='robot'&&same(o.vendor_id,o.amount,o.id))return {ok:false,error:'same_today',at:day+'T14:05:00'};
   if(a.p_action==='robot'||a.p_action==='robot_again')Object.assign(o,{status:'approved',approved_at:iso(),robot:'asked',robot_at:iso(),robot_code:null,robot_why:null});
   else if(a.p_action==='cancel'){if(window.__late)return {ok:false,error:'running'};o.status='cancelled'}else if(a.p_action==='accept')Object.assign(o,{status:'matched',closed_at:iso()});else if(a.p_action==='skip')Object.assign(o,{status:'approved',move:null,move_id:null});
   return {ok:true,id:o.id,status:o.status}};
  window.__move=(x)=>{const o=T.ar_pay_orders[T.ar_pay_orders.length-1];return {id:900,at:day+'T14:10:00',account_id:o.account_id,amount:-o.amount,...x}};
 });
 await page.evaluate(()=>window.AskerApp.showTab('vendors'));await page.waitForSelector('#veRows [data-ve-open="50"]');await page.click('[data-ve-open="50"]');await page.waitForSelector('#veStPay [data-vp-open]');
}
const openForm=async(page)=>{await page.click('[data-vp-open]');await page.waitForSelector('[data-vp-box="4"]')};
async function steps(page,face){
 await setup(page);
 assert.equal(await text(page,'#vpForm'),'💸 ادفعله');await openForm(page);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'vpAmount','he types at once');
 await page.keyboard.type('12000');await page.click('[data-vp-box="4"]');
 assert.equal(await page.$eval('#vpAmount',(i)=>i.value),'12000','picking the box keeps the amount');
 assert.match(await text(page,'#vpAfter'),/علينا له 45,000 ← بعد الدفعة 33,000 احتياطي 20,000 ← 8,000/);
 assert.deepEqual(await page.$$eval('[data-vp-box]',(b)=>b.map((x)=>x.dataset.vpBox)),['1','4','3','11'],'the usual boxes, the rest behind the list');
 assert.ok(await fits(page));await page.$eval('#veStPay',(e)=>e.scrollIntoView({block:'center'}));await shot(page,'vp_form_'+face);
 await page.click('[data-vp-save="1"]');await has(page,'#vpCards',/الروبوت هياخدها في أقل من دقيقة/);
 const c=(await calls(page))[0];assert.deepEqual([c.p_kind,c.p_account,c.p_party,c.p_amount,c.p_approve,c.p_robot,c.p_again],['vendor',4,50,12000,true,true,false]);
 assert.equal(await text(page,'#vpForm'),'💸 ادفعله','the form closes');
 // the robot: typing, saved, then the pharmacy's data
 await robot(page,{robot:'running'});await has(page,'#vpCards',/الروبوت بيكتبها في فارمافلاي/);assert.ok(await page.$('#vpCards [data-vp-act="cancel"]'));await shot(page,'vp_run_'+face);
 await robot(page,{robot:'running',robot_typed:true});await page.waitForFunction(()=>!document.querySelector('#vpCards [data-vp-act]'),null,{timeout:15000});
 await robot(page,{robot:'saved',robot_saved_at:new Date().toISOString()});await has(page,'#vpCards',/دخلت فارمافلاي .*هيتأكد منها بعد التحديث/);assert.ok(await fits(page));await shot(page,'vp_saved_'+face);
}
run('Supplier payment: the form, his press sends the robot, every step followed in the account (phone)',async({page})=>{
 await steps(page,'phone');
 await page.evaluate(()=>{const T=window.__tables,o=T.ar_pay_orders[0];Object.assign(o,{status:'matched',closed_at:new Date().toISOString(),move:window.__move({})});T.ar_vendors[0].balance=33000});
 // opened again: closed, and the balance read again
 await page.click('[data-ve-back]');await page.evaluate(()=>window.AskerVendors.open(true));await page.click('[data-ve-open="50"]');await has(page,'#vpCards',/اتأكد منها في الداتا المورد والخزنة والمبلغ مظبوطين/);
 assert.equal(await page.$('#vpCards [data-vp-act]'),null);
});
run('Supplier payment: the same steps on the computer',async({page})=>{await page.setViewportSize({width:1366,height:768});await steps(page,'desk')});
run('Supplier payment: the same one today is asked about, a stop has its buttons, a difference is his to judge',async({page})=>{
 await setup(page);await openForm(page);
 // nothing goes without an amount and a box
 await page.click('[data-vp-save="1"]');await has(page,'#vpForm',/اكتب المبلغ/);await page.fill('#vpAmount','٥٠٠');await page.click('[data-vp-save="1"]');await has(page,'#vpForm',/اختار الخزنة/);assert.equal((await calls(page)).length,0);
 await page.selectOption('#vpOther','9');assert.match(await text(page,'#vpAfter'),/المبلغ أكبر من رصيد الخزنة/);await page.fill('#vpMemo','تحت الحساب');await page.click('[data-vp-box="3"]');
 // «سجّلها وأوافق بعدين», then his yes on the card
 await page.click('[data-vp-save=""]');await has(page,'#vpCards',/مستنية موافقتك/);let c=(await calls(page))[0];assert.deepEqual([c.p_amount,c.p_account,c.p_memo,c.p_approve,c.p_robot],[500,3,'تحت الحساب',false,false]);
 await page.click('#vpCards [data-vp-act="robot"]');await has(page,'#vpCards',/الروبوت هياخدها/);
 // the same again: one press never makes two
 await openForm(page);await page.fill('#vpAmount','500');await page.click('[data-vp-box="3"]');await page.click('[data-vp-save="1"]');await has(page,'#vpForm',/فيه دفعة زيها النهارده 2:05 م/);
 assert.equal(await page.evaluate(()=>window.__tables.ar_pay_orders.length),1);await page.$eval('#veStPay',(e)=>e.scrollIntoView({block:'center'}));await shot(page,'vp_same_phone');
 await page.click('[data-vp-close]');assert.equal(await text(page,'#vpForm'),'💸 ادفعله');assert.equal(await page.evaluate(()=>window.__tables.ar_pay_orders.length),1);
 await openForm(page);await page.fill('#vpAmount','500');await page.click('[data-vp-box="3"]');await page.click('[data-vp-save="1"]');await page.waitForSelector('[data-vp-again]');await page.click('[data-vp-again]');await page.waitForFunction(()=>window.__tables.ar_pay_orders.length===2);
 c=(await calls(page)).pop();assert.deepEqual([c.p_robot,c.p_again],[true,true]);
 // it stopped before «حفظ»: the reason, «جرّب تاني», and two presses to cancel
 await robot(page,{robot:'stopped',robot_code:'screen',robot_why:'شاشة فارمافلاي مش زي المتوقع. ما اتسجلتش حاجة'});await has(page,'#vpCards',/وقف قبل الحفظ شاشة فارمافلاي مش زي المتوقع/);await shot(page,'vp_stop_phone');
 const mine='#vpCards [data-vp-order="2"] ';await page.click(mine+'[data-vp-act="robot"]');await has(page,mine,/فيه دفعة زيها النهارده 2:05 م/);await page.click(mine+'[data-vp-act="robot_again"]');await has(page,mine,/الروبوت هياخدها/);
 // PharmaFly is busy on the laptop: it says it waits, never «is typing», and it can be taken back
 await robot(page,{robot:'running',robot_code:'busy'});await has(page,mine,/الروبوت مستني فارمافلاي يفضى على اللاب هيكتبها لوحده أول ما يفضى الغيها/);await shot(page,'vp_busy_phone');
 // the server refuses a late «الغيها»: said, the card stays
 await page.evaluate(()=>{window.__late=true});await page.click(mine+'[data-vp-act="cancel"]');assert.match(await text(page,mine),/متأكد؟ الغيها/);await page.click(mine+'[data-vp-act="cancel"]');await has(page,mine,/الروبوت بيكتبها دلوقتي\./);await page.evaluate(()=>{window.__late=false});
 // another amount showed up in the data
 await robot(page,{robot:'stopped',robot_why:'x',status:'mismatch'});await page.evaluate(()=>{const t=window.__tables.ar_pay_orders;t[1].move=window.__move({amount:-450})});
 await page.click('[data-ve-back]');await page.click('[data-ve-open="50"]');await has(page,mine,/فيه فرق 450 ج · فودافون · 2:10 م/);await page.click(mine+'[data-vp-act="accept"]');await has(page,mine,/قفلتها بالدفعة اللي ظهرت/);
 // a lost answer: nothing is said to be done
 await openForm(page);await page.fill('#vpAmount','77');await page.click('[data-vp-box="1"]');await page.evaluate(()=>{window.__down=true});await page.click('[data-vp-save="1"]');await has(page,'#vpForm',/مقدرتش أسجّلها\. بص على الدفعات هنا/);
});
run('Supplier payment: «المدفوعات» sends the robot too, asks about the same one, and keeps «بإيدي»',async({page})=>{
 await setup(page);await page.evaluate(()=>window.AskerApp.showTab('pay'));await page.waitForSelector('#pyNew');
 const fill=async()=>{await page.click('#pyNew');await page.fill('#pyVQ','تجربة');await page.click('[data-py-party="50"]');await page.click('[data-py-account="4"]');await page.fill('#pyAmount','300');await page.click('[data-py-step="confirm"]')};
 await fill();assert.deepEqual(await page.$$eval('[data-py-save]',(b)=>b.map((x)=>x.dataset.pySave)),['robot','later','approve']);await shot(page,'vp_pay_confirm_phone');
 await page.click('[data-py-save="robot"]');await has(page,'#pyMain [data-py-order]',/الروبوت هياخدها في أقل من دقيقة/);let c=(await calls(page))[0];assert.deepEqual([c.p_approve,c.p_robot,c.p_again],[true,true,false]);
 await robot(page,{robot:'stopped',robot_code:'screen',robot_why:'سبب تجربة'});await has(page,'#pyMain [data-py-order]',/وقف قبل الحفظ.*سبب تجربة.*جرّب تاني/);await shot(page,'vp_pay_stop_phone');
 await fill();await page.click('[data-py-save="approve"]');await has(page,'#pyForm',/فيه دفعة زيها النهارده 2:05 م/);assert.equal(await page.evaluate(()=>window.__tables.ar_pay_orders.length),1);
 await page.click('[data-py-save="approve"]');await page.waitForFunction(()=>window.__tables.ar_pay_orders.length===2);c=(await calls(page)).pop();assert.deepEqual([c.p_approve,c.p_robot,c.p_again],[true,false,true]);
 await has(page,'#pyMain [data-py-order="2"]',/اتوافق عليه: دخّله في فارمافلاي/);assert.equal(await page.$('#pyMain [data-py-order="2"] [data-py-act="robot"]'),null,'by hand: the robot is not sent after him');
 // an expense has the robot too, and can still be by hand (owner 2026-12-30)
 await page.click('#pyNew');await page.click('[data-py-kind="expense"]');await page.click('[data-py-party="5"]');await page.click('[data-py-account="4"]');await page.fill('#pyAmount','20');await page.click('[data-py-step="confirm"]');
 assert.deepEqual(await page.$$eval('[data-py-save]',(b)=>b.map((x)=>x.dataset.pySave)),['robot','later','approve']);await page.click('[data-py-save="approve"]');await page.waitForFunction(()=>window.__calls.length>=4);c=(await calls(page)).pop();assert.deepEqual([c.p_robot,c.p_again],[false,false]);
});
run('Supplier payment: another user does not see it',async({page})=>{
 await setup(page);await page.evaluate(()=>{window.AskerVendorPay.hide();window.AskerStaff.isStaff=()=>true;window.AskerVendorPay.show({id:50,balance:1})});assert.ok(await page.$eval('#veStPay',(e)=>e.classList.contains('hidden')&&!e.innerHTML));
});
