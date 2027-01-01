// «📷» in «اسأل السيستم» (owner 2027-01-01: «ابنى زرار الصور جواه عشان لما احتاجه يعملى حاجه بصورة») and the two cards that come from a photo: the invoice that goes on the invoices'
// own road, and the whole round of a paper bought for a customer (bought by its value, sold to him, his payment, its box). No brain and no server are called. Made-up data only.
const {run,assert,boot,propose,says,rowsOf,off,go,shot,fits,wait}=require('./ask-ops-kit.cjs');

// a photo as a phone takes it: drawn here, so its size is known
const photo=(page,w,h,name)=>page.evaluate(async([W,H,N])=>{const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');const d=g.createImageData(W,H);for(let i=0;i<d.data.length;i+=4){const v=(i*7919)%251;d.data[i]=v;d.data[i+1]=(v*3)%251;d.data[i+2]=(v*5)%251;d.data[i+3]=255}g.putImageData(d,0,0);
 const b=await new Promise((r)=>c.toBlob(r,'image/jpeg',1));const a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return {name:N,mimeType:'image/jpeg',b64:btoa(s)}},[w,h,name]).then((f)=>({name:f.name,mimeType:f.mimeType,buffer:Buffer.from(f.b64,'base64')}));
const uploads=(page)=>page.evaluate(()=>{const c=window.AskerApp.client;window.__ups=[];window.__upFail=0;const o=c.storage.from;c.storage.from=(b)=>({...o(b),upload:async(p,blob,opt)=>{if(window.__upFail>0){window.__upFail--;return {data:null,error:{message:'Failed to fetch'}}}const bmp=await createImageBitmap(blob);window.__ups.push({bucket:b,path:p,type:opt.contentType,w:bmp.width,h:bmp.height,size:blob.size});if(window.__upHave)return {data:null,error:{message:'The resource already exists'}};return {data:{path:p},error:null}}})});
const PIC='docs/2031-01-05/11111111111111111111111111111111.jpg';

run('Ask photo: two pages are made smaller, go up once, and their paths go with the words; an × takes a page off; a photo alone asks by itself',async({page})=>{
 await boot(page);await uploads(page);
 const a=await photo(page,2600,1300,'a.jpg'),b=await photo(page,500,700,'b.jpg'),d=await photo(page,300,300,'d.jpg');
 assert.equal(await page.$eval('#akPhoto',(x)=>x.multiple&&/image/.test(x.accept)),true);
 await page.setInputFiles('#akPhoto',[a,b,d]);await page.waitForFunction(()=>document.querySelectorAll('#akPics .ak-pic').length===3,null,{timeout:20000});
 assert.match(await page.textContent('#akPics'),/3 صور/);await page.click('#akPics [data-ak-drop="2"]');assert.match(await page.textContent('#akPics'),/صفحتين\. اكتب أو قول عاوز فيها إيه\./);
 assert.ok(await fits(page));await shot(page,'photo-row-phone');await page.setViewportSize({width:1366,height:768});assert.ok(await fits(page));assert.ok(await page.isVisible('#askPanel .ak-cam'));await shot(page,'photo-row-wide');await page.setViewportSize({width:412,height:915});assert.equal((await page.evaluate(()=>window.__ups)).length,0,'nothing goes up before he sends');
 await page.fill('#akInput','فاتورة مورد تجربة، شوفها');await page.click('#akSend');await page.waitForFunction(()=>document.querySelectorAll('#akChat .ak-sys').length===1&&!document.querySelector('#akChat .ak-wait'),null,{timeout:20000});
 const u=await page.evaluate(()=>window.__ups);assert.equal(u.length,2);const big=u.find((x)=>x.w>1000);assert.deepEqual([big.w,big.h,big.type],[2200,1100,'image/jpeg']);assert.ok(u.every((x)=>x.bucket==='ar-inbox'&&/^docs\/\d{4}-\d\d-\d\d\/[0-9a-f]{32}\.(jpg|png)$/.test(x.path)));
 const sent=(await page.evaluate(()=>window.__ask)).find((x)=>x.text);assert.deepEqual([sent.text,sent.photos.slice().sort()],['فاتورة مورد تجربة، شوفها',u.map((x)=>x.path).sort()]);
 assert.equal(await page.$$eval('#akChat .ak-me img',(x)=>x.length),2);assert.equal(await page.$eval('#akPics',(x)=>x.hidden),true);assert.ok(await fits(page));await shot(page,'photo-sent-phone');
 assert.deepEqual(await rowsOf(page,'ar_documents'),[],'a photo of a question enters nothing');
 // alone, and one that is there already
 await page.evaluate(()=>{window.__upHave=true;window.__ask=[]});await page.setInputFiles('#akPhoto',[d]);await page.waitForSelector('#akPics .ak-pic');await page.click('#akSend');
 await page.waitForFunction(()=>window.__ask.some((x)=>x.text),null,{timeout:20000});const s2=(await page.evaluate(()=>window.__ask)).find((x)=>x.text);assert.deepEqual([s2.text,s2.photos.length],['شوف الصورة دي',1]);
});

