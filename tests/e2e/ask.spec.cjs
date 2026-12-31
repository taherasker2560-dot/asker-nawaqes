// «🔎 اسأل السيستم» (owner 2026-12-21, «ا» on the mockup): the home's button opens a question box; his sentence goes to the function asker-adam (the fake answers here: no
// Gemini and no server are ever called), the answer shows with its table, its source and the time of the data, and a button to the page it came from; a question for the laptop
// waits and comes back into the same conversation; an error shows its own words; the computer's face has it in the side list (Alt+7); English; a staff member does not reach it.
const {run,assert}=require('./harness.cjs');
const flat=(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()};
const txt=(page,sel)=>page.$eval(sel,(x,f)=>new Function('x','return ('+f+')(x)')(x),flat.toString());
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png',fullPage:true})};
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
// the fake function: records every call, answers by what he wrote (made-up data)
const fakeFn=(page)=>page.evaluate(()=>{
 window.__ask=[];
 window.__fakeInvokes={'asker-adam':async(body)=>{
  window.__ask.push(JSON.parse(JSON.stringify(body)));
  if(body.action==='poll'&&window.__steps&&window.__steps.length)return {data:{ok:true,status:'working',text:'',notes:window.__steps.shift(),laptop_ok:true},error:null};
  if(body.action==='poll')return {data:{ok:true,status:'done',text:'الربح قل لإن الخصومات زادت.',source:'من بيانات تجريبية',open_tab:'sales',table:{head:['اليوم','الربح'],rows:[['السبت','100'],['الأحد','80']]},laptop_ok:true},error:null};
  if(/^ليه\s/.test(body.text))return {data:{ok:true,text:'السؤال ده محتاج تفكير أكتر، بعتّه للاب وهيرد هنا.',handoff:true,id:5,laptop_ok:true,tool:'analysis'},error:null};
  if(/ممنوع/.test(body.text))return {data:null,error:{message:'Edge Function returned a non-2xx status code',context:{json:async()=>({message:'ده لصاحب الصيدلية بس.'})}}};
  if(/فلوس/.test(body.text))return {data:{ok:true,text:'عليهم فلوس 3 عميل، إجمالي 1 750 جنيه. الأكبر: عميل أ، عميل ب.',source:'من حسابات العملاء',asof:'2025-01-05 09:40:00',open_tab:'customers',table:{head:['العميل','عليه'],rows:[['عميل أ','1 000'],['عميل ب','500']]},tool:'top_balances'},error:null};
  return {data:{ok:true,text:'أكتر 3 أصناف مبيعًا آخر 30 يوم: صنف نموذجي أ، صنف نموذجي ب.',source:'من سطور فواتير البيع',asof:'2025-01-05 09:40:00',ctx:{item:{id:1,name:'صنف نموذجي أ'}},table:{head:['الصنف','العلب','القيمة'],rows:[['صنف نموذجي أ','180','9 000'],['صنف نموذجي ب','150','7 500'],['صنف نموذجي ج','120','6 000']]},tool:'top_sellers'},error:null};
 }};
});
const asked=(page)=>page.evaluate(()=>window.__ask);

