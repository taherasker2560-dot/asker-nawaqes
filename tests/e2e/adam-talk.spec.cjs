// «كلّمني» inside «آدم» (owner 2027-01-02, in the chat: «قوله يحدث ادم قبل ما اوصله عالموبايل باللى طلبناه»): Adam's app on his phone keeps this page open out of sight and puts
// window.AdamHost in it. The app is the ear and the voice, the page is the conversation: the same brain, memory and cards (ar/ask-talk.js). The app here is a made-up one: it writes
// down what it is told to say and hears what the test tells it. The fake function answers: no brain and no server are ever called. Made-up names and amounts only: the repository is public.
const {run,assert,seed,says,writes,rowsOf,shot,fits}=require('./ask-ops-kit.cjs');
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const app=(page)=>page.addInitScript(()=>{
 const H=window.__app={said:[],shown:[],states:[],ready:[],opened:[],over:0,hush:0,ear:null,cur:0,ms:40};
 window.AdamHost={
  say(n,t){H.said.push(t);H.cur=n;if(H.ear)H.both=true;if(H.ms>=0)setTimeout(()=>{if(H.cur===n){H.cur=0;window.AskerAskTalk.host('said',n,true)}},H.ms)},
  hush(){H.hush++;H.cur=0},listen(n,k){H.ear={n,k}},deaf(){H.ear=null},
  show(t){H.shown.push(t)},state(p){H.states.push(p)},ready(s){H.ready.push(s)},open(c){H.opened.push(c)},over(){H.over++}};
});
const open=async(page,base)=>{await app(page);await page.goto(base+'asker-nawaqes-arabic.html');await page.waitForFunction(()=>window.__app&&window.__app.ready.includes('ask'),null,{timeout:20000});await seed(page);
 await page.evaluate(()=>{window.__next={text:'رد تجريبي.'};window.__hold=false;
  window.__fakeInvokes['asker-adam']=async(b)=>{window.__ask.push(JSON.parse(JSON.stringify(b)));if(b.action==='poll'){while(window.__hold)await new Promise((r)=>setTimeout(r,50));return {data:{ok:true,status:'done',...window.__next},error:null}}return {data:{ok:true,text:'',handoff:true,id:5,laptop_ok:true},error:null}}})};
const call=(page,text)=>page.evaluate((t)=>window.AskerAskTalk.host('start',t),text||'');
const ear=async(page,kind)=>{await page.waitForFunction((k)=>window.__app.ear&&(!k||window.__app.ear.k===k),kind||'',{timeout:15000});return page.evaluate(()=>window.__app.ear)};
const say=async(page,text,kind)=>{const e=await ear(page,kind);await page.evaluate(([n,t])=>{window.__app.ear=null;window.AskerAskTalk.host('heard',n,t)},[e.n,text])};
const answer=(page,n)=>page.evaluate((x)=>{window.__next=x},n);
const said=(page)=>page.evaluate(()=>window.__app.said.join(' ').replace(/\s+/g,' '));
const reset=(page)=>page.evaluate(()=>{window.__app.said.length=0});
const heardAll=(page,re)=>page.waitForFunction((r)=>new RegExp(r).test(window.__app.said.join(' ').replace(/\s+/g,' ')),re.source,{timeout:15000});
const asked=(page)=>page.evaluate(()=>window.__ask.filter((b)=>b.text));
const last=(page)=>page.$$eval('#akChat .ak-op',(x)=>`#akChat .ak-op[data-op="${x[x.length-1].dataset.op}"]`);
const pay=(a)=>({text:'راجع الكارت.',op:{kind:'payment',customers:[101],amount:a}});
const clean=async(page)=>assert.equal(await page.evaluate(()=>!!window.__app.both),false,'it never talks while the ear waits for him');

run('Adam: the page inside the app reads none of the system\'s lists and shows only the conversation',async({page,base})=>{
 await open(page,base);await page.waitForTimeout(4500);
 const r=await page.evaluate(()=>[...new Set(window.__reads.map((x)=>x.table))]);console.log('reads inside Adam: '+r.join(', '));
 for(const t of ['ar_shortages','ar_names','ar_suppliers','ar_orders','ar_inbox','ar_sync_log','ar_stock','ar_store_items'])assert.ok(!r.includes(t),t+' is not read');
 assert.ok(await page.isVisible('#askPanel'));for(const s of ['.bottomnav','#spareBar','.topsearch','#dataAge','#askPanel [data-ak="back"]'])assert.equal(await page.isVisible(s),false,s);
 assert.ok(await page.isVisible('#akForm'),'he can write here too');assert.ok(await fits(page));await shot(page,'adam-page');
},{home:true});