run('Ask photo: the line breaks while it goes up. Nothing is asked, his words and his photo come back to the row, and the next press sends them',async({page})=>{
 await boot(page);await uploads(page);await page.evaluate(()=>{window.__upFail=1});
 await page.setInputFiles('#akPhoto',[await photo(page,300,400,'a.jpg')]);await page.waitForSelector('#akPics .ak-pic');await page.fill('#akInput','بكام ده');await page.click('#akSend');
 await page.waitForFunction(()=>/ما اترفعتش/.test(document.querySelector('#akPics').textContent),null,{timeout:20000});
 assert.equal((await page.evaluate(()=>window.__ask)).length,0);assert.equal(await page.inputValue('#akInput'),'بكام ده');assert.equal(await page.$$eval('#akPics .ak-pic',(x)=>x.length),1);assert.equal(await page.$$eval('#akChat .ak-me',(x)=>x.length),0);
 assert.ok(await fits(page));await page.click('#akSend');await page.waitForFunction(()=>window.__ask.some((x)=>x.text),null,{timeout:20000});
 const s=(await page.evaluate(()=>window.__ask)).find((x)=>x.text);assert.deepEqual([s.text,s.photos.length],['بكام ده',1]);
});

const review=(x)=>({id:900,batch:'b',ord:1,supplier:'مورد تجربة',doc_no:'777001',paper_date:'2031-01-04',total:999.5,photos:[{p:PIC}],lines:[{n:1,id:1,name:'أصناف متنوعة',paper:'x',qty:1000,disc:0,exp:null,total:999.5,info:'بالقيمة',vendor:31}],notes:[],answers:{},status:'ready',created_at:new Date().toISOString(),...x});