run('Ask the system: the home button opens the box; a question gets its table, its source and the time of the data; the thread goes with the next question; the phone',async({page})=>{
 await fakeFn(page);
 await page.click('[data-group="home"]');await page.waitForSelector('.ak-entry');
 assert.equal(await txt(page,'.ak-entry'),'🔎 اسأل السيستم اكتب سؤالك زي ما بتكلمني');
 await page.click('.ak-entry');await page.waitForSelector('#askPanel:not(.hidden)');
 await page.waitForFunction(()=>document.querySelector('.brand p').textContent.trim()==='الرئيسية · اسأل السيستم');
 assert.deepEqual(await page.$$eval('#akChips .ak-chip',(b)=>b.map((x)=>x.textContent)),['أكتر الأصناف مبيعًا الشهر ده','العملاء اللي عليهم فلوس','صلاحيات قربت','مبيعات النهارده']);
 assert.match(await txt(page,'#akChat'),/اسألني عن أي حاجة في الصيدلية/);
 assert.ok(await page.isVisible('#akMic .vo-mic'),'the 🎤 is there for dictating');
 assert.ok(await page.isHidden('#akClear'),'no «new conversation» before a question');
 // the first question
 await page.fill('#akInput','أكتر الأصناف مبيعا الشهر ده');
 await page.click('#akSend');
 await page.waitForSelector('#akChat .ak-tbl');
 assert.equal(await txt(page,'#akChat .ak-me'),'أكتر الأصناف مبيعا الشهر ده');
 assert.match(await txt(page,'#akChat .ak-sys:last-child .ak-text'),/أكتر 3 أصناف مبيعًا آخر 30 يوم/);
 assert.deepEqual(await page.$$eval('#akChat .ak-tbl tbody tr',(r)=>r.map((x)=>[...x.cells].map((c)=>c.textContent.trim()))),[['صنف نموذجي أ','180','9 000'],['صنف نموذجي ب','150','7 500'],['صنف نموذجي ج','120','6 000']]);
 assert.equal(await txt(page,'#akChat .ak-src'),'من سطور فواتير البيع · اتحدثت 5/1 09:40','where the answer comes from, and how old the data is');
 assert.equal(await page.inputValue('#akInput'),'','the box is emptied once the question is sent');
 assert.ok(await page.isVisible('#akClear'));
 const first=(await asked(page))[0],{cid,...sent}=first;
 assert.match(cid,/^[a-z0-9]{6,32}$/);
 assert.deepEqual(sent,{text:'أكتر الأصناف مبيعا الشهر ده',history:[],ctx:null});
 // the second question carries the thread and what the first answer asked to remember
 await page.click('#akChips [data-ak-q="العملاء اللي عليهم فلوس"]');
 await page.waitForFunction(()=>document.querySelectorAll('#akChat .ak-tbl').length===2);
 const second=(await asked(page))[1];
 assert.equal(second.text,'العملاء اللي عليهم فلوس');
 assert.deepEqual(second.history.map((h)=>h.who),['me','adam']);
 assert.equal(second.cid,cid,'the same chat');
 assert.match(second.history[1].text,/أكتر 3 أصناف/);
 assert.deepEqual(second.ctx,{item:{id:1,name:'صنف نموذجي أ'}});
 // the answer's button opens the page it came from
 await page.click('#akChat [data-ak-tab="customers"]');
 await page.waitForSelector('#customersPanel:not(.hidden)');
 assert.ok(await page.isHidden('#askPanel'));
 assert.ok(await fits(page),'fits the phone');
 // coming back: the conversation is still there; «new conversation» clears it
 await page.evaluate(()=>window.AskerApp.showTab('ask'));await page.waitForSelector('#askPanel:not(.hidden) #akChat .ak-tbl');
 assert.equal(await page.$$eval('#akChat .ak-me',(x)=>x.length),2);
 await shot(page,'ask-phone');
 await page.click('#akClear');
 assert.equal(await page.$$eval('#akChat .ak-me',(x)=>x.length),0);
 assert.match(await txt(page,'#akChat'),/اسألني عن أي حاجة/);
 await page.fill('#akInput','مبيعات النهارده');await page.click('#akSend');await page.waitForSelector('#akChat .ak-tbl');
 assert.notEqual((await asked(page)).at(-1).cid,cid,'a new conversation has its own id');
 await page.click('#akClear');
 // «‹ رجوع» goes home
 await page.click('#askPanel [data-ak="back"]');await page.waitForSelector('#homePanel:not(.hidden)');
});

