// «اسأل السيستم» (owner 2027-01-02): the photo of a paper itself inside the chat («عايز صوره الفاتوره نفسها»), the 📎's list («ملفات لوحدها و صور لوحدها … ملف اكسيل او ملف بى دى اف»),
// and a box that grows with his words and is small again once they are sent. No brain and no server are called. Made-up data only.
const {run,assert,boot,shot,fits}=require('./ask-ops-kit.cjs');
const P=(c)=>'papers/'+c.repeat(32)+'.json';
// a page of a made-up paper, drawn here
const drawn=(page,text)=>page.evaluate((t)=>{const c=document.createElement('canvas');c.width=900;c.height=1200;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,900,1200);g.fillStyle='#165373';g.font='bold 54px sans-serif';g.textAlign='center';g.fillText(t,450,110);g.fillStyle='#22323b';g.font='26px sans-serif';for(let i=0;i<22;i++){g.fillText('صنف تجربة '+(i+1)+'      '+(i*3+2)+'      '+(i*11+20),450,210+i*42)}return c.toDataURL('image/jpeg',0.9).split(',')[1]},text);
const answer=(page,r)=>page.evaluate((x)=>{window.__fakeInvokes['asker-adam']=async(body)=>{window.__ask.push(JSON.parse(JSON.stringify(body)));return body.action==='poll'?{data:{ok:true,status:'done',...x},error:null}:{data:{ok:true,text:'',handoff:true,id:5,laptop_ok:true},error:null}}},r);
const ask=async(page,text)=>{await page.fill('#akInput',text);await page.click('#akSend');await page.waitForFunction(()=>!document.querySelector('#akChat .ak-wait')&&document.querySelectorAll('#akChat .ak-sys').length>0,null,{timeout:20000})};
// the computer's width: measured only when the page has settled into its wide face (side list in, the box's width still)
const wide=async(page)=>{await page.setViewportSize({width:1366,height:768});await page.waitForFunction(()=>{if(!document.documentElement.classList.contains('desk-in'))return false;const w=document.querySelector('#akInput').getBoundingClientRect().width,k=window.__w===w;window.__w=w;return k&&w>600},null,{polling:120,timeout:20000})};
const view=(page)=>page.evaluate(()=>{const i=document.querySelector('.pz-img');const m=new DOMMatrix(getComputedStyle(i).transform);return {k:Math.round(m.a*100)/100,t:document.querySelector('.pz-t').textContent,n:document.querySelector('.pz-n').textContent}});