run('Ask photo: an invoice. Its card shows what was read, one press puts the photo on the invoices road, and when it is prepared the same card asks for his approval',async({page})=>{
 await boot(page);await page.evaluate(()=>{window.__tables.ar_documents=[];window.__tables.ar_invoice_reviews=[]});
 const c=await propose(page,{kind:'paper',doc:'purchase',supplier:'مورد تجربة',no:'777001',total:300,photos:[PIC]},'دخّلها');
 let s=await says(page,c);assert.match(s,/فاتورة من الصورة/);assert.match(s,/مورد تجربة/);assert.match(s,/777001/);assert.match(s,/300/);assert.ok(await fits(page));await shot(page,'photo-paper-phone');
 assert.deepEqual(await rowsOf(page,'ar_documents'),[]);await go(page,c);
 const d=await rowsOf(page,'ar_documents');assert.deepEqual(d.map((x)=>[x.source,x.file_path,x.kind,x.status]),[['upload',PIC,'image','new']]);assert.match(await says(page,c),/وصلت الفواتير ✓/);
 const line={n:1,paper:'x',qty:1,disc:0,exp:'082029',id:1060,name:'ITEM ONE 14TAB',total:300};
 await page.evaluate(([p,l])=>{window.__tables.ar_invoice_reviews=[{id:30,batch:'b',ord:1,supplier:'مورد تجربة',doc_no:'777001',total:300,photos:[{p}],lines:[l],notes:[],answers:{},status:'ready',created_at:new Date().toISOString()}]},[PIC,line]);
 await page.evaluate(()=>window.AskerAskOps.tick());await wait(page,c,/وافق ودخّلها/);s=await says(page,c);assert.match(s,/فاتورة شراء/);assert.match(s,/777001/);
 await go(page,c);assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'approved');
 // the same photo asked again: nothing is entered twice
 await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].status='entered'});
 const e=await propose(page,{kind:'paper',doc:'purchase',photos:[PIC]},'دخّلها تاني');assert.ok(!(await page.$(e+' [data-op-go]')));assert.equal((await rowsOf(page,'ar_documents')).length,1);
});

run('Ask photo: a paper bought for a customer. One press writes the sale and the payment behind the purchase, then approves it; each step says where it stands',async({page})=>{
 await boot(page);await page.evaluate((r)=>{window.__tables.ar_documents=[];window.__tables.ar_invoice_reviews=[r]},review());
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102],paid:950,box:'insta',photos:[PIC]},'ادخلها متنوع لعميل تجربة ب وادفع 950 انستا');
 let s=await says(page,c);assert.match(s,/فاتورة لحساب عميل/);assert.match(s,/مورد تجربة/);assert.match(s,/777001/);assert.match(s,/999\.5/);assert.match(s,/عميل تجربة ب/);assert.match(s,/1[ ,٬]?000/,'sold in whole pounds');assert.match(s,/950/);
 assert.match(s,/خالص|ليه|عليه/);assert.equal(await page.$$eval(c+' .ak-steps li',(x)=>x.length),4);assert.ok(await fits(page));await shot(page,'photo-round-phone');
 assert.deepEqual([await rowsOf(page,'ar_temp_sales'),(await rowsOf(page,'ar_invoice_reviews'))[0].status],[[],'ready'],'nothing before his press');
 // without a payment: two steps; back to the amount he said
 await page.fill(c+' [data-op-f="paid"]','');await page.dispatchEvent(c+' [data-op-f="paid"]','change');await page.waitForFunction((x)=>document.querySelectorAll(x+' .ak-steps li').length===2,c);
 await page.fill(c+' [data-op-f="paid"]','950');await page.dispatchEvent(c+' [data-op-f="paid"]','change');await page.waitForFunction((x)=>document.querySelectorAll(x+' .ak-steps li').length===4,c);
 await go(page,c);
 const t=await rowsOf(page,'ar_temp_sales'),sale=t.find((x)=>x.kind==='sale'),pay=t.find((x)=>x.kind==='payment');assert.equal(t.length,2);
 assert.deepEqual([sale.customer_id,sale.total,sale.paid,sale.items],[102,1000,null,[{c:1,n:'أصناف متنوعة',u:'pack',q:1000,p:1,after:900,doc:'777001',v:31}]]);
 assert.deepEqual([pay.customer_id,pay.total,pay.paid,pay.pay_box,pay.items[0].after],[102,0,950,11,sale.id],'the payment waits for its sale');assert.ok(sale.robot_ask_at&&pay.robot_ask_at);
 assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'approved');assert.equal((await rowsOf(page,'ar_documents')).length,1,'the photo is in the archive');
 const order=await page.evaluate(()=>window.__fakeWrites.map((w)=>w.table).filter((x)=>/temp_sales|invoice_reviews/.test(x||'')));assert.deepEqual([order[0],order[order.length-1]],['ar_temp_sales','ar_invoice_reviews'],'the approval is the last thing');
 assert.match(await says(page,c),/الروبوت شغال عليها بالترتيب/);await shot(page,'photo-round-on-phone');
 const step=async(f)=>{await page.evaluate(f);await page.evaluate(()=>window.AskerAskOps.tick())},marks=()=>page.$$eval(c+' .ak-walk li',(x)=>x.map((y)=>y.className.replace('ak-s-','')).join(' '));
 await step(()=>{window.__tables.ar_invoice_reviews[0].status='entered';window.__tables.ar_temp_sales[0].status='entered'});await page.waitForFunction((x)=>document.querySelectorAll(x+' .ak-s-ok').length===2,c,{timeout:20000});
 await step(()=>{const p=window.__tables.ar_temp_sales.find((x)=>x.kind==='payment');p.status='entered';window.__tables.ar_transfers.push({id:5,sale_id:p.id,status:'done'})});await wait(page,c,/الدورة كلها خلصت/);assert.equal(await marks(),'ok ok ok ok');await shot(page,'photo-round-done-phone');
});

