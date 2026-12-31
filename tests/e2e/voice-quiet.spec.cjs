// «🎤» until he is quiet (owner 2026-12-31: «بيدينى وقت معين للكلام قصير و بيفصل انا عاوزة يفصل لما اسكت او اقول تمام»; ar/voice.js): the browser closes its own ear at every
// breath, the page opens it again and keeps the words; it ends after a few seconds without a word, or on «تمام», or on a second tap. The microphone here is a made-up one that
// says what the test tells it, when it tells it. Made-up words only.
const {run,assert}=require('./harness.cjs');
const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
const mic=(page)=>page.evaluate(()=>{
 window.__recs=[];
 window.SpeechRecognition=window.webkitSpeechRecognition=class{
  constructor(){this.list=[];this.on=false}
  start(){this.on=true;window.__recs.push(this)}
  stop(){setTimeout(()=>this.end(),20)}
  abort(){this.on=false}
  end(){if(!this.on)return;this.on=false;if(this.onend)this.onend()}
  say(text,final){this.list=this.list.filter((x)=>x.isFinal).concat([Object.assign([{transcript:text}],{isFinal:!!final})]);if(this.onresult)this.onresult({results:this.list})}
 };
 window.__ear=()=>window.__recs[window.__recs.length-1];
});
const ear=(page,fn,...a)=>page.evaluate(([f,x])=>new Function('ear','x','return ('+f+')(ear,...x)')(window.__ear(),x),[fn.toString(),a]);
const opened=(page,n)=>page.waitForFunction((k)=>window.__recs.length===k&&window.__ear().on,n,{timeout:3000});
const on=(page)=>page.$eval('#akMic .vo-mic',(b)=>b.classList.contains('rec'));
const over=(page,timeout)=>page.waitForFunction(()=>!document.querySelector('.vo-mic.rec'),null,{timeout});
const boot=async(page)=>{
 await page.evaluate(()=>{window.__ask=[];window.__fakeInvokes={'asker-adam':async(b)=>{window.__ask.push(JSON.parse(JSON.stringify(b)));return {data:{ok:true,text:'رد تجريبي.',source:'بيانات تجريبية'},error:null}}}});
 await mic(page);await page.evaluate(()=>window.AskerApp.showTab('ask'));await page.waitForSelector('#askPanel:not(.hidden)');
};

run('Voice until quiet: a breath does not end it, the sentences are joined, a silence ends it by itself and nothing is sent',async({page})=>{
 await boot(page);
 await page.click('#akMic .vo-mic');await opened(page,1);assert.equal(await on(page),true);
 await ear(page,(e)=>e.say('مبيعات',false));assert.equal(await page.inputValue('#akInput'),'مبيعات','the words show while he speaks');
 await ear(page,(e)=>{e.say('مبيعات النهارده',true);e.end()});
 await opened(page,2);assert.equal(await on(page),true,'the browser closed its ear at a breath: it goes on listening');
 await wait(1800);assert.equal(await on(page),true,'he may think for a moment');
 await ear(page,(e)=>{e.say('والربح كام',true);e.end()});await opened(page,3);
 assert.equal(await page.inputValue('#akInput'),'مبيعات النهارده والربح كام');
 // the browser ended without finishing the last words: what he saw stays
 await ear(page,(e)=>{e.say('وبعدين',false);e.end()});await opened(page,4);assert.equal(await page.inputValue('#akInput'),'مبيعات النهارده والربح كام وبعدين');
 const t0=Date.now();await over(page,6000);const s=Date.now()-t0;assert.ok(s>1800&&s<5000,'ended by his silence after '+s+' ms');
 assert.equal(await page.inputValue('#akInput'),'مبيعات النهارده والربح كام وبعدين');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'akInput');
 assert.equal(await page.evaluate(()=>window.__ask.length),0,'nothing is sent by the microphone itself');
});

run('Voice until quiet: «تمام» ends it at once and is not written; inside a sentence it stays; alone it is his answer; a second tap ends it',async({page})=>{
 await boot(page);const say=async(n,...words)=>{await page.fill('#akInput','');await page.click('#akMic .vo-mic');await opened(page,n);for(const w of words)await ear(page,(e,x)=>e.say(x,true),w)};
 await say(1,'هات حساب عميل تجربة','تمام');await over(page,500);assert.equal(await page.inputValue('#akInput'),'هات حساب عميل تجربة');
 await say(2,'الحساب ده تمام');await over(page,500);assert.equal(await page.inputValue('#akInput'),'الحساب ده تمام');
 await say(3,'تمام');await over(page,500);assert.equal(await page.inputValue('#akInput'),'تمام');
 await say(4,'تمام كده زود واحد');assert.equal(await on(page),true,'«تمام» at the start of a sentence is not the end');
 await page.click('#akMic .vo-mic');await over(page,1000);assert.equal(await page.inputValue('#akInput'),'تمام كده زود واحد');
 await wait(400);assert.equal(await page.evaluate(()=>window.__recs.length),4,'it is not opened again after the end');
});