run('Ask paper: two pages come under the answer from his private store; a press opens one over the whole screen, two presses make it bigger, a swipe turns the page, and the back button closes it',async({page})=>{
 await boot(page);const a=await drawn(page,'فاتورة شركة تجربة 1'),b=await drawn(page,'فاتورة شركة تجربة 2');
 await page.evaluate(([p,q,x,y])=>{window.__storage[p]=JSON.stringify({type:'image/jpeg',data:x});window.__storage[q]=JSON.stringify({type:'image/jpeg',data:y})},[P('a'),P('b'),a,b]);
 await answer(page,{text:'دي فاتورة شركة تجربة رقم 777001، وهي صفحتين.',source:'أرشيف الورق',papers:[{p:P('a'),t:'شركة تجربة · 777001',at:'2031-12-03 15:03'},{p:P('b'),t:'شركة تجربة · 777001 · ص2',at:'2031-12-03 15:03'}]});
 await ask(page,'عايز صورة فاتورة شركة تجربة نفسها');await page.waitForFunction(()=>document.querySelectorAll('#akChat .ak-p-ok img').length===2,null,{timeout:20000});
 assert.match(await page.textContent('#akChat .ak-sys:last-child'),/من أرشيف ورق الجروب.*3\/12 · 3:03 م/);assert.ok(await fits(page));await page.waitForTimeout(150);await shot(page,'paper-two-phone');
 await page.click('#akChat [data-ak-paper="1:0"]');await page.waitForSelector('#pzBox');let v=await view(page);assert.deepEqual([v.k,v.t,v.n],[1,'شركة تجربة · 777001 · 3/12 · 3:03 م','1 / 2']);await shot(page,'paper-open-phone');
 // two presses at a place: bigger; two more: as it was
 await page.mouse.dblclick(200,420);assert.equal((await view(page)).k,2.5);await shot(page,'paper-bigger-phone');
 await page.mouse.move(200,420);await page.mouse.down();await page.mouse.move(120,300,{steps:4});await page.mouse.up();assert.equal((await view(page)).n,'1 / 2','enlarged: the finger moves it, the page is not turned');
 await page.waitForTimeout(400);await page.mouse.dblclick(200,420);assert.equal((await view(page)).k,1);
 const swipe=async(x,y)=>{await page.mouse.move(x,420);await page.mouse.down();await page.mouse.move((x+y)/2,424,{steps:3});await page.mouse.move(y,426,{steps:3});await page.mouse.up()};
 await swipe(100,300);assert.equal((await view(page)).n,'2 / 2');await swipe(100,300);assert.equal((await view(page)).n,'2 / 2','no page after the last');await swipe(300,100);assert.equal((await view(page)).n,'1 / 2');
 // the next page is on the left, as an Arabic paper is turned, and its arrow points there
 assert.deepEqual(await page.$$eval('.pz-turn button',(l)=>l.map((b)=>[b.dataset.pz,b.textContent,getComputedStyle(b).direction])),[['-1','›','ltr'],['1','‹','ltr']]);assert.ok(await page.evaluate(()=>document.querySelector('.pz [data-pz="1"]').getBoundingClientRect().left<document.querySelector('.pz [data-pz="-1"]').getBoundingClientRect().left));
 await page.click('.pz [data-pz="1"]');assert.equal((await view(page)).n,'2 / 2');
 await page.goBack();assert.equal(await page.$('#pzBox'),null);assert.equal(await page.isVisible('#askPanel'),true,'the back button closes the photo, not the chat');
 // the computer: the wheel, the arrows and Esc
 await wide(page);await page.waitForTimeout(200);await shot(page,'paper-two-wide');await page.click('#akChat [data-ak-paper="1:1"]');assert.equal((await view(page)).n,'2 / 2');await page.keyboard.press('ArrowRight');assert.equal((await view(page)).n,'1 / 2');
 await page.mouse.move(683,380);await page.mouse.wheel(0,-400);assert.ok((await view(page)).k>2);await shot(page,'paper-open-wide');await page.keyboard.press('Escape');assert.equal(await page.$('#pzBox'),null);assert.equal(await page.isVisible('#askPanel'),true);
 assert.deepEqual(await page.evaluate(()=>window.__fakeWrites.filter((w)=>w.table)),[],'looking writes nothing');
});

run('Ask paper: one that has not arrived says so and a press brings it; a PDF has its own tile; a place that is not a paper is not asked for',async({page})=>{
 await boot(page);const a=await drawn(page,'إشعار شركة تجربة');await page.evaluate(()=>{window.__downs=[]});
 await answer(page,{text:'ده الإشعار.',papers:[{p:P('c'),t:'شركة تجربة',at:'2031-12-05 11:20'},{p:P('d'),t:'كشف',at:'2031-12-05 11:20'},{p:'catalog.json',t:'x',at:''}]});
 await page.evaluate((p)=>{window.__storage[p]=JSON.stringify({type:'application/pdf',data:btoa('%PDF-1.4')})},P('d'));
 await ask(page,'وريني الإشعار');await page.waitForSelector('#akChat .ak-p-ok .ak-pdf');await page.waitForSelector('#akChat .ak-p-bad',{timeout:20000});assert.match(await page.textContent('#akChat [data-ak-paper="1:0"]'),/ما وصلتش\. دوس تاني/);await shot(page,'paper-missing-phone');
 assert.ok(!(await page.evaluate(()=>window.__downs)).includes('catalog.json'));
 await page.evaluate(([p,x])=>{window.__storage[p]=JSON.stringify({type:'image/jpeg',data:x})},[P('c'),a]);await page.click('#akChat [data-ak-paper="1:0"]');await page.waitForSelector('#akChat [data-ak-paper="1:0"] img');
 await page.click('#akChat [data-ak-paper="1:0"]');await page.waitForSelector('#pzBox');assert.equal(await page.$eval('.pz-turn',(x)=>x.hidden),true,'one photo: no pages to turn');await page.click('.pz-x');assert.equal(await page.$('#pzBox'),null);await page.waitForTimeout(300);assert.equal(await page.isVisible('#askPanel'),true,'× closes the photo only');
});

