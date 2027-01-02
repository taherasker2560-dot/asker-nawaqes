// «🗣️ كلّمني» inside «اسأل السيستم» (owner 2027-01-02, ar/ask-talk.js): he talks, the same conversation answers him aloud and listens again by itself; a card is read to him from the
// card itself and only «أيوه» does it. The microphone and the phone's voice here are made-up ones: the microphone hears what the test tells it, the voice writes down what it says.
// The fake function answers: no brain and no server are ever called. Made-up names and amounts only: the repository is public.
const {run,assert,SOON,boot,says,writes,rowsOf,shot,fits,lose,LATER}=require('./ask-ops-kit.cjs');
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const fakes=(page)=>page.evaluate(()=>{
 window.__recs=[];window.__said=[];window.__both=0;
 window.SpeechRecognition=window.webkitSpeechRecognition=class{
  constructor(){this.list=[];this.on=false}
  start(){this.on=true;window.__recs.push(this)}
  stop(){setTimeout(()=>this.end(),20)}
  abort(){this.on=false}
  end(){if(!this.on)return;this.on=false;if(this.onend)this.onend()}
  say(text,final){this.list=this.list.filter((x)=>x.isFinal).concat([Object.assign([{transcript:text}],{isFinal:!!final})]);if(this.onresult)this.onresult({results:this.list})}
 };
 window.__ear=()=>window.__recs[window.__recs.length-1];
 window.__hears=()=>window.__recs.some((r)=>r.on);
 window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
 const voice={speaking:false,cur:null,ms:60,getVoices:()=>[{lang:'ar-EG',name:'x'}],
  speak(u){if(window.__hears())window.__both++;window.__said.push(u.text);voice.speaking=true;voice.cur=u;voice.t=setTimeout(()=>{voice.speaking=false;voice.cur=null;if(u.onend)u.onend()},voice.ms)},
  cancel(){if(!voice.cur)return;clearTimeout(voice.t);const u=voice.cur;voice.speaking=false;voice.cur=null;if(u.onerror)u.onerror({error:'canceled'})}};
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:voice});
 // the function answers with what the test left for it: text, the sentence to hear, a proposal
 window.__next={text:'رد تجريبي.'};
 window.__fakeInvokes['asker-adam']=async(b)=>{window.__ask.push(JSON.parse(JSON.stringify(b)));if(b.action==='poll'){const n=window.__next;if(n.fail)throw new Error('x');return {data:{ok:true,status:'done',...n},error:null}}return {data:{ok:true,text:'',handoff:true,id:5,laptop_ok:true},error:null}};
});
const open=async(page)=>{await boot(page);await fakes(page);await page.click('#akTalk');await listening(page)};
const phase=(page)=>page.$eval('#akTalkBar',(b)=>b.hidden?'':b.dataset.phase);
const listening=(page,ms)=>page.waitForFunction(()=>window.__hears()&&['hear','yes','pick'].includes(document.getElementById('akTalkBar').dataset.phase),null,{timeout:ms||15000});
const quiet=(page,ms)=>page.waitForFunction(()=>!window.__hears(),null,{timeout:ms||6000});
// he says it, and it is over at once («تمام» ends the dictation and is not written) or after his silence
const say=async(page,text,slow)=>{await listening(page);await page.evaluate(([t,s])=>{const e=window.__ear();e.say(t,true);if(!s&&!/^(أيوه|لا|تمام)/.test(t))e.say('تمام',true)},[text,slow]);await quiet(page)};
const answer=(page,n)=>page.evaluate((x)=>{window.__next=x},n);
const said=(page)=>page.evaluate(()=>window.__said.join(' ').replace(/\s+/g,' '));
const reset=(page)=>page.evaluate(()=>{window.__said.length=0});
const asked=(page)=>page.evaluate(()=>window.__ask.filter((b)=>b.text).map((b)=>b.text));
const heardAll=(page,re)=>page.waitForFunction((r)=>new RegExp(r).test(window.__said.join(' ').replace(/\s+/g,' ')),re.source,{timeout:15000});
const last=(page)=>page.$$eval('#akChat .ak-op',(x)=>`#akChat .ak-op[data-op="${x[x.length-1].dataset.op}"]`);
const clean=async(page)=>assert.equal(await page.evaluate(()=>window.__both),0,'it never talks while the microphone is open');