run('Voice until quiet: he sends while it listens, he types himself, and a noisy place',async({page})=>{
 await boot(page);
 // sent while it still listens: the words go once, and a late word does not fill the box again
 await page.click('#akMic .vo-mic');await opened(page,1);await ear(page,(e)=>e.say('مبيعات النهارده كام',false));
 await page.click('#akSend');await page.waitForFunction(()=>window.__ask.length===1);assert.equal(await page.evaluate(()=>window.__ask[0].text),'مبيعات النهارده كام');
 assert.equal(await on(page),false);await ear(page,(e)=>e.say('مبيعات النهارده كام',true));await wait(200);assert.equal(await page.inputValue('#akInput'),'');
 await page.waitForFunction(()=>!document.getElementById('akSend').disabled);
 // Enter does the same
 await page.click('#akMic .vo-mic');await opened(page,2);await ear(page,(e)=>e.say('والربح',false));await page.focus('#akInput');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>window.__ask.length===2);assert.equal(await page.evaluate(()=>window.__ask[1].text),'والربح');assert.equal(await on(page),false);
 await page.waitForFunction(()=>!document.getElementById('akSend').disabled);
 // his own hand in the box: it is his from there
 await page.click('#akMic .vo-mic');await opened(page,3);await ear(page,(e)=>e.say('خمسة',true));await page.focus('#akInput');await page.keyboard.press('End');await page.keyboard.type('5');
 assert.equal(await on(page),false);await ear(page,(e)=>e.say('كلمة متأخرة',true));assert.equal(await page.inputValue('#akInput'),'خمسة5');
 // sounds without a word, again and again: it does not stay open for ever
 await page.fill('#akInput','');await page.click('#akMic .vo-mic');await opened(page,4);await ear(page,(e)=>e.say('كلام',true));
 const noise=page.evaluate(()=>{const t=setInterval(()=>{const e=window.__ear();if(!e.on)return;if(e.onspeechstart)e.onspeechstart();setTimeout(()=>{if(e.onerror)e.onerror({error:'no-speech'});e.end()},500)},700);window.__noise=t});await noise;
 await over(page,10000);await page.evaluate(()=>clearInterval(window.__noise));assert.equal(await page.inputValue('#akInput'),'كلام');
});

run('Voice until quiet: nothing said is told, a refused microphone ends it, and a search box still ends at the first pause',async({page})=>{
 await boot(page);
 await page.click('#akMic .vo-mic');await opened(page,1);assert.equal(await ear(page,(e)=>e.continuous),true);
 await ear(page,(e)=>{e.onerror({error:'not-allowed'});e.end()});await over(page,500);assert.match(await page.textContent('#voToast'),/اسمح للمتصفح بالميكروفون/);
 await page.click('#akMic .vo-mic');await opened(page,2);await over(page,10000);assert.match(await page.textContent('#voToast'),/مسمعتش حاجة/);
 // the home's search: one name, over at the first pause
 await page.click('[data-group="home"]');await page.waitForSelector('.home-q .vo-mic');await page.click('.home-q .vo-mic');await opened(page,3);
 assert.equal(await ear(page,(e)=>e.continuous),false);await ear(page,(e)=>{e.say('كونجستال',true);e.end()});await over(page,300);assert.equal(await page.inputValue('#hsQ'),'كونجستال');
 // «ملاحظاتي» listens the same way (its card is put away while the search has words)
 await page.fill('#hsQ','');await page.waitForSelector('#ntMic');await page.click('#ntMic');await opened(page,4);await ear(page,(e)=>{e.say('اشتري',true);e.end()});await opened(page,5);await ear(page,(e)=>{e.say('ورق',true);e.say('تمام',true)});
 await page.waitForFunction(()=>!document.querySelector('#ntMic.rec'),null,{timeout:500});assert.equal(await page.inputValue('#ntText'),'اشتري ورق');
});

run('Voice until quiet: Chrome on Android is asked for one sentence at a time (asked to go on by itself it writes the same words twice)',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'}));
 await page.reload();await page.waitForFunction(()=>window.__tables&&window.AskerApp);await boot(page);
 await page.click('#akMic .vo-mic');await opened(page,1);assert.equal(await ear(page,(e)=>e.continuous),false);
 await ear(page,(e)=>{e.say('اول جملة',true);e.end()});await opened(page,2);await ear(page,(e)=>{e.say('تاني جملة',true);e.end()});await opened(page,3);
 await ear(page,(e)=>e.say('تمام',true));await over(page,500);assert.equal(await page.inputValue('#akInput'),'اول جملة تاني جملة');
});