run('Ask files: the 📎 opens a list, photos alone and files alone; an Excel and a PDF go up as they are with their names; anything else is refused',async({page})=>{
 await boot(page);await page.evaluate(()=>{const s=window.AskerApp.client.storage,o=s.from;window.__ups=[];s.from=(b)=>({...o(b),upload:async(p,blob,opt)=>{window.__ups.push({bucket:b,path:p,type:opt.contentType,size:blob.size});return {data:{},error:null}}})});await answer(page,{text:'الكشف فيه صنفين.'});
 assert.equal(await page.isVisible('#akMenu'),false);await page.click('#akAdd');assert.equal(await page.isVisible('#akMenu'),true);assert.equal(await page.getAttribute('#akAdd','aria-expanded'),'true');
 assert.equal(await page.$eval('#akPhoto',(x)=>x.accept),'image/*');assert.ok(await page.$eval('#akFile',(x)=>/\.xlsx/.test(x.accept)&&/\.pdf/.test(x.accept)&&!/image/.test(x.accept)));
 const inside=()=>page.$eval('#akMenu',(m)=>{const r=m.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight});assert.ok(await inside());assert.ok(await fits(page));await shot(page,'files-menu-phone');
 await page.mouse.click(200,200);assert.equal(await page.isVisible('#akMenu'),false,'a press outside closes it');await page.click('#akAdd');await page.keyboard.press('Escape');assert.equal(await page.isVisible('#akMenu'),false);assert.equal(await page.isVisible('#askPanel'),true);
 await page.click('#akAdd');await page.setInputFiles('#akFile',[{name:'كشف أسعار شركة تجربة يناير.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('PK-made-up')},{name:'statement.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 made up')},{name:'letter.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from('x')}]);
 await page.waitForFunction(()=>document.querySelectorAll('#akPics .ak-doc').length===2);assert.equal(await page.isVisible('#akMenu'),false);const row=await page.textContent('#akPics');assert.match(row,/Excel/);assert.match(row,/كشف أسعار/);assert.match(row,/ملفين\. اكتب/);assert.match(row,/مش PDF ولا إكسيل/);
 assert.ok(await fits(page));await shot(page,'files-row-phone');await page.click('#akSend');await page.waitForFunction(()=>window.__ask.some((x)=>x.text),null,{timeout:20000});
 const u=await page.evaluate(()=>window.__ups),s=(await page.evaluate(()=>window.__ask)).find((x)=>x.text);
 assert.ok(u.every((x)=>x.bucket==='ar-inbox')&&u.some((x)=>/^docs\/\d{4}-\d\d-\d\d\/[0-9a-f]{32}\.xlsx$/.test(x.path))&&u.some((x)=>/[0-9a-f]{32}\.pdf$/.test(x.path)));assert.deepEqual([s.text,s.photos,s.names],['شوف الملفات دي',[u.find((x)=>/xlsx$/.test(x.path)).path,u.find((x)=>/pdf$/.test(x.path)).path],['كشف أسعار شركة تجربة يناير.xlsx','statement.pdf']]);
 await page.waitForFunction(()=>!document.querySelector('#akChat .ak-wait'));assert.match(await page.textContent('#akChat .ak-me'),/كشف أسعار/);await shot(page,'files-sent-phone');
 await wide(page);await page.click('#akAdd');assert.ok(await inside());assert.equal(await page.isVisible('#akCamRow'),await page.evaluate(()=>matchMedia('(pointer: coarse)').matches),'the camera is a phone’s');await shot(page,'files-menu-wide');
});