// his words 2026-12-21 «مربع الكتابه و المايك تحت خالص و مش عارف اوصلهم»: they sat behind the phone's bottom bars
const reach=(page)=>page.evaluate(()=>{const f=document.getElementById('akForm').getBoundingClientRect(),bars=[...document.querySelectorAll('.bottomnav,#spareBar')].map(e=>({e:e.id||e.className,r:e.getBoundingClientRect()})).filter(b=>b.r.height>0&&b.r.left<f.right&&b.r.right>f.left);return {under:bars.map(b=>b.e+'@'+Math.round(b.r.top)).join(),top:Math.round(f.top),bottom:Math.round(f.bottom),free:Math.round(Math.min(innerHeight,...bars.map(b=>b.r.top)))}});
run('Ask the system: the typing row and the 🎤 are in reach without scrolling, on a long phone, a short one and the computer',async({page})=>{
 await fakeFn(page);
 for(const [w,h] of [[375,812],[360,600],[360,430],[1366,690]]){
  await page.setViewportSize({width:w,height:h});await page.evaluate(()=>{window.AskerApp.showTab('home');window.scrollTo(0,0);window.AskerApp.showTab('ask')});
  await page.waitForSelector('#askPanel:not(.hidden)');await page.waitForTimeout(250);
  let r=await reach(page);assert.ok(r.top>0&&r.bottom<=r.free,w+'x'+h+' on opening: '+JSON.stringify(r));
  await page.fill('#akInput','أكتر الأصناف مبيعا الشهر ده');await page.click('#akSend');await page.waitForSelector('#akChat .ak-tbl');await page.waitForTimeout(150);
  r=await reach(page);assert.ok(r.top>0&&r.bottom<=r.free,w+'x'+h+' with an answer: '+JSON.stringify(r));if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/reach-'+w+'x'+h+'.png'});
  assert.equal(await page.$eval('#akChat',(x)=>x.style.height!==''),w<1000,w+'x'+h+': only the phone is resized');
  await page.click('#akClear');
 }
});
run('Ask the system: a question for the laptop waits and the answer comes back in the same conversation; an error says why; nothing is sent empty',async({page})=>{
 await fakeFn(page);
 await page.evaluate(()=>window.AskerApp.showTab('ask'));await page.waitForSelector('#askPanel:not(.hidden)');
 await page.click('#akSend');
 assert.deepEqual(await asked(page),[],'an empty box sends nothing');
 await page.fill('#akInput','ليه الربح قل الشهر ده');await page.press('#akInput','Enter');
 await page.waitForFunction(()=>/بدوّر في الداتا/.test(document.getElementById('akChat').textContent));
 assert.ok(await page.isDisabled('#akSend'),'one question at a time');
 await page.waitForFunction(()=>/الربح قل لإن الخصومات زادت\./.test(document.getElementById('akChat').textContent),null,{timeout:15000});
 assert.deepEqual((await asked(page)).map((c)=>c.action||c.text),['ليه الربح قل الشهر ده','poll']);
 assert.equal((await asked(page))[1].id,5);
 assert.equal((await asked(page))[1].cid,(await asked(page))[0].cid,'the answer is asked for in the same chat');
 assert.equal(await page.$$eval('#akChat .ak-tbl tbody tr',(r)=>r.length),2,'the table comes with the laptop\'s answer');
 assert.equal(await txt(page,'#akChat .ak-src'),'من بيانات تجريبية');
 assert.ok(await page.isVisible('#akChat [data-ak-tab="sales"]'));
 assert.ok(await page.isEnabled('#akSend'),'free again');
 await shot(page,'ask-phone-laptop');
 // the function refuses: its own words are shown, in the conversation
 await page.fill('#akInput','ممنوع');await page.click('#akSend');
 await page.waitForSelector('#akChat .ak-bad');
 assert.equal(await txt(page,'#akChat .ak-bad'),'السؤال ما وصلش: ده لصاحب الصيدلية بس.');
 assert.ok(await page.isEnabled('#akSend'));
});