run('Talk: he speaks, the answer is heard, it listens again by itself; the typed chat stays silent',async({page})=>{
 await boot(page);await fakes(page);
 // typed: as before, nothing aloud
 await answer(page,{text:'رد مكتوب.',say:'جملة'});await page.fill('#akInput','سؤال مكتوب');await page.click('#akSend');await page.waitForFunction(()=>/رد مكتوب/.test(document.getElementById('akChat').textContent));
 assert.equal(await said(page),'');assert.equal(await page.evaluate(()=>'voice' in window.__ask[0]),false);assert.ok(await page.isVisible('#akTalk'));assert.ok(await fits(page));await shot(page,'talk-button-phone');
 await page.click('#akTalk');await listening(page);assert.match(await said(page),/اتفضّل/);assert.equal(await phase(page),'hear');
 assert.equal(await page.isVisible('#akForm'),false);assert.equal(await page.isVisible('#akTalk'),false);assert.ok(await fits(page));await shot(page,'talk-hear-phone');
 // his words on the bar while he speaks; his silence sends them
 await page.evaluate(()=>window.__ear().say('حساب عميل تجربة',false));assert.match(await page.textContent('#akTalkS'),/حساب عميل تجربة/);
 await answer(page,{text:'عميل تجربة عليه 800 ج.',say:'عميل تجربة عليه 800 جنيه.',table:{head:['x'],rows:[['1']]}});
 const t0=Date.now();await say(page,'حساب عميل تجربة كام',true);assert.ok(Date.now()-t0>1800,'he may think for a moment');
 await heardAll(page,/عليه 800 جنيه/);await listening(page);
 assert.deepEqual(await asked(page),['سؤال مكتوب','حساب عميل تجربة كام']);assert.equal(await page.evaluate(()=>window.__ask.filter((b)=>b.text)[1].voice),true,'the brain is told that he talks');
 assert.match(await page.textContent('#akChat'),/عميل تجربة عليه 800 ج\./,'the same conversation');
 // an answer with no sentence of its own: its figures are not read
 await reset(page);await answer(page,{text:'الربح 5,400 ج.'});await say(page,'والربح');await heardAll(page,/الإجابة على الشاشة/);assert.doesNotMatch(await said(page),/5/);
 // no answer
 await reset(page);await answer(page,{status:'error',text:''});await say(page,'سؤال');await heardAll(page,/السؤال ما وصلش/);await listening(page);
 // closed: silent, and the writing row is back
 await page.click('#akTalkOff');assert.equal(await phase(page),'');assert.ok(await page.isVisible('#akForm'));assert.equal(await page.evaluate(()=>window.__hears()),false);assert.equal(await page.$eval('#akInput',(t)=>t.readOnly||t.disabled),false);
 await page.fill('#akInput','بالكتابة');assert.equal(await page.inputValue('#akInput'),'بالكتابة');
 await clean(page);
});

run('Talk: a payment is read to him whole; «تمام» does not do it, «أيوه» does it once, and he hears what happened',async({page})=>{
 await open(page);await page.evaluate(()=>{window.__fakeWrites.length=0});
 await answer(page,{text:'راجع الكارت.',op:{kind:'payment',customers:[101],amount:300,box:'insta'}});await say(page,'ادفعلي 300 من حساب عميل تجربة لانستا');
 await heardAll(page,/دفعة 300 جنيه من عميل تجربة أ، على انستا\. أنفّذ؟/);await listening(page);assert.equal(await phase(page),'yes');
 assert.doesNotMatch(await said(page),/800|500/,'his balance is on the screen, not in the air');
 assert.match(await page.textContent('#akChat .ak-loud'),/🔊 دفعة 300 جنيه/);assert.ok(await fits(page));await shot(page,'talk-ask-phone');
 // a word of agreement that people say all day is asked again
 await reset(page);await say(page,'تمام');await heardAll(page,/قول «?أيوه»? صريحة/);await listening(page);assert.deepEqual(await writes(page),[]);assert.equal((await asked(page)).length,1,'it is not sent as a question');
 await reset(page);const t0=Date.now();await say(page,'أيوه',true);assert.ok(Date.now()-t0<2600,'a whole «أيوه» does not wait for the long silence');
 await heardAll(page,/طلبك وصل للروبوت/);await listening(page);assert.equal(await phase(page),'hear');
 const t=await rowsOf(page,'ar_temp_sales');assert.equal(t.length,1);assert.deepEqual([t[0].kind,t[0].customer_id,t[0].paid,t[0].pay_box],['payment',101,300,11]);assert.ok(t[0].robot_ask_at);
 assert.ok(await page.$eval('#akChat .ak-loud',(p)=>p.hidden));
 // «أيوه» now is only a word: nothing is done again
 await answer(page,{text:'تحت أمرك.'});await say(page,'أيوه',true);await page.waitForFunction(()=>window.__ask.filter((b)=>b.text).length===2);await listening(page);assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);
 await clean(page);
});