run('Ask box: it grows with his words, all of them stay in sight, and it is one line again once they are sent; Enter sends, Shift+Enter is a new line',async({page})=>{
 await boot(page);await answer(page,{text:'تمام.'});
 const size=()=>page.evaluate(()=>{const t=document.querySelector('#akInput'),r=t.getBoundingClientRect(),s=document.querySelector('#akSend').getBoundingClientRect();return {h:Math.round(r.height),w:Math.round(r.width),all:t.scrollHeight<=t.clientHeight+2,send:s.bottom<=innerHeight&&s.top>=0,top:r.top>=0}});
 const one=await size();assert.ok(one.h<=52,'one line: '+one.h);await shot(page,'box-empty-phone');
 const LONG='عايز أعرف كل الأصناف اللي اشتريناها من شركة تجربة في الشهرين اللي فاتوا ولسه ما اتباعش منها حاجة، وتقولي كل صنف عندنا منه كام وصلاحيته إمتى، وآخر مرة اتباع كانت إمتى، وتجمعلي قيمتهم كلهم بالتكلفة في الآخر.';
 await page.click('#akInput');let last=one.h;for(let i=0;i<LONG.length;i+=40){await page.keyboard.insertText(LONG.slice(i,i+40));const z=await size();assert.ok(z.h>=last&&z.all&&z.send&&z.top,JSON.stringify([i,z,last]));last=z.h}
 const big=await size();assert.ok(big.h>one.h+40&&big.w>one.w+60,'taller, and the whole width: '+JSON.stringify([one,big]));assert.ok(await fits(page));await shot(page,'box-long-phone');
 // very long: it stops at two fifths of the screen and scrolls inside, the end in sight
 await page.keyboard.insertText((' '+LONG).repeat(4));const max=await size();assert.ok(max.h<=915*0.4+4&&max.send&&max.top,JSON.stringify(max));assert.ok(await page.$eval('#akInput',(t)=>t.scrollTop+t.clientHeight>=t.scrollHeight-4),'what he is typing now is what he sees');
 await page.fill('#akInput','كلمة');assert.deepEqual([(await size()).h,(await size()).w],[one.h,one.w],'wiped to a word: as it was');
 await page.fill('#akInput',LONG);await page.press('#akInput','Shift+Enter');assert.ok((await page.inputValue('#akInput')).endsWith('\n'));assert.equal((await page.evaluate(()=>window.__ask)).length,0);
 await page.click('#akSend');assert.deepEqual([await page.inputValue('#akInput'),(await size()).h,(await size()).w],['',one.h,one.w],'small again at once');
 await page.waitForFunction(()=>!document.querySelector('#akChat .ak-wait'));await page.fill('#akInput','سؤال تاني');await page.press('#akInput','Enter');await page.waitForFunction(()=>window.__ask.filter((x)=>x.text).length===2);assert.equal(await page.inputValue('#akInput'),'');
 await page.waitForFunction(()=>!document.querySelector('#akChat .ak-wait'));await wide(page);const w1=await size();await page.fill('#akInput',(LONG+' ').repeat(3));const w2=await size();assert.ok(w2.h>w1.h+40&&w2.all&&w2.send&&w2.w===w1.w,JSON.stringify([w1,w2]));assert.ok(await fits(page));await shot(page,'box-long-wide');
});