run('Ask the system: while he waits it says what it is doing, line after line, and the answer takes their place; phone and computer',async({page})=>{
 await fakeFn(page);
 await page.evaluate(()=>{const a=['بدوّر في كلام امبارح'],b=['بدوّر في كلام امبارح','بحدّث الأرصدة'];window.__steps=[a,a,b,b,b];window.AskerApp.showTab('ask')});await page.waitForSelector('#askPanel:not(.hidden)');
 await page.fill('#akInput','ليه الربح قل الشهر ده');await page.press('#akInput','Enter');
 await page.waitForFunction(()=>document.querySelectorAll('#akChat .ak-step').length===2,null,{timeout:20000});
 assert.deepEqual(await page.$$eval('#akChat .ak-step',(x)=>x.map((y)=>[y.textContent.trim(),y.classList.contains('ak-now')])),[['بدوّر في كلام امبارح',false],['بحدّث الأرصدة',true]]);
 assert.equal(await page.$$eval('#akChat .ak-sys',(x)=>x.length>0&&document.querySelectorAll('#akChat .ak-work').length),1,'one bubble, not one for each line');
 assert.ok(await fits(page));await shot(page,'ask-steps-phone');
 await page.setViewportSize({width:1366,height:768});await shot(page,'ask-steps-wide');
 await page.waitForFunction(()=>/الربح قل لإن الخصومات زادت\./.test(document.getElementById('akChat').textContent),null,{timeout:20000});
 assert.equal(await page.$('#akChat .ak-work'),null,'the lines leave when the answer comes');
});
run('Ask the system: the computer\'s face has it in the side list (Alt+7); the computer\'s width; a staff member does not reach it',async({page,base})=>{
 await fakeFn(page);
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForFunction(()=>window.__tables&&/\d/.test(document.getElementById('shStats')?.textContent||''));
 await page.waitForSelector('html.desk-in #deskSide .dk-ask');
 await fakeFn(page);
 assert.equal(await txt(page,'#deskSide .dk-ask'),'اسأل السيستم Alt+7');
 await page.click('#deskSide .dk-ask');await page.waitForSelector('#askPanel:not(.hidden)');
 assert.ok(await page.$eval('#deskSide .dk-ask',(x)=>x.classList.contains('on')),'lit while the box is open');
 await page.fill('#akInput','العملاء اللي عليهم فلوس');await page.press('#akInput','Enter');
 await page.waitForSelector('#akChat .ak-tbl');
 assert.ok(await fits(page),'fits the computer');
 await shot(page,'ask-desk');
 await page.evaluate(()=>window.AskerApp.showTab('home'));await page.waitForSelector('#homePanel:not(.hidden)');
 await page.keyboard.press('Alt+Digit7');await page.waitForSelector('#askPanel:not(.hidden)');
 // a staff member's tab is turned into «home», and the side item is gone
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true;window.AskerStaff.fixTab=(t)=>window.AskerStaffLib.fixTab(t,[]);window.AskerApp.showTab('ask')});
 assert.equal(await page.$eval('#askPanel',(x)=>x.classList.contains('hidden')),true);
});

run('Ask the system: English shows no Arabic of the page\'s own',async({page})=>{
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.reload();await page.waitForFunction(()=>window.__tables);
 await page.evaluate(()=>window.AskerApp.showTab('ask'));await page.waitForSelector('#askPanel:not(.hidden)');
 const stripped=()=>{const c=document.getElementById('askPanel').cloneNode(true);c.querySelectorAll('.notr').forEach((n)=>n.remove());return c.textContent+' '+[...c.querySelectorAll('[placeholder],[aria-label]')].map((e)=>(e.getAttribute('placeholder')||'')+' '+(e.getAttribute('aria-label')||'')).join(' ')};
 await page.waitForFunction(`!/[\\u0600-\\u06FF]/.test((${stripped.toString()})())`);
 assert.match(await txt(page,'#askPanel'),/Ask the system.*Ask me anything about the pharmacy/);
 assert.match(await page.getAttribute('#akInput','placeholder'),/Write your question the way you talk/);
});