run('Adam: called with a question, it is answered with its own sentence, he goes on talking, and the whole answer is on the phone\'s screen',async({page,base})=>{
 await open(page,base);
 await answer(page,{text:'عميل تجربة عليه 800 ج.',say:'عميل تجربة عليه 800 جنيه.',open_tab:'customers'});await call(page,'حساب عميل تجربة كام');
 await heardAll(page,/عليه 800 جنيه/);assert.equal((await ear(page,'hear')).k,'hear');assert.doesNotMatch(await said(page),/اتفضّل/,'he was already talking');
 let a=await asked(page);assert.equal(a.length,1);assert.equal(a[0].voice,true);assert.deepEqual(await page.evaluate(()=>window.__app.shown),['عميل تجربة عليه 800 ج.']);
 // a page opens in the system's own app, not in this one
 await page.click('#akChat [data-ak-tab]');assert.deepEqual(await page.evaluate(()=>window.__app.opened),['go:customers']);assert.ok(await page.isVisible('#askPanel'));
 // what Adam answered by himself belongs to the conversation, once
 await page.evaluate(()=>window.AskerAskTalk.host('aside','صنف تجربة بكام','صنف تجربة بتسعين جنيه'));assert.match(await page.textContent('#akChat'),/بتسعين جنيه/);
 await answer(page,{text:'من مورد تجربة.',say:'من مورد تجربة.'});await say(page,'واشترينا منين');await heardAll(page,/من مورد تجربة/);
 await say(page,'شكرا على السؤال');await page.waitForFunction(()=>window.__ask.filter((b)=>b.text).length===3);
 a=await asked(page);assert.equal(a[1].before,'صنف تجربة بكام ← صنف تجربة بتسعين جنيه');assert.equal('before' in a[2],false);assert.equal(new Set(a.map((x)=>x.cid)).size,1);
 // a word that is late, or twice, is nobody's
 const e=await ear(page,'hear');await page.evaluate((n)=>{window.AskerAskTalk.host('heard',n-1,'كلام قديم')},e.n);await wait(200);assert.equal((await asked(page)).length,3);
 // «خلاص»: it is over, and the app is told once
 await say(page,'خلاص شكرا');await page.waitForFunction(()=>window.__app.over===1);assert.equal(await page.evaluate(()=>window.AskerAskTalk.on()),false);
 // called again a little later, in a page opened anew: the brain is given the same conversation
 await page.reload();await page.waitForFunction(()=>window.__app&&window.__app.ready.includes('ask'));assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('asker-adam-chat')).cid),a[0].cid);
 await clean(page);
},{home:true});