run('Ask photo: the round is taken back while the purchase has not started; one that went on elsewhere is refused and leaves no bill behind',async({page})=>{
 await boot(page);await page.evaluate((r)=>{window.__tables.ar_documents=[];window.__tables.ar_invoice_reviews=[r]},review());
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102],paid:950,box:'vodafone'},'ادخلها متنوع');await go(page,c);
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await wait(page,c,/اتلغت|رجعت|ما اتنفذ/);
 assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'ready');assert.ok((await rowsOf(page,'ar_temp_sales')).every((x)=>x.status==='cancelled'));
 const d=await propose(page,{kind:'buyfor',review:900,customers:[102]},'تاني');await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].status='entering'});const before=(await rowsOf(page,'ar_temp_sales')).length;
 await page.click(d+' [data-op-go]');await wait(page,d,/ماشية في الفواتير خلاص/);assert.equal((await rowsOf(page,'ar_temp_sales')).filter((x)=>x.status!=='cancelled').length,0);assert.ok((await rowsOf(page,'ar_temp_sales')).length>=before);
 // over his limit: asked before the press
 await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].status='ready'});
 const e=await propose(page,{kind:'buyfor',review:900,customers:[101],paid:950},'لعميل أ');assert.match(await says(page,e),/هيعدّي الحد بـ 800 ج/,'the limit is looked at when the sale is saved, before his payment');assert.equal(await off(page,e),true);
});

run('Ask photo: the line cuts before the approval, and bills an earlier press left behind: never two sales, never a payment alone',async({page})=>{
 await boot(page);await page.evaluate((r)=>{window.__tables.ar_documents=[];window.__tables.ar_invoice_reviews=[r]},review());
 const on=async()=>(await rowsOf(page,'ar_temp_sales')).filter((x)=>x.status==='pending').map((x)=>x.kind).sort().join();
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102],paid:950,box:'insta',photos:[PIC]},'ادخلها متنوع');
 // the approval itself is the one that does not get through: everything before it is written
 await page.evaluate(()=>{window.__fakeLost=(t,op,v)=>t==='ar_invoice_reviews'&&op==='update'&&v.status==='approved'});
 await page.click(c+' [data-op-go]');await wait(page,c,/ما وصلتش السيستم/);assert.equal(await on(),'','not approved: the two bills are taken back');assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'ready');
 // what a page closed in the middle leaves: another press's two bills behind the same purchase
 await page.evaluate(()=>{window.__fakeLost=null;const at=new Date(Date.now()-600000).toISOString(),b={customer_id:102,sold_at:at,status:'pending'};window.__tables.ar_temp_sales.push({...b,id:'old-sale',kind:'sale',total:1000,items:[{c:1,q:1000,p:1,after:900}]},{...b,id:'old-pay',kind:'payment',total:0,paid:950,items:[{c:1,q:1,p:0,after:'old-sale'}]})});
 await page.click(c+' [data-op-go]');await wait(page,c,/الروبوت شغال عليها بالترتيب/);assert.equal(await on(),'payment,sale','one sale and one payment');
 assert.deepEqual((await rowsOf(page,'ar_temp_sales')).filter((x)=>/^old/.test(x.id)).map((x)=>x.status),['cancelled','cancelled']);
 assert.match((await rowsOf(page,'ar_temp_sales')).find((x)=>x.kind==='sale'&&x.status==='pending').id,/^b1f00001-0000-4000-8001-000000000384$/,'their numbers come from the purchase and the try');
 const doc=(await rowsOf(page,'ar_documents'))[0];assert.deepEqual([doc.status,doc.doc_no],['kept','777001'],'never «new»: the laptop would prepare the same paper again, item by item');
});