run('Talk: «لا» leaves it; «لا، خليها ٤٠٠» drops it and asks for another; a new one takes the place of the old; a card changed by hand is read again before anything is done',async({page})=>{
 await open(page);const pay=(a)=>({text:'راجع الكارت.',op:{kind:'payment',customers:[101],amount:a}});
 await answer(page,pay(300));await say(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);const c1=await last(page);await listening(page);
 await reset(page);await say(page,'لا',true);await heardAll(page,/سبتها، ومفيش حاجة اتنفذت/);assert.match(await says(page,c1),/اتسابت/);
 await reset(page);await say(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);const c2=await last(page);await listening(page);
 await answer(page,pay(400));await reset(page);await say(page,'لا خليها 400',true);await heardAll(page,/دفعة 400 جنيه/);assert.match(await says(page,c2),/اتسابت/);
 assert.deepEqual((await asked(page)).slice(-1),['لا خليها 400']);
 // a change without «لا»: the old card gives its place to the new one
 const c3=await last(page);await listening(page);await answer(page,pay(450));await reset(page);await say(page,'خليها 450');await heardAll(page,/دي بدل اللي قبلها.*دفعة 450 جنيه/);assert.match(await says(page,c3),/اتسابت/);await listening(page);
 // he changes the amount with his hand: the microphone stops; «أيوه» never does an amount he did not hear
 const c4=await last(page);await page.click(c4+' [data-op-f="amount"]');assert.equal(await phase(page),'pause');assert.equal(await page.evaluate(()=>window.__hears()),false);
 await page.keyboard.press('Control+A');await page.keyboard.type('500');await page.evaluate(()=>document.activeElement.blur());await page.waitForSelector('#askPanel:not(.ak-typing)');
 await reset(page);await page.click('#akTalkMic');await heardAll(page,/دفعة 500 جنيه.*أنفّذ؟/);await listening(page);
 await page.evaluate(()=>{const i=document.querySelectorAll('#akChat .ak-op [data-op-f="amount"]');const x=i[i.length-1];x.value='900';x.dispatchEvent(new Event('input',{bubbles:true}))});
 await reset(page);await say(page,'أيوه',true);await heardAll(page,/الكارت اتغيّر.*دفعة 900 جنيه.*أنفّذ؟/);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);
 await listening(page);await say(page,'أيوه',true);await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===1);assert.equal((await rowsOf(page,'ar_temp_sales'))[0].paid,900);
 await clean(page);
});

run('Talk: two names are asked about and his word picks one; a stopped customer over his limit is agreed to one by one, with no balance said; a date that is missing is told',async({page})=>{
 await open(page);
 await answer(page,{text:'x',op:{kind:'payment',customers:[101,102],amount:200}});await say(page,'دفعة 200 لعميل تجربة');await heardAll(page,/تقصد مين؟.*عميل تجربة أ، ولا عميل تجربة ب؟/);await listening(page);assert.equal(await phase(page),'pick');
 await reset(page);await say(page,'التاني',true);await heardAll(page,/دفعة 200 جنيه من عميل تجربة ب، نقدي في الدرج\. أنفّذ؟/);assert.equal((await asked(page)).length,1);await listening(page);await say(page,'لا',true);await listening(page);
 // two agreements, then the order itself: three times «أيوه»
 await page.evaluate(()=>{window.__tables.ar_customer_stops=[{customer_id:101}]});
 await reset(page);await answer(page,{text:'x',op:{kind:'sale',customers:[101],lines:[{i:1060,q:2},{i:7,q:1}]}});await say(page,'بيع لعميل تجربة');await heardAll(page,/العملية على الشاشة، بس اختار الصلاحية/);await listening(page);assert.equal(await phase(page),'hear');
 const c=await last(page);await reset(page);await page.focus(c+' [data-op-f="x0"]');assert.equal(await phase(page),'pause');await page.selectOption(c+' [data-op-f="x0"]',LATER);
 // chosen: it goes on by itself
 await heardAll(page,/بيعة على حساب عميل تجربة أ: علبتين صنف تجربة صلاحية شهر \d+ سنة \d{4}، وعلبة صنف من غير تاريخ.*الإجمالي على الشاشة\. بس .*ماشي كده؟/);await listening(page);
 assert.doesNotMatch(await said(page),/425|225|1,?225|800/,'no total, no balance');
 await reset(page);await say(page,'أيوه',true);await heardAll(page,/وكمان .*ماشي كده؟/);assert.doesNotMatch(await said(page),/بيعة على حساب/,'it is not read twice');await listening(page);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);
 await reset(page);await say(page,'أيوه',true);await heardAll(page,/تمام\. أنفّذ؟/);await listening(page);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);
 await say(page,'أيوه',true);await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===1);
 await clean(page);
});