run('Adam: an operation is read whole, only «أيوه» does it, once; cut in the middle it is read again; «وقف» leaves it, and «آدم، أيوه» later only reads it again',async({page,base})=>{
 await open(page,base);await page.evaluate(()=>{window.__fakeWrites.length=0});
 await answer(page,pay(300));await call(page,'سجل دفعة 300 من عميل تجربة');await heardAll(page,/دفعة 300 جنيه من عميل تجربة أ.*أنفّذ؟/);
 await reset(page);await say(page,'تمام','yes');await heardAll(page,/قول أيوه صريحة/);await ear(page,'yes');assert.deepEqual(await writes(page),[]);
 await say(page,'أيوه','yes');await heardAll(page,/طلبك وصل للروبوت/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);
 // he talks over Adam while the card is read: an «أيوه» is not to what he did not hear
 await reset(page);await page.evaluate(()=>{window.__app.ms=-1});await answer(page,pay(400));await say(page,'ودفعة 400','hear');await heardAll(page,/دفعة 400 جنيه/);
 await page.evaluate(()=>window.AskerAskTalk.host('cut'));await ear(page);await page.evaluate(()=>{window.__app.ms=40});await reset(page);await say(page,'أيوه');
 await heardAll(page,/دفعة 400 جنيه.*أنفّذ؟/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);await ear(page,'yes');
 // «وقف»
 const n=await page.evaluate(()=>window.__app.said.length);await page.evaluate(()=>window.AskerAskTalk.host('stop'));await page.waitForFunction(()=>window.__app.over===1);await wait(300);
 assert.equal(await page.evaluate(()=>window.__app.said.length),n,'not a word after «وقف»');assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);assert.ok(await page.isVisible(await last(page)+' [data-op-go]'),'the card waits on the screen');
 await reset(page);await call(page,'أيوه');await heardAll(page,/دفعة 400 جنيه.*أنفّذ؟/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);assert.equal((await asked(page)).length,2,'it is not a question for the brain');
 await say(page,'أيوه','yes');await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===2);assert.deepEqual((await rowsOf(page,'ar_temp_sales')).map((x)=>x.paid),[300,400]);
 // the voice did not come out (no net, no engine): the same, it is not a yes
 await answer(page,pay(500));await page.evaluate(()=>{const h=window.AdamHost,o=h.say;window.__mute=true;h.say=(n,t)=>{if(!window.__mute)return o(n,t);window.__app.said.push(t);setTimeout(()=>window.AskerAskTalk.host('said',n,false),30)}});
 await say(page,'ودفعة 500','hear');await ear(page,'yes');await page.evaluate(()=>{window.__mute=false});await reset(page);await say(page,'أيوه','yes');await heardAll(page,/دفعة 500 جنيه.*أنفّذ؟/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,2);
 await say(page,'لا','yes');await heardAll(page,/سبتها/);assert.match(await says(page,await last(page)),/اتسابت/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,2);
 await clean(page);
},{home:true});

run('Adam: two silences end it and a waiting card is said; «وقف» while the brain works = the answer comes to the screen only; a second call meanwhile is asked right after',async({page,base})=>{
 await open(page,base);
 await answer(page,pay(300));await call(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);await reset(page);await say(page,'','yes');await heardAll(page,/لسه مستني ردك/);await say(page,'','yes');
 await heardAll(page,/العملية لسه على الشاشة من غير تنفيذ/);await page.waitForFunction(()=>window.__app.over===1);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);
 // quiet is asked for while it thinks
 await page.evaluate(()=>{window.__hold=true;window.__app.shown.length=0});await reset(page);await answer(page,{text:'رد متأخر.',say:'رد متأخر.'});await call(page,'سؤال تقيل');await page.waitForFunction(()=>window.__ask.some((b)=>b.action==='poll'));
 await page.evaluate(()=>window.AskerAskTalk.host('stop'));await page.waitForFunction(()=>window.__app.over===2);
 // called again before that answer came
 await call(page,'سؤال تاني');await wait(300);assert.equal((await asked(page)).length,2);await page.evaluate(()=>{window.__hold=false});
 await page.waitForFunction(()=>window.__ask.filter((b)=>b.text).length===3);await ear(page,'hear');
 assert.deepEqual((await asked(page)).map((b)=>b.text),['دفعة 300','سؤال تقيل','سؤال تاني']);assert.equal(await page.evaluate(()=>window.__app.shown.length),2,'both answers are on the screen');
 assert.equal((await said(page)).match(/رد متأخر/g).length,1,'only the one he waits for is said');
 await clean(page);
},{home:true});