run('Ask photo: sold for more than the paper, bought with no paper, a card that changed, and «approve all» leaves it alone',async({page})=>{
 const r=review(),line=(x)=>({...r.lines[0],info:'بالقيمة من «اسأل السيستم»: فاتورة لعميل، مش بالأصناف.',...x});
 await boot(page);await page.evaluate((x)=>{window.__tables.ar_documents=[];window.__tables.ar_invoice_reviews=[x]},{...r,photos:[],lines:[line({qty:1200})]});
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102]},'اشتريتها من غير ورقة وبيعها بـ 1200');const s=await says(page,c);assert.match(s,/من غير ورقة/);assert.doesNotMatch(s,/777001/);assert.match(s,/999\.5/);assert.match(s,/1[ ,٬]?200/);assert.ok(await fits(page));await shot(page,'photo-round-more-phone');
 await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].total=500});await page.click(c+' [data-op-go]');await wait(page,c,/اتغيّر بعد ما الكارت اترسم/);assert.equal((await rowsOf(page,'ar_temp_sales')).length,0);
 await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].total=999.5});
 const d=await propose(page,{kind:'invoice'},'اعتمد الفواتير');assert.match(await says(page,d),/مفيش/,'the customer’s purchase does not go without its sale');
 await page.click(c+' [data-op-go]');await wait(page,c,/الروبوت شغال عليها بالترتيب/);const t=await rowsOf(page,'ar_temp_sales');assert.deepEqual([t.length,t[0].total,t[0].items[0].q],[1,1200,1200]);
});

run('Ask photo: pressed twice at the same moment, the robot stands at the purchase, and a purchase approved without its sale',async({page})=>{
 await boot(page);await page.evaluate((r)=>{window.__tables.ar_documents=[];window.__tables.ar_robot_reports=[];window.__tables.ar_invoice_reviews=[r]},review());
 // another phone pressed it a moment ago: its two bills are on their way, so this press writes nothing and takes nothing back
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102],paid:950},'ادخلها متنوع');
 await page.evaluate(()=>{const b={customer_id:102,sold_at:new Date().toISOString(),status:'pending'};window.__tables.ar_temp_sales.push({...b,id:'b1f00001-0000-4000-8000-000000000384',kind:'sale',total:1000,items:[{c:1,q:1000,p:1,after:900}]},{...b,id:'b1f00002-0000-4000-8000-000000000384',kind:'payment',total:0,paid:950,items:[{c:1,q:1,p:0,after:'b1f00001-0000-4000-8000-000000000384'}]})});
 await page.click(c+' [data-op-go]');await wait(page,c,/اتداس عليها/);assert.deepEqual((await rowsOf(page,'ar_temp_sales')).map((x)=>x.status),['pending','pending']);assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'ready');
 // the robot's open stop on the purchase is said on this card too
 await page.evaluate(()=>{window.__tables.ar_temp_sales.length=0});await page.click(c+' [data-op-go]');await wait(page,c,/الروبوت شغال عليها بالترتيب/);
 await page.evaluate(()=>{window.__tables.ar_robot_reports.push({id:1,ref_id:'card:900:stop',status:'open'});return window.AskerAskOps.tick()});await wait(page,c,/الروبوت واقف عند الشرا/);assert.ok(await fits(page));await shot(page,'photo-round-held-phone');await page.setViewportSize({width:1366,height:768});assert.ok(await fits(page));await shot(page,'photo-round-held-wide');await page.setViewportSize({width:412,height:915});
 await page.evaluate(()=>{window.__tables.ar_robot_reports[0].status='answered';return window.AskerAskOps.tick()});await wait(page,c,/الروبوت شغال عليها بالترتيب/);
 // approved alone from the invoices screen: the customer's sale was never written, and the card says so
 await page.evaluate((r)=>{window.__tables.ar_temp_sales.length=0;window.__tables.ar_invoice_reviews=[{...r,status:'approved'}]},review());
 const d=await propose(page,{kind:'buyfor',review:900,customers:[102]},'تاني');assert.match(await says(page,d),/اتوافق عليه لوحده/);
});