run('Talk: what opens WhatsApp or cannot be read whole is left to his hand; the press on the screen goes on from there',async({page})=>{
 await open(page);await page.evaluate(()=>{window.__opened=[];window.open=(u)=>{window.__opened.push(String(u));return null};window.__tables.ar_customer_phones=[{customer_id:101,phone:'01000000000',is_primary:true}]});
 await answer(page,{text:'x',op:{kind:'whatsapp',customers:[101],text:'رسالة تجربة'}});await say(page,'ابعت واتساب لعميل تجربة');await heardAll(page,/راجعها ودوس عليها بنفسك/);await listening(page);
 await reset(page);await say(page,'أيوه',true);await heardAll(page,/راجعها ودوس عليها بنفسك|بس /);assert.deepEqual(await page.evaluate(()=>window.__opened),[]);
 // a transfer, done with his finger while it was listening: what happened is heard, and it is done once
 await listening(page);await reset(page);await answer(page,{text:'x',op:{kind:'transfer',from:1,to:4,amount:200}});await say(page,'حوّل 200 من الدرج للاحتياطي');await heardAll(page,/اللي قبلها لسه على الشاشة.*تحويل 200 جنيه من درج الكاشير لـاحتياطى\. بس .*ماشي كده؟/);await listening(page);
 const c=await last(page);await reset(page);await page.click(c+' [data-op-ok]');await heardAll(page,/أنفّذ؟/);await listening(page);await reset(page);await page.click(c+' [data-op-go]');await page.waitForSelector(c+' .ak-res');await page.waitForFunction(()=>window.__said.length>0,null,{timeout:8000});await listening(page);
 assert.equal((await rowsOf(page,'ar_transfers')).length,1);assert.equal((await asked(page)).length,2);
 await clean(page);
});

run('Talk: two silences and it rests; the microphone wakes it; another page closes it; a notice of the system is not taken for his voice, nor cut',async({page})=>{
 await open(page);
 await page.waitForFunction(()=>document.getElementById('akTalkBar').dataset.phase==='pause',null,{timeout:30000});assert.equal(await page.evaluate(()=>window.__hears()),false);await shot(page,'talk-pause-phone');
 await page.click('#akTalkMic');await listening(page);
 // the system speaks a notice while it listens: it does not listen to it, and the notice ends by itself
 await page.evaluate(()=>{const v=window.speechSynthesis;v.ms=900;const u=new window.SpeechSynthesisUtterance('تنبيه من السيستم');window.__noticed=null;u.onend=()=>{window.__noticed='end'};u.onerror=()=>{window.__noticed='cut'};v.speak(u);window.__both=0;v.ms=60});
 await quiet(page,1500);await page.waitForFunction(()=>window.__noticed);assert.equal(await page.evaluate(()=>window.__noticed),'end');await listening(page);
 // he interrupts it: it stops talking and listens
 await answer(page,{text:'x',say:'جملة طويلة أولى. جملة طويلة تانية.'});await page.evaluate(()=>{window.speechSynthesis.ms=5000});await reset(page);await say(page,'سؤال');await heardAll(page,/جملة طويلة أولى/);await page.click('#akTalkMic');await listening(page,3000);assert.doesNotMatch(await said(page),/تانية/);
 await page.evaluate(()=>{window.speechSynthesis.ms=60});
 // his finger on the microphone = he finished: no waiting
 await answer(page,{text:'رد.'});await page.evaluate(()=>window.__ear().say('سؤال بإصبعه',true));await page.click('#akTalkMic');await page.waitForFunction(()=>window.__ask.some((b)=>b.text==='سؤال بإصبعه'),null,{timeout:1500});await listening(page);
 await page.evaluate(()=>window.AskerApp.showTab('home'));await quiet(page);assert.equal(await phase(page),'');await wait(600);assert.equal(await page.evaluate(()=>window.__hears()),false);
 await clean(page);
});