run('Adam: what he says OVER the voice is never the yes to a card; a goodbye that is cut still ends; «وقف» after his yes: what became of it is on the screen',async({page,base})=>{
 await open(page,base);const paid=async()=>(await rowsOf(page,'ar_temp_sales')).map((x)=>x.paid);
 const over=async(text,kind)=>{const e=await ear(page,kind);await page.evaluate(([n,t])=>{window.__app.ear=null;window.AskerAskTalk.host('heard',n,t,true)},[e.n,text])};
 const hang=(ms)=>page.evaluate((m)=>{window.__app.ms=m},ms),cut=()=>page.evaluate(()=>window.AskerAskTalk.host('cut'));
 // «أيوه» over the sentence BEFORE the card: he is listened to first, and then the card is read whole; only the yes after it counts
 await hang(-1);await answer(page,{...pay(300),say:'دفعة لعميل تجربة.'});await call(page,'سجل دفعة 300');await heardAll(page,/دفعة لعميل تجربة/);await reset(page);await cut();await hang(40);
 await over('أيوه','hear');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await ear(page,'yes');assert.deepEqual(await paid(),[]);
 // said over the very end of the card and heard after it: read again
 await reset(page);await over('أيوه','yes');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await ear(page,'yes');assert.deepEqual(await paid(),[]);
 // another question while the card waits, and «أيوه» over its answer: that is not for the card
 await hang(-1);await answer(page,{text:'رد تاني.',say:'رد تاني.'});await reset(page);await say(page,'مبيعات امبارح كام','yes');await heardAll(page,/رد تاني/);await reset(page);await cut();await hang(40);
 await over('أيوه','hear');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await ear(page,'yes');assert.deepEqual(await paid(),[]);
 // he cut it and said nothing: the card is read
 await hang(-1);await reset(page);await say(page,'والنهارده','yes');await heardAll(page,/رد تاني/);await reset(page);await cut();await hang(40);await say(page,'','hear');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);
 await say(page,'أيوه','yes');await heardAll(page,/وصل للروبوت/);assert.deepEqual(await paid(),[300]);
 // what became of it is cut: it is on the phone's screen
 await answer(page,pay(350));await say(page,'ودفعة 350','hear');await ear(page,'yes');await hang(-1);await page.evaluate(()=>{window.__app.shown.length=0});await reset(page);await say(page,'أيوه','yes');await heardAll(page,/وصل للروبوت/);await cut();
 await page.waitForFunction(()=>window.__app.shown.some((t)=>/وصل للروبوت/.test(t)));await hang(40);
 // the goodbye is cut: it is over all the same, and the app is told
 await answer(page,pay(400));await say(page,'ودفعة 400','hear');await ear(page,'yes');await hang(-1);await reset(page);await say(page,'خلاص يا آدم','yes');await heardAll(page,/لسه على الشاشة من غير تنفيذ/);
 await cut();await page.waitForFunction(()=>window.__app.over===1);assert.deepEqual(await paid(),[300,350]);await hang(40);
 // «وقف» right after his yes: not a word, and the result is on the phone's screen; the app knew that something was being done
 await reset(page);await call(page,'أيوه');await ear(page,'yes');
 await page.evaluate(()=>{const c=window.AskerApp.client,o=c.from;c.from=(t)=>{const b=o.call(c,t);if(t==='ar_temp_sales')for(const w of ['insert','upsert']){const i=b[w];b[w]=(...v)=>{const r=i.apply(b,v),n=r.then.bind(r);r.then=(x,y)=>new Promise((k)=>setTimeout(k,1500)).then(()=>n(x,y));return r}}return b};window.__app.shown.length=0;window.__app.states.length=0});
 await reset(page);await say(page,'أيوه','yes');await page.waitForFunction(()=>window.__app.states.includes('do'));await page.evaluate(()=>window.AskerAskTalk.host('stop'));
 await page.waitForFunction(()=>window.__app.shown.some((t)=>/وصل للروبوت/.test(t)),null,{timeout:15000});assert.equal(await said(page),'');assert.deepEqual(await paid(),[300,350,400]);
 // words for a listening this page never asked for (it was opened again in between): the app is told
 assert.equal(await page.evaluate(()=>window.AskerAskTalk.host('heard',999999,'كلام')),false);
 await clean(page);
},{home:true});

run('Adam: signed out, the app is told and nothing is asked',async({page,base})=>{
 await app(page);await page.goto(base+'asker-nawaqes-arabic.html');
 await page.waitForFunction(()=>window.__app.ready.at(-1)==='ask');
 // the real server tells the page when the session is over
 await page.evaluate(async()=>{await window.AskerApp.client.auth.signOut();window.__fakeAuth('SIGNED_OUT')});
 await page.waitForFunction(()=>window.__app.ready.at(-1)==='login');assert.equal(await page.evaluate(()=>document.getElementById('loginCard').classList.contains('hidden')),false);
 // opened again while signed out
 await page.reload();await page.waitForFunction(()=>window.__app&&window.__app.ready.at(-1)==='login');assert.equal(await page.evaluate(()=>(window.__ask||[]).length),0);
},{home:true});