run('Ask photo: what an earlier card of the same paper left behind is cleared; a purchase approved alone from the invoices screen drops its old bills',async({page})=>{
 const at=new Date(Date.now()-3600000).toISOString(),b={customer_id:102,sold_at:at,status:'pending'},bill=(id,after,v)=>[{...b,id:'s'+id,kind:'sale',total:900,items:[{c:1,q:900,p:1,after,doc:'777001',v}]},{...b,id:'p'+id,kind:'payment',total:0,paid:900,items:[{c:1,q:1,p:0,after:'s'+id}]}];
 // 899 was taken back and the paper asked for again (900); 898 is another supplier's paper with the same number, on its way now
 await boot(page);await page.evaluate(([r,l])=>{window.__tables.ar_documents=[];window.__tables.ar_robot_reports=[];window.__tables.ar_invoice_reviews=r;window.__tables.ar_temp_sales.push(...l)},[[review(),review({id:899,status:'cancelled'}),review({id:898,status:'approved'})],[...bill(899,899,31),...bill(898,898,40)]]);
 const on=async()=>(await rowsOf(page,'ar_temp_sales')).filter((x)=>x.status==='pending').map((x)=>x.id.slice(0,8)).sort().join();
 const c=await propose(page,{kind:'buyfor',review:900,customers:[102],paid:950},'ادخلها متنوع');await page.click(c+' [data-op-go]');await wait(page,c,/الروبوت شغال عليها بالترتيب/);
 assert.equal(await on(),'b1f00001,b1f00002,p898,s898','the old card’s two bills are taken back, the other paper’s stay');
 // the net dropped before the approval: two bills wait behind a card that still waits. He approves it alone from «مراجعة الفواتير»
 await page.evaluate((x)=>{window.__tables.ar_invoice_reviews=[x];for(const t of window.__tables.ar_temp_sales)t.sold_at=new Date(Date.now()-600000).toISOString()},review({total:500,lines:[{...review().lines[0],qty:500,total:500,info:'بالقيمة من «اسأل السيستم»: فاتورة لعميل، مش بالأصناف.'}]}));
 // the screen itself is another tab: its buttons are pressed where they are
 const press=(x)=>page.evaluate((x)=>document.querySelector(x).click(),x);await page.evaluate(()=>window.AskerInvReview.open());await page.waitForSelector('[data-rv="900"]',{state:'attached',timeout:8000});if(!(await page.$('[data-rv-approve="900"]')))await press('[data-rv="900"] [data-rv-toggle]');
 assert.match(await page.$eval('[data-rv="900"]',(x)=>x.textContent),/دي فاتورة لعميل/);await press('[data-rv-approve="900"]');await page.waitForFunction(()=>window.__tables.ar_invoice_reviews[0].status==='approved');
 assert.equal(await on(),'p898,s898','nothing of the old amounts is typed after it');
});