run('Talk: «أيوه» counts only for what was heard to its end: cut by his finger, or refused by the phone, it is read again first',async({page})=>{
 await open(page);
 const slowly=(ms)=>page.evaluate((m)=>{window.speechSynthesis.ms=m},ms);
 await answer(page,{text:'x',op:{kind:'payment',customers:[101],amount:300,box:'insta'}});await reset(page);await listening(page);await slowly(4000);await say(page,'دفعة 300');await heardAll(page,/دفعة 300 جنيه/);
 await page.click('#akTalkMic');await listening(page,4000);assert.equal(await phase(page),'yes');assert.doesNotMatch(await said(page),/أنفّذ/,'he cut it before the question');
 await slowly(60);await reset(page);await say(page,'أيوه',true);await heardAll(page,/دفعة 300 جنيه من عميل تجربة أ، على انستا\. أنفّذ؟/);await listening(page);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[],'nothing on a card he did not hear');
 // the phone refuses to say it: the same
 await say(page,'لا',true);await listening(page);await reset(page);
 await page.evaluate(()=>{const v=window.speechSynthesis;v.was=v.speak;v.speak=(u)=>{window.__said.push(u.text);setTimeout(()=>u.onerror&&u.onerror({error:'not-allowed'}),10)}});
 await say(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);await listening(page);await page.evaluate(()=>{const v=window.speechSynthesis;v.speak=v.was});
 await reset(page);await say(page,'أيوه',true);await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await listening(page);assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);
 await say(page,'أيوه',true);await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===1);
 await clean(page);
});

run('Talk: a card that waits is read again after another question, also when he cuts that answer: an «أيوه» then is not for the card',async({page})=>{
 await open(page);await answer(page,{text:'راجع الكارت.',op:{kind:'payment',customers:[101],amount:300}});await say(page,'دفعة 300');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await listening(page);
 await answer(page,{text:'x',say:'رد على سؤال تاني.'});await page.evaluate(()=>{window.speechSynthesis.ms=5000});await reset(page);await say(page,'مبيعات امبارح كام');await heardAll(page,/رد على سؤال تاني/);
 await page.evaluate(()=>{window.speechSynthesis.ms=60});await reset(page);await page.click('#akTalkMic');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);await listening(page);assert.equal((await rowsOf(page,'ar_temp_sales')).length,0);
 await say(page,'أيوه');await heardAll(page,/وصل للروبوت/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);await clean(page);
});

run('Talk: an answer that comes while the page is out of sight, or while he writes in a card, waits for his tap; what he was typing before is kept',async({page})=>{
 await boot(page);await fakes(page);await page.fill('#akInput','كلام لسه ما خلصش');await page.click('#akTalk');await listening(page);
 const hide=(h)=>page.evaluate((x)=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>x});document.dispatchEvent(new Event('visibilitychange'))},h);
 const hold=()=>page.evaluate(()=>{const f=window.__fakeInvokes['asker-adam'];window.__open=null;const gate=new Promise((r)=>{window.__open=r});window.__fakeInvokes['asker-adam']=async(b)=>{if(b.action==='poll')await gate;return f(b)}});
 await hold();await answer(page,{text:'x',say:'عميل تجربة عليه 800 جنيه.'});await reset(page);await say(page,'حساب عميل تجربة');await page.waitForFunction(()=>window.__ask.some((b)=>b.text));
 await hide(true);assert.equal(await phase(page),'pause');await page.evaluate(()=>window.__open());await page.waitForFunction(()=>/الرد جاهز/.test(document.getElementById('akTalkT').textContent));await wait(500);assert.equal(await said(page),'','nothing is said while he is not here');
 await hide(false);await wait(500);assert.equal(await said(page),'');await shot(page,'talk-ready-phone');await page.click('#akTalkMic');await heardAll(page,/عليه 800 جنيه/);await listening(page);
 // he writes in a card when it comes
 await answer(page,{text:'x',op:{kind:'payment',customers:[101],amount:300}});await say(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);await listening(page);const c=await last(page);
 await hold();await answer(page,{text:'x',say:'جملة وهو بيكتب.'});await reset(page);await say(page,'سؤال تاني');await page.waitForFunction(()=>window.__ask.filter((b)=>b.text).length===3);await page.focus(c+' [data-op-f="amount"]');await page.evaluate(()=>window.__open());
 await page.waitForFunction(()=>/الرد جاهز/.test(document.getElementById('akTalkT').textContent));await wait(400);assert.doesNotMatch(await said(page),/وهو بيكتب/);
 await page.evaluate(()=>document.activeElement.blur());await page.waitForSelector('#askPanel:not(.ak-typing)');await page.click('#akTalkMic');await heardAll(page,/جملة وهو بيكتب.*دفعة 300 جنيه/);await listening(page);
 await page.click('#akTalkOff');assert.equal(await page.inputValue('#akInput'),'كلام لسه ما خلصش');assert.ok(await page.$eval('#akChat .ak-op',(x)=>!document.querySelector('.ak-loud')||document.querySelector('.ak-loud').hidden));
 await clean(page);
});

run('Talk: a lost answer is asked about on the SAME card; orders for two people both stay, a changed one takes its place; the price on the card and a whole phone number are said',async({page})=>{
 await open(page);
 await lose(page,'ar_pay_order_save','before');await answer(page,{text:'x',op:{kind:'pay',to:'vendor',party:[31],box:4,amount:700}});await say(page,'ادفع لمورد تجربة 700');await heardAll(page,/دفع لـمورد تجربة 700 جنيه من احتياطى.*أنفّذ؟/);await listening(page);
 const cards=()=>page.$$eval('#akChat .ak-op',(x)=>x.length);await reset(page);await say(page,'أيوه',true);await heardAll(page,/700 جنيه.*أنفّذ؟/);await listening(page,25000);assert.equal(await cards(),1);assert.deepEqual(await rowsOf(page,'ar_pay_orders'),[]);
 await say(page,'أيوه',true);await page.waitForFunction(()=>window.__tables.ar_pay_orders.length===1);await listening(page);assert.equal(await cards(),1);
 const pay=(who,a)=>({text:'x',op:{kind:'payment',customers:[who],amount:a}});
 await answer(page,pay(101,300));await say(page,'دفعة 300 لأ');await heardAll(page,/دفعة 300 جنيه.*أنفّذ؟/);const a=await last(page);await listening(page);
 await reset(page);await answer(page,pay(102,200));await say(page,'ودفعة 200 لعميل ب');await heardAll(page,/اللي قبلها لسه على الشاشة.*دفعة 200 جنيه/);assert.doesNotMatch(await says(page,a),/اتسابت/);const b=await last(page);await listening(page);
 await reset(page);await answer(page,pay(102,250));await say(page,'خليها 250');await heardAll(page,/دي بدل اللي قبلها.*دفعة 250 جنيه/);assert.match(await says(page,b),/اتسابت/);assert.doesNotMatch(await says(page,a),/اتسابت/);await listening(page);
 // a price he said for an item that sells at its card's price
 await reset(page);await answer(page,{text:'x',op:{kind:'sale',lines:[{i:7,q:2,p:9}]}});await say(page,'بيع علبتين بـ 9');await heardAll(page,/السعر اللي على كارت الصنف، مش اللي إنت قلته.*أنفّذ؟/);assert.doesNotMatch(await said(page),/[59] جنيه/);await listening(page);
 await reset(page);await answer(page,{text:'x',op:{kind:'phone',customers:[101],phone:'01000000012',name:'اسم تجربة'}});await say(page,'سجل رقم لعميل تجربة');await heardAll(page,/رقم 0 1 0 0 0 0 0 0 0 1 2 لـعميل تجربة أ باسم اسم تجربة/);await listening(page);
 await clean(page);
});

run('Talk: on the computer, and in a browser with no microphone',async({page})=>{
 await open(page);await page.setViewportSize({width:1366,height:768});await wait(200);assert.ok(await fits(page));
 await answer(page,{text:'راجع الكارت.',op:{kind:'payment',customers:[101],amount:300}});await say(page,'دفعة 300');await heardAll(page,/أنفّذ؟/);await listening(page);assert.ok(await fits(page));await shot(page,'talk-ask-desk');
 await page.click('#akTalkOff');await shot(page,'talk-button-desk');
 await page.evaluate(()=>{delete window.SpeechRecognition;delete window.webkitSpeechRecognition;window.SpeechRecognition=window.webkitSpeechRecognition=undefined});
 await page.click('#akTalk');await page.waitForFunction(()=>/مش متاح/.test(document.getElementById('akTalkT').textContent));assert.equal(await phase(page),'pause');
});
