// «أجزا» المرحلة 3 (2026-12-07): شاشة «فواتير مشتريات» (Ctrl+P) و«مرتجع مشتريات» في agza.html. الدفتر (/rest/v1) مزيّف في الذاكرة
// بأصناف وموردين مصنوعين: مفيش PostgreSQL ولا أي طلب بره. بيجرب: رقم الفاتورة ← التاريخ ← المورد برقمه بـ Enter، السطر جوه الجدول
// (الكمية ← الخصم من آخر شرا ← الصلاحية MMYYYY)، عمود البونص بدوسة على عنوانه، سؤال الصلاحية القريبة، «−» إشعار، I سعر جديد، البحث
// بالاسم، الفاتورة بتفضل بعد ما الصفحة تتقفل، Esc «انهاء» باجمالي قيمة الفاتورة والفرق، اللي اتبعت للدفتر، والمرتجع من صلاحيات المخزن
// ومايعدّيش الموجود. و«تعديل» الفاتورة المحفوظة (2026-12-10): من «بحث» ← «تعديل الفاتورة»، السطر اللي رجع مقفول، تعديل ومسح وإضافة، و«انهاء»
// بالإجمالي قبل التعديل، وShift+X. و«حذف الفاتورة» (نفس اليوم): «لا» مابيبعتش، السبب لو مابتتمسحش في الشباك، والممسوحة مابتتلاقيش.
// AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const cairoDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date());

// الدفتر المزيّف: أصناف وموردين مصنوعين (مش من الصيدلية)، وكل فاتورة بتتسجّل
function fakeBooks(){
  const db={bag:[],bagAdds:[],items:[
    {id:1,name_en:'MISC ITEMS',name_ar:'أصناف متنوعة',pack_parts:1,price:1,pass_through:true,track_stock:false,active:true,onhand:0,has_expiry:null,last:null,batches:{}},
    {id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:3,price:30,pass_through:false,track_stock:true,active:true,onhand:15,has_expiry:true,
      last:{day:'2026-11-20',supplier_id:10001,supplier:'مخزن تجربة',same_supplier:true,price:30,packs:5,bonus:1,pack_cost:22.5,disc:25},
      batches:{1:[{batch_id:11,expiry:'2027-03-28',qty:6},{batch_id:12,expiry:'2028-01-28',qty:9}],2:[]}},
    {id:203,name_en:'DEMOSYRUP 100ML',name_ar:'ديمو شراب',pack_parts:1,price:10,pass_through:false,track_stock:true,active:true,onhand:0,has_expiry:null,last:null,batches:{1:[],2:[]}},
    {id:204,name_en:'DEMONEG CREAM',name_ar:'ديمو كريم',pack_parts:1,price:20,pass_through:false,track_stock:true,active:true,onhand:-2,negative:true,has_expiry:false,last:null,batches:{1:[],2:[]}}],
    sups:[{id:10001,name:'مخزن تجربة',legacy_id:'9001',kind:'warehouse',active:true,short:'DMX'},{id:10002,name:'شركة تجربة',legacy_id:'9002',kind:'company',active:true,short:'DMX2'},{id:10003,name:'DMX موزع تجربة',legacy_id:'9003',kind:'warehouse',active:true,short:'ZZ'}],
    locs:[{id:1,name:'Main - الرئيسي',is_default_sale:true},{id:2,name:'مخزن انتظار تجربة',is_default_sale:false}],
    buys:[],backs:[],calls:[],po:{10001:[203]},edits:[],block:null,dels:[],delBlock:null,retEdits:[],retDels:[],retBlock:null,gone:false,slow:0};
  const item=id=>db.items.find(i=>i.id===Number(id));
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams,m=req.method();
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(m+' '+p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/locations')return json(200,db.locs);
    if(p==='/suppliers'){
      const or=sp.get('or'),and=sp.get('and');let rows=db.sups;
      const sh=sp.get('short');
      if(or){const t=/legacy_id\.eq\.(\d+)/.exec(or)[1];rows=rows.filter(s=>s.legacy_id===t||String(s.id)===t)}
      else if(sh){const t=/^ilike\.(.*)\*$/.exec(sh)[1].toUpperCase();rows=rows.filter(s=>s.short&&s.short.toUpperCase().startsWith(t)).sort((a,b)=>a.short.localeCompare(b.short))}
      else if(and){const ts=[...and.matchAll(/name\.ilike\.\*(.*?)\*/g)].map(x=>x[1].toLowerCase());rows=rows.filter(s=>ts.every(t=>s.name.toLowerCase().includes(t)))}
      return json(200,rows);
    }
    if(p==='/rpc/purchase_item'){if(db.slow)await new Promise(ok=>setTimeout(ok,db.slow));const q=String(body.q).trim(),it=/^\d+$/.test(q)&&item(q==='6220000000204'||q==='100203'?'203':q);
      if(!it)return json(200,null);
      return json(200,{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,unit_name:'شريط',price:it.price,active:it.active,track_stock:it.track_stock,
        pass_through:it.pass_through,onhand:it.onhand,has_expiry:it.has_expiry,last:it.last,batches:it.batches[body.p_location||1]||[],
        supplier:it.id===201?'مخزن تجربة':null,negative:!!it.negative})}
    // رقم فاتورة المورد اتدخل قبل كده؟ (ph.purchase_doc_used)
    // «الأصناف المطلوبة من هذا المورد» (ph.purchase_po_items): مخزن تجربة عليه طلبية بالشراب
    if(p==='/rpc/purchase_po_items')return json(200,db.po[body.p_supplier]||[]);
    if(p==='/rpc/purchase_doc_used'){const i=db.buys.findIndex(b=>b.supplier_id===body.p_supplier&&b.supplier_doc_no===String(body.p_doc).trim());return json(200,i<0?null:'PI-'+(i+1))}
    // «تصفية مشتريات» اللي بتتفتح بعد «هل تود سداد هذه الفاتورة؟»
    if(p==='/rpc/cash_accounts_list')return json(200,[{id:1,name:'الخزنة',tab:'safe',active:true}]);
    if(p==='/rpc/supplier_unsettled')return json(200,{balance:95,rows:db.buys.map((b,i)=>({doc_type:'purchase',doc_id:i+1,no:b.supplier_doc_no,day:b.invoice_date,value:b.net_total,total:b.net_total}))});
    // كارت الصنف («بيانات الصنف» من شباك I)
    if(p==='/items'){const it=item((sp.get('id')||'').replace('eq.',''));return json(200,it?[{id:it.id,name_en:it.name_en,name_ar:it.name_ar,public_price:it.price,pack_parts:it.pack_parts,active:true,track_stock:true}]:[])}
    if(p==='/categories'&&db.cats)return json(200,db.cats);
    if(p==='/categories'||p==='/item_barcodes'||p==='/item_contents'||p==='/main_categories')return json(200,[]);
    // الرصيد في مخزن (ph.v_stock): «حصر البحث عن صنف فى المخزن المختار فقط» في المرتجع
    if(p==='/v_stock'){const loc=Number((sp.get('location_id')||'').replace('eq.','')),and=sp.get('and')||'',ids=(sp.get('item_id')||'').match(/^in\.\((.*)\)$/);
      const ts=[...and.matchAll(/name_en\.ilike\.(\*?)([^,*]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()})),rows=[];
      db.items.forEach(i=>{if(ids&&!ids[1].split(',').map(Number).includes(i.id))return;if(!ts.every(({mid,t})=>[i.name_en,i.name_ar||''].some(n=>mid?n.toLowerCase().includes(t):n.toLowerCase().startsWith(t))))return;
        (i.batches[loc]||[]).forEach(b=>{if(b.qty>0)rows.push({item_id:i.id,qty_units:b.qty})})});
      return json(200,rows)}
    if(p==='/v_item_list'){
      const and=sp.get('and')||'',ts=[...and.matchAll(/name_en\.ilike\.(\*?)([^,*]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()}));
      const ids=(sp.get('id')||'').match(/^in\.\((.*)\)$/);
      let rows=db.items.filter(i=>i.active&&(!ids||ids[1].split(',').map(Number).includes(i.id))&&ts.every(({mid,t})=>[i.name_en,i.name_ar||''].some(n=>mid?n.toLowerCase().includes(t):n.toLowerCase().startsWith(t))));
      // السعر من / الى والفئة والمورد (find.js)، والقايمة بتكمّل بـoffset
      for(const f of sp.getAll('public_price')){const [,op,v]=/^(eq|gte|lte)\.(.+)$/.exec(f);rows=rows.filter(i=>op==='eq'?i.price===Number(v):op==='gte'?i.price>=Number(v):i.price<=Number(v))}
      for(const k of ['category','supplier']){const v=sp.get(k);if(v)rows=rows.filter(i=>'eq.'+i[k]===v)}
      rows=rows.slice(Number(sp.get('offset')||0)).slice(0,Number(sp.get('limit')||1000));
      return json(200,rows.map(i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,public_price:i.price,pack_parts:i.pack_parts,onhand_units:i.onhand,supplier:i.supplier,category:i.category})));
    }
    // الحفظ بقواعد الدفتر (ph.save_purchase): سعر غير سعر الكارت من غير set_price مرفوض، والإجمالي = اللي اتكتب في «انهاء»
    // «حقيبة اللواصق» (labels.js) بعد الحفظ
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:[{id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[]}],bag:db.bag});
    if(p==='/rpc/labels_bag_add'){db.bagAdds.push(body.p);body.p.lines.forEach(l=>db.bag.push({id:db.bag.length+1,item_id:l.item_id,name:item(l.item_id).name_en,expiry:l.expiry,packs:l.packs,price:item(l.item_id).price,vendor:'DEMO',src:body.p.src,barcode:String(l.item_id)}));return json(200,{added:body.p.lines.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_clear'){const n=db.bag.length;db.bag=[];return json(200,{removed:n,in_bag:0})}
    if(p==='/rpc/save_purchase'){const s=body.p;
      if(db.buys.some(b=>b.client_uuid===s.client_uuid))return json(200,{purchase_id:1,no:'PI-1',total:s.net_total,repeat:true});
      for(const l of s.lines){const it=item(l.item_id);if(!l.set_price&&it.price!=null&&l.price!==it.price)return json(400,{message:`سعر ${it.name_en} في الكارت اتغيّر (${it.price} بدل ${l.price}): راجع الفاتورة واحفظ تاني`})}
      // نفس رقم فاتورة المورد لنفس المورد: مرفوض إلا لو اتقال «نعم» على «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» (dup_ok)
      const di=db.buys.findIndex(b=>b.supplier_id===s.supplier_id&&b.supplier_doc_no===s.supplier_doc_no);
      if(di>=0&&!s.dup_ok)return json(400,{message:`فاتورة المورد رقم ${s.supplier_doc_no} اتسجلت قبل كده على مخزن تجربة (فاتورتنا PI-${di+1})`});
      db.buys.push(s);
      return json(200,{purchase_id:db.buys.length,no:'PI-'+db.buys.length,total:s.net_total,repeat:false,return_no:s.lines.some(l=>l.returned)?'PR-'+db.buys.length:null})}
    // «بحث» عن فاتورة محفوظة (ph.purchase_find): بالكود بالظبط، وبعدين جزء منه، وفاضي = آخر الفواتير
    if(p==='/rpc/purchase_find'){const f=body.p,q=String(f.q||'').trim().toLowerCase(),back=f.kind==='purchase_return';
      const all=(back?db.backs:db.buys).map((s,i)=>({id:i+1,gone:back?db.retDels.some(x=>x.return_id===i+1):db.dels.some(x=>x.purchase_id===i+1),code:back?s.credit_note_no:s.supplier_doc_no,our_no:(back?'PR-':'PI-')+(i+1),day:s.invoice_date||cairoDay(),supplier_id:s.supplier_id,supplier:db.sups.find(x=>x.id===s.supplier_id).name,value:s.net_total})).reverse();
      all.splice(0,all.length,...all.filter(r=>!r.gone));
      if(!q)return json(200,{how:'last',rows:all});
      let rows=all.filter(r=>r.code.toLowerCase()===q||r.our_no.toLowerCase()===q);if(rows.length)return json(200,{how:'exact',rows});
      rows=all.filter(r=>r.code.toLowerCase().includes(q));return json(200,{how:rows.length?'part':'none',rows})}
    // اشعار المرتجع المحفوظ (بعد آخر تعديل)، و«تعديل مرتجع مشتريات» / «حذف» (ph.purchase_return_edit_load / ph.edit_purchase_return / ph.delete_purchase_return)
    const retNow=id=>{const s=db.backs[id-1],e=db.retEdits.filter(x=>x.return_id===id).pop();return s&&(e||s)};
    const retBatch=(l,loc)=>item(l.item_id).batches[loc||1].find(b=>b.batch_id===l.batch_id);
    if(p==='/rpc/purchase_view'&&body.p_kind==='purchase_return'){const s=retNow(body.p_id);if(!s||db.retDels.some(x=>x.return_id===body.p_id))return json(200,null);
      const lines=s.lines.map(l=>{const it=item(l.item_id);return {code:it.id,name:it.name_en,expiry:retBatch(l,s.location_id).expiry,units:l.packs*it.pack_parts,parts:it.pack_parts,unit_name:'شريط',
        packs:l.packs,price:l.price,disc:l.disc,total:Math.round(l.packs*l.price*(100-l.disc)*(100-l.disc2)/100)/100}});
      return json(200,{kind:'purchase_return',id:body.p_id,code:s.credit_note_no,our_no:'PR-'+body.p_id,day:s.return_date,supplier:'مخزن تجربة',supplier_no:'9001',location:'Main - الرئيسي',
        by:'م. طاهر',at:s.return_date+' 10:00',total:s.net_total,adjust:0,settled:false,source:'ph',edit_block:db.retBlock,edits:db.retEdits.filter(e=>e.return_id===body.p_id).length,lines})}
    if(p==='/rpc/purchase_return_edit_load'){const s=retNow(body.p_id);if(!s)return json(400,{message:'اشعار المرتجع ده مش موجود'});
      const lines=s.lines.map(l=>{const it=item(l.item_id),b=retBatch(l,s.location_id);return {item_id:it.id,name:it.name_en,ar:it.name_ar,parts:it.pack_parts,unit:'شريط',batch_id:l.batch_id,
        expiry:b.expiry,units:l.packs*it.pack_parts,packs:l.packs,price:l.price,disc:l.disc,have:l.packs*it.pack_parts+b.qty,card_price:it.price,onhand:it.onhand}});
      return json(200,{id:body.p_id,no:'PR-'+body.p_id,code:s.credit_note_no,day:s.return_date,location_id:s.location_id||1,location:'Main - الرئيسي',
        supplier:{id:10001,name:'مخزن تجربة',no:'9001'},total:s.net_total,adjust:0,settled:false,lines})}
    if(p==='/rpc/edit_purchase_return'){const s=body.p,old=retNow(s.return_id);db.retEdits.push(s);
      return json(200,{return_id:s.return_id,no:'PR-'+s.return_id,code:s.credit_note_no,total:s.net_total,old_total:old.net_total,changes:2,repeat:false})}
    if(p==='/rpc/delete_purchase_return'){const s=body.p,old=retNow(s.return_id);db.retDels.push(s);
      return json(200,{return_id:s.return_id,no:'PR-'+s.return_id,code:old.credit_note_no,old_total:old.net_total,lines:old.lines.length,deleted:true,repeat:false})}
    // العلب + الأجزاء ÷ أجزاء العلبة زي الدفتر (ph.save_purchase)
    const q=l=>l.packs+(l.units||0)/item(l.item_id).pack_parts;
    if(p==='/rpc/purchase_view'){const s=db.buys[body.p_id-1];if(body.p_kind!=='purchase'||!s||db.dels.some(x=>x.purchase_id===body.p_id))return json(200,null);
      const lines=s.lines.map(l=>({code:l.item_id,name:item(l.item_id).name_en,packs:l.packs,units:l.units||0,parts:item(l.item_id).pack_parts,patch:l.patch||null,bonus:l.bonus,price:l.price,disc:100-(100-l.disc)*(100-l.disc2)/100,
        cost:l.price*(100-l.disc)*(100-l.disc2)/10000,total:Math.round(q(l)*l.price*(100-l.disc)*(100-l.disc2)/100)/100,expiry:l.expiry,returned:!!l.returned}));
      const sum=lines.reduce((a,l)=>a+l.total,0);
      const eds=db.edits.filter(e=>e.purchase_id===body.p_id);
      return json(200,{kind:'purchase',id:body.p_id,code:s.supplier_doc_no,our_no:'PI-'+body.p_id,day:s.invoice_date,supplier:'مخزن تجربة',supplier_no:'9001',location:'Main - الرئيسي',
        note:s.note,by:'م. طاهر',at:s.invoice_date+' 10:00',total:s.net_total,adjust:Math.round((s.net_total-sum)*100)/100,settled:false,
        source:'ph',edit_block:db.block,edits:eds.length,edited_at:eds.length?s.invoice_date+' 11:30':null,edited_by:eds.length?'م. طاهر':null,
        return_no:lines.some(l=>l.returned)?'~'+s.supplier_doc_no:null,ref2:s.ref2||null,extra_discount:s.extra_discount||0,extra_charge:s.extra_charge||0,cost_mode:!!s.cost_mode,lines})}
    // «تعديل» فاتورة محفوظة (ph.purchase_edit_load / ph.edit_purchase): السطور برقمها، والسطر اللي رجع بإشعار متعلّم
    if(p==='/rpc/purchase_edit_load'){const s=db.buys[body.p_id-1];if(!s)return json(400,{message:'الفاتورة دي مش موجودة'});
      const sup=db.sups.find(x=>x.id===s.supplier_id);
      const lines=s.lines.map((l,i)=>({line_id:101+i,item_id:l.item_id,name:item(l.item_id).name_en,ar:item(l.item_id).name_ar,parts:item(l.item_id).pack_parts,unit:'شريط',
        packs:l.packs,units:l.units||0,patch:l.patch||null,bonus:l.bonus,price:l.price,disc:100-(100-l.disc)*(100-l.disc2)/100,expiry:l.expiry,returned:!!l.returned,card_price:item(l.item_id).price,
        has_expiry:item(l.item_id).has_expiry,onhand:item(l.item_id).onhand,cost_exact:l.cost!=null?l.cost:l.price*(100-l.disc)*(100-l.disc2)/10000,
        stockless:!!(item(l.item_id).pass_through||item(l.item_id).track_stock===false)}));   // «فاتورة بالقيمة»: السطر من غير تشغيلة
      const sum=s.lines.reduce((a,l)=>a+Math.round(q(l)*l.price*(100-l.disc)*(100-l.disc2)/100)/100,0);
      return json(200,{id:body.p_id,no:'PI-'+body.p_id,code:s.supplier_doc_no,day:s.invoice_date,location_id:s.location_id||1,supplier:{id:sup.id,name:sup.name,no:sup.legacy_id},
        note:s.note,total:s.net_total,adjust:Math.round((s.net_total-sum)*100)/100,has_return:lines.some(l=>l.returned),ref2:s.ref2||null,extra_discount:s.extra_discount||0,extra_charge:s.extra_charge||0,
        cost_mode:!!s.cost_mode,lines})}
    if(p==='/rpc/edit_purchase'){const s=body.p;db.edits.push(s);
      return json(200,{purchase_id:s.purchase_id,no:'PI-'+s.purchase_id,code:s.supplier_doc_no,total:s.net_total,old_total:db.buys[s.purchase_id-1].net_total,changes:3,return_no:s.lines.some(l=>l.returned)?'PR-9':null,repeat:false})}
    // اللي دخل بالفاتورة وطلع خلاص (ph.purchase_gone)
    if(p==='/rpc/purchase_gone')return json(200,db.gone?db.buys[body.p_id-1].lines.filter(l=>l.packs>0).map(l=>({item_id:l.item_id,name:item(l.item_id).name_en,came:l.packs,gone:900})):[]);
    // «حذف» فاتورة محفوظة (ph.delete_purchase)
    if(p==='/rpc/delete_purchase'){const s=body.p;if(db.delBlock)return json(400,{message:db.delBlock});db.dels.push(s);const b=db.buys[s.purchase_id-1];
      return json(200,{purchase_id:s.purchase_id,no:'PI-'+s.purchase_id,code:b.supplier_doc_no,old_total:b.net_total,lines:b.lines.length,deleted:true,repeat:false})}
    if(p==='/rpc/save_purchase_return'){const s=body.p;db.backs.push(s);
      const tot=s.lines.reduce((a,l)=>a+Math.round(l.packs*l.price*(100-l.disc)*(100-l.disc2)/100),0);
      return json(200,{return_id:db.backs.length,no:'PR-'+db.backs.length,total:s.net_total,lines_total:tot/100,repeat:false})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const rows=()=>page.$$eval('.sa-rows tr',t=>t.map(r=>Object.fromEntries([...r.children].map(c=>[c.dataset.c,c.textContent.trim()]))));
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const focusIs=sel=>page.waitForFunction(s=>document.activeElement&&document.activeElement.matches(s),sel);
    const step=s=>focusIs(`.sa-entry input[data-s="${s}"]`);
    const fits=()=>page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,Math.round(document.querySelector('.sa-keys').getBoundingClientRect().bottom-innerHeight)]);
    const type=async(t,key='Enter')=>{await page.keyboard.type(t);await page.keyboard.press(key)};
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // Ctrl+P يفتح «فواتير مشتريات» بأعمدة فارما فلاي، والمؤشر في «رقم فاتورة المورد»
    await page.keyboard.press('Control+KeyP');
    await page.waitForSelector('#puCode');
    assert.match(await page.textContent('.ag-win-bar b'),/فواتير مشتريات/);
    assert.equal(await page.textContent('.sa-title'),'فاتورة مشتريات');
    assert.deepEqual(await page.$$eval('.pu-grid thead th',h=>h.map(x=>x.textContent)),
      ['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','ضريبة','خصم أساسي','خصم إضافي','التكلفة','الصلاحية','رقم التشغيلة','بونص','إجمالي التكلفة']);
    await focusIs('#puDoc');
    assert.equal(await page.inputValue('#puDay'),cairoDay().split('-').reverse().join('/'),'التاريخ جاهز بالنهارده');
    // «مساحة الأصناف قد فارما فلاي» (2026-12-12): جدول الأصناف ~45% من الشباك زي فارما فلاي (وكان هنا ~35%)
    const share=await page.evaluate(()=>{const w=document.querySelector('.ag-win').getBoundingClientRect(),g=document.querySelector('.ag-win .pu-grid').getBoundingClientRect();return Math.round(g.height/w.height*100)/100});
    // 2026-12-14 «الشاشة الرئيسية قطعة واحدة»: سطر الحالة بقى جوه الشاشة، فالشباك أقصر بطوله
    assert.ok(share>=0.41,'جدول المشتريات صغير: '+share);

    // صنف قبل المورد: لأ
    await page.click('#puCode');await type('201');await msgHas(/اختار المورد الأول/);await focusIs('#puSup');

    // رقم الفاتورة ← Enter ← التاريخ ← Enter ← المورد برقمه ← Enter: اسمه بيظهر والمؤشر في الكود
    await page.click('#puDoc');await type('T-100');await focusIs('#puDay');await page.keyboard.press('Enter');await focusIs('#puSup');
    await type('9001');await focusIs('#puCode');
    assert.equal(await page.textContent('#puSupName'),'مخزن تجربة');
    await type('99999');await msgHas(/مفيش صنف بالكود 99999/);await focusIs('#puCode');   // بتتشال أول ما الصنف الصح ينزل (تحت)

    // السطر جوه الجدول: الكود ← الكمية (1 جاهزة) ← الخصم جاهز من آخر شرا (25) ← الصلاحية 052028 ← سطر جديد
    await type('201');await step('qty');
    await page.waitForFunction(()=>!/مفيش صنف/.test(document.querySelector('.sa-msg').textContent));
    assert.match(await page.textContent('.sa-info'),/آخر شرا 20\/11\/2026 من مخزن تجربة بخصم 25%/);
    assert.match(await page.textContent('.sa-info'),/سعر البيع 30\.00/,'زي مربع فارما فلاي: سعر البيع');
    assert.match(await page.textContent('.sa-info'),/المورد الاساسى مخزن تجربة/,'والمورد الأساسي');
    await type('2');await step('d1');
    assert.equal(await page.inputValue('.sa-entry input[data-s="d1"]'),'25');
    assert.equal(await page.isDisabled('.sa-entry input[data-s="d2"]'),true,'الخصم الإضافي مقفول لحد ما عنوانه يتداس');
    await page.keyboard.press('Enter');await step('x');
    await type('5/2028');await nRows(1);await focusIs('#puCode');
    let r=await rows();
    assert.deepEqual([r[0].n,r[0].code,r[0].qty,r[0].price,r[0].d1,r[0].cost,r[0].x,r[0].total],['1','201','2','30.00','25','22.500','05/2028','45.00']);
    // «المساحات صغيرة برضه» (2026-12-12): سطر واحد واطي زي فارما فلاي، واسم الصنف واخد عرض (الخانات قد أرقامها)
    const tall=await page.$eval('.sa-rows tr',x=>Math.round(x.getBoundingClientRect().height)),nameW=await page.$eval('.pu-grid thead th:nth-child(3)',x=>Math.round(x.getBoundingClientRect().width));
    // 2026-12-14 طلبه: «عرض الصنف فى الفاتورتين ممكن يزيد ٣ مل … مع تضخيم الكتابه» (كان ≤30 من 12-12): سطر واحد، أعلى 3 مللي
    assert.ok(tall>=34&&tall<=44,'سطر المشتريات: '+tall);assert.ok(nameW>=250,'عمود اسم الصنف ضيق: '+nameW);
    assert.equal(await page.textContent('.sa-total strong'),'45.00');
    // «إجمالى سعر الجمهور» في مربع زي «المجموع» جنبه، وتحته «نسبة الخصم الصافية» (طلبه 2026-12-14)؛ «المجموع» فاضل أول .sa-total
    assert.equal(await page.textContent('.pu-pubt small'),'إجمالى سعر الجمهور');
    assert.equal(await page.textContent('.pu-pubt [data-v="pub"]'),'60.00');
    assert.equal(await page.textContent('.pu-pubt [data-v="np"]'),'25.00%');
    assert.equal(await page.$('.pu-vat [data-v="pub"]'),null,'مش مكرر في السطر الرفيع');
    const boxes=await page.$$eval('.sa-under > .sa-total',b=>b.map(x=>{const r=x.getBoundingClientRect();return [x.classList.contains('pu-pubt'),Math.round(r.left),Math.round(r.top)];}));
    assert.ok(boxes.length===2&&boxes[1][0]&&boxes[1][1]<boxes[0][1]&&boxes[1][2]===boxes[0][2],'مربع الجمهور على شمال «المجموع» في نفس الصف: '+JSON.stringify(boxes));

    // الصفحة اتقفلت قبل الحفظ: الفاتورة بتتشال على جنب وفارما فلاي بيسأل عليها. «لا» ← «هل تريد حذف الفواتير الغير مكتملة؟» ← «لا» = بتفضل
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await page.keyboard.press('Control+KeyP');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/تم العثور على فواتير شراء لم يتم حفظها بشكل صحيح، هل تريد تحميل هذه الفواتير؟/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>/هل تريد حذف الفواتير الغير مكتملة؟/.test((document.querySelector('.sa-pop[data-name="ask"]')||{}).textContent||''));
    await page.keyboard.press('KeyN');await noPop();await nRows(0);
    // تاني مرة الشاشة تتفتح بتسأل تاني: «نعم» ← «اختار فاتورة مشتريات للتحميل» ← Enter «تحميل»
    await page.click('.ag-close');await page.waitForFunction(()=>!document.querySelector('.ag-win'));
    await page.keyboard.press('Control+KeyP');await pop('ask');await page.keyboard.press('Enter');await pop('aside');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="aside"] tbody tr td',t=>t.map(x=>x.textContent)),['T-100',cairoDay().split('-').reverse().join('/'),'مخزن تجربة','1','45.00']);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-aside-1366.png')})}
    await page.keyboard.press('Enter');await noPop();await nRows(1);await focusIs('#puCode');
    assert.equal(await page.inputValue('#puDoc'),'T-100');assert.equal(await page.textContent('#puSupName'),'مخزن تجربة');

    // «المخزن» في فاتورة الشرا زي فارما فلاي: الافتراضي مختار، ونختار مخزن تاني
    assert.equal(await page.textContent('#puLoc'),'Main - الرئيسي');
    await page.click('[data-key="loc"]');await pop('loc');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await noPop();
    assert.equal(await page.textContent('#puLoc'),'مخزن انتظار تجربة','في الفاتورة المخزن بيتغيّر حتى وفيها سطور');
    // عنوان «بونص» بدوسة: * والمؤشر بيقف عنده. صنف من غير شرا قبل كده: الخصم 0 و«أول مرة يتشري»
    await page.click('th[data-col="bonus"]');
    assert.equal(await page.textContent('th[data-col="bonus"]'),'بونص *');
    await page.click('#puCode');await type('203');await step('qty');
    assert.match(await page.textContent('.sa-info'),/أول مرة يتشري/);
    await type('3');await step('d1');await type('10');await step('x');
    await type('');await msgHas(/له تاريخ صلاحية/);       // «له تاريخ» مش معروف: الصلاحية لازم
    await type('122030');await step('bonus');await type('1');await nRows(2);
    r=await rows();assert.deepEqual([r[1].qty,r[1].d1,r[1].cost,r[1].x,r[1].bonus,r[1].total],['3','10','9.000','12/2030','1','27.00']);

    // صلاحية أقل من سنة: سؤال فارما فلاي، و«نعم» عليها المؤشر
    const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+3);const near=String(d.getMonth()+1).padStart(2,'0')+d.getFullYear();
    await type('201');await step('qty');await page.keyboard.press('Enter');await step('d1');await page.keyboard.press('Enter');await step('x');
    await type(near);await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متبقى على انتهاء صلاحيته 3 شهر/);
    await page.keyboard.press('Enter');await step('bonus');await page.keyboard.press('Enter');await nRows(3);

    // «−» على السطر المختار (الأخير): إشعار بيرجع للمورد على نفس الفاتورة
    await page.keyboard.press('Minus');await pop('ask');await page.keyboard.press('KeyY');await noPop();
    await page.waitForSelector('.sa-rows tr.back');
    assert.match(await page.textContent('.sa-rows tr.back'),/إشعار: بيرجع للمورد/);
    assert.match(await page.textContent('.sa-sub'),/الإشعار -22\.50/);

    // I على سطر الشراب: سعر جديد 12 ← «حفظ السعر الجديد؟» نعم ← السطر بالسعر الجديد والتكلفة اتحسبت تاني
    // زي فارما فلاي: المؤشر على السطر الفاضي (مفيش سطر متعلّم)، سهم لفوق مرة = آخر سطر، ومرتين = سطر الشراب
    assert.equal(await page.$('.sa-rows tr.on'),null,'بعد السطر الجديد المؤشر على السطر الفاضي');
    await page.keyboard.press('ArrowUp');assert.equal(await page.getAttribute('.sa-rows tr.on','data-i'),'2');
    await page.keyboard.press('ArrowUp');await page.keyboard.press('KeyI');await pop('price');
    await page.fill('.sa-pop[data-name="price"] [data-p]','12');await page.keyboard.press('Enter');
    await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/حفظ السعر الجديد 12\.00/);await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[1].price,r[1].total],['12.00 جديد','32.40']);
    // «جرد الصنف (U)» زي فارما فلاي: «هل تريد جرد هذا الصنف» ← «لا» مايعملش حاجة، «نعم» شاشة الجرد على الصنف ده، والفاتورة بتفضل
    await page.keyboard.press('KeyU');await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تريد جرد هذا الصنف DEMOSYRUP 100ML؟/);
    await page.keyboard.press('KeyN');await noPop();await nRows(3);
    await page.keyboard.press('KeyU');await pop('ask');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>!document.querySelector('.pu-grid')&&/جرد/.test((document.querySelector('.ag-win')||{}).textContent||''));
    await page.keyboard.press('Control+KeyP');await page.waitForSelector('.pu-grid');await nRows(3);
    r=await rows();assert.deepEqual([r[1].price,r[1].total],['12.00 جديد','32.40'],'الفاتورة رجعت زي ما هي');
    // زي فارما فلاي: الفاتورة كانت مفتوحة ورا الجرد وجت قدام بحالتها، والجرد لسه مفتوح وراها، والمختار لسه سطر الشراب
    assert.match(await page.textContent('#agTabs'),/جرد المخزون/,'الجرد لسه مفتوح');
    // «بيانات الصنف ( I )» زي فارما فلاي: شباك I فيه زرار كارت الصنف كله، والفاتورة بتفضل
    await page.keyboard.press('KeyI');await pop('price');await page.click('.sa-pop[data-name="price"] [data-card]');
    await page.waitForSelector('.ag-win[data-kind="items"] .it-cardwrap [data-f="name_en"]');
    assert.equal(await page.inputValue('.it-cardwrap [data-f="name_en"]'),'DEMOSYRUP 100ML');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-itemcard-1366.png')})}
    await page.keyboard.press('Control+KeyP');await page.waitForSelector('.pu-grid');await nRows(3);
    await page.focus('#puCode');   // الفاتورة رجعت بحالتها: المؤشر لسه على سطر الشراب
    // Shift+I زي فارما فلاي: «بيانات صنف» للسطر اللي عليه المؤشر على طول
    await page.keyboard.press('Shift+KeyI');await page.waitForSelector('.ag-win[data-kind="items"] .it-cardwrap [data-f="name_en"]');
    assert.equal(await page.inputValue('.it-cardwrap [data-f="name_en"]'),'DEMOSYRUP 100ML');
    await page.keyboard.press('Control+KeyP');await page.waitForSelector('.pu-grid');await nRows(3);
    await page.focus('#puCode');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');   // المؤشر يرجع للسطر الفاضي
    assert.equal(await page.$('.sa-rows tr.on'),null);

    // «[F2] البحث عن الأصناف المطلوبة من هذا المورد فقط» زي فارما فلاي: متعلّم لوحده (المورد عليه طلبية بصنف)، والصنف المطلوب بينزل بحرفين
    assert.equal(await page.getAttribute('[data-key="po"]','aria-checked'),'true');assert.equal(await page.textContent('#puPoN'),'(1)');
    await page.keyboard.press('Enter');await pop('search');await page.keyboard.type('de');await step('qty');
    assert.match(await page.textContent('.sa-entry'),/DEMOSYRUP 100ML/);await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    // مش في المطلوب: كل الأصناف (ومابينزلش لوحده)
    await page.keyboard.press('Enter');await pop('search');await page.keyboard.type('demof');
    await page.waitForFunction(()=>/مش في المطلوب من المورد: من كل الأصناف/.test(document.querySelector('.sa-count').textContent));
    assert.equal(await page.$$eval('.sa-pop[data-name="search"] tbody tr',t=>t.length),1);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-po-1366.png')})}
    await page.keyboard.press('Escape');await noPop();
    // F2 يشيل العلامة: البحث في كل الأصناف، و«de» بيجيب 3
    await page.keyboard.press('F2');assert.equal(await page.getAttribute('[data-key="po"]','aria-checked'),'false');
    await page.keyboard.press('Enter');await pop('search');await page.keyboard.type('de');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="search"] tbody tr').length===3);
    assert.doesNotMatch(await page.textContent('.sa-count'),/المطلوب/);
    // F2 جوه البحث بيرجّع العلامة، و«de» يميّز المطلوب فبينزل على طول
    await page.keyboard.press('F2');await step('qty');assert.match(await page.textContent('.sa-entry'),/DEMOSYRUP 100ML/);
    await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    assert.equal(await page.getAttribute('[data-key="po"]','aria-checked'),'true','F2 جوه البحث رجّع العلامة');
    // البحث بالاسم: Enter على الاسم، نتيجة واحدة بتنزل على طول؛ Esc على السطر بيلغيه
    await type('demos');await step('qty');await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    // Home على السطر المختار = تعديله زي فارما فلاي (الكمية بقيمتها)؛ كمية فوق المقبول بترجع على الخانة، وEsc يسيب السطر زي ما هو
    await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');   // المؤشر على سطر الشراب
    await page.keyboard.press('Home');await step('qty');assert.equal(await page.inputValue('.sa-entry input[data-s="qty"]'),'3');
    await type('10000');await msgHas(/الكمية المدخلة اكبر من المقبول/);await step('qty');
    // زي فارما فلاي: سطر موجود بكمية 0 بيكمّل (ولو اتسجل بيتشال)، وEsc يسيبه زي ما هو
    await page.fill('.sa-entry input[data-s="qty"]','0');await page.keyboard.press('Enter');await step('d1');
    await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    r=await rows();assert.equal(r[1].qty,'3');
    // زي فارما فلاي: المؤشر على سطر الشراب: Enter على كوده = يتكتب تاني، وDelete = «هل تريد تغيير هذا الصنف؟»
    await page.keyboard.press('Enter');await step('qty');assert.equal(await page.inputValue('.sa-entry input[data-s="qty"]'),'3');
    await page.keyboard.press('Escape');await focusIs('#puCode');
    await page.keyboard.press('Delete');await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تريد تغيير هذا الصنف؟ \(DEMOSYRUP 100ML\)/);
    await page.keyboard.press('KeyN');await noPop();await nRows(3);
    // سطر جديد بكمية 0 مرفوض
    await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    await type('203');await step('qty');await page.fill('.sa-entry input[data-s="qty"]','0');await page.keyboard.press('Enter');await msgHas(/القيمة المدخلة غير مقبولة/);await step('qty');
    await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    // الباركود المربع GS1 على العلبة: الصنف بالباركود الدولي، وصلاحية الملصق جاهزة في خانتها
    await type('0106220000000204'+'17290531'+'10LOT7');await step('qty');
    assert.equal(await page.inputValue('.sa-entry input[data-s="x"]'),'052029');
    await page.keyboard.press('Escape');await focusIs('#puCode');await nRows(3);
    // ملصق العلبة (كود الصنف + صلاحية علبة قديمة، 2027-01-01): الصنف بينزل، وصلاحية المشتريات الجديدة بتتكتب بالإيد. ولو الرقم مش متسجل باركود: بالكود نفسه
    for(const t of ['1002030729','1002010729']){await type(t);await step('qty');assert.equal(await page.inputValue('.sa-entry input[data-s="x"]'),'',t);await page.keyboard.press('Escape');await focusIs('#puCode')}
    await nRows(3);

    if(shots){await page.screenshot({path:path.join(shots,'purchases-1366.png')})}
    let [side,below]=await fits();assert.ok(side<=1,'3 سطور: من غير سكرول بالعرض: '+side);assert.ok(below<=0,'3 سطور: الإجمالي والأزرار جوه الشاشة على 1366: '+below);
    // Esc = «انهاء»: مجموع السطور واجمالي قيمة الفاتورة جاهز ومتعلّم، والفرق؛ الإجمالي 95 والسطور 99.90
    await page.keyboard.press('Escape');await pop('finish');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-popbar'),/انهاء فاتورة مشتريات/);
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'99.90');
    await page.keyboard.type('95');
    assert.equal(await page.textContent('.sa-pop[data-name="finish"] [data-diff]'),'-4.90');
    assert.equal(await page.textContent('.sa-pop[data-name="finish"] [data-after]'),'72.50');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-finish-1366.png')})}
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.type('ملاحظة تجربة');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة مشتريات رقم PI-1 · الإجمالي 95\.00 · وإشعار المرتجع رقم PR-1/);
    const s=db.buys[0];
    assert.equal(s.location_id,2,'«المخزن» زي فارما فلاي: المخزن اللي اتختار (وفضل بعد إعادة فتح الصفحة)');
    assert.equal(await page.textContent('#puLoc'),'Main - الرئيسي','الفاتورة الجديدة على المخزن الافتراضي تاني');
    assert.equal(s.supplier_id,10001);assert.equal(s.supplier_doc_no,'T-100');assert.equal(s.invoice_date,cairoDay());assert.equal(s.net_total,95);assert.equal(s.note,'ملاحظة تجربة');
    assert.deepEqual(s.lines.map(l=>[l.item_id,l.packs,l.bonus,l.disc,l.disc2,l.expiry,l.price,!!l.set_price,!!l.returned]),[
      [201,2,0,25,0,'2028-05-28',30,false,false],[203,3,1,10,0,'2030-12-28',12,true,false],[201,1,0,25,0,s.lines[2].expiry,30,false,true]]);
    // زي فارما فلاي: «ارسال الاصناف الى حقيبة اللواصق؟» (نعم) ← شباك «طباعة لواصق» (العلب + البونص، والسطر المرتجع لأ) ← Esc ← «تفريغ؟» لا
    const lbAsk=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('.ag-lbl .lb-ask .sa-qtext')||{}).textContent||''),re.source);
    await lbAsk(/^ارسال الاصناف الى حقيبة اللواصق؟$/);await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="1"]');
    assert.deepEqual(db.bagAdds,[{src:'فاتورة مشتريات PI-1',supplier_id:10001,lines:[{item_id:201,expiry:'2028-05',packs:2},{item_id:203,expiry:'2030-12',packs:4}]}]);
    await page.keyboard.press('Escape');await lbAsk(/^تفريغ حقيبة الملصقات؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});
    // وبعدها «هل تود سداد هذه الفاتورة؟» (المؤشر على «نعم» من 2026-12-14، و«لا» بحرف N)
    await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تود سداد هذه الفاتورة؟/);
    await page.keyboard.press('KeyN');await noPop();
    await nRows(0);assert.equal(await page.inputValue('#puDoc'),'');await focusIs('#puDoc');
    // «طباعة لواصق» و«حذف كل الملصقات» فوق زي فارما فلاي
    await page.click('[data-key="labels"]');await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="1"]');
    await page.keyboard.press('Escape');await lbAsk(/تفريغ حقيبة الملصقات/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});
    await page.click('[data-key="lclear"]');await lbAsk(/متأكد من حذف كل الملصقات الموجودة فى الحقيبة/);await page.keyboard.press('KeyY');
    await msgHas(/حقيبة اللواصق اتفضّت \(2 سطر\)/);assert.equal(db.bag.length,0);

    // الشكل على 1366: مفيش سكرول بالعرض، والأزرار جوه الشاشة
    [side,below]=await fits();assert.ok(side<=1,'بعد الحفظ: من غير سكرول بالعرض: '+side);assert.ok(below<=0,'بعد الحفظ: الأزرار جوه الشاشة: '+below);

    // F3 «بحث» زي فارما فلاي: آخر الفواتير، كود مش موجود، جزء من الكود، والكود بالظبط بيفتح الفاتورة بسطورها؛ وCtrl+P يطبعها
    const findRows=()=>page.$$eval('.sa-pop[data-name="find"] tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent).join(' | ')));
    const findSays=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-pop[data-name="find"] .sa-count').textContent),re.source);
    await page.keyboard.press('F3');await pop('find');await focusIs('#puFindQ');
    await findSays(/آخر الفواتير \(1\)/);
    const dayShown=cairoDay().split('-').reverse().join('/');
    assert.deepEqual(await findRows(),['T-100 | مخزن تجربة | '+dayShown+' | 95.00']);
    await type('X-9');await findSays(/لا توجد فاتورة مشتريات لها الكود المدخل/);assert.deepEqual(await findRows(),[]);
    await page.fill('#puFindQ','T-1');await page.keyboard.press('Enter');await findSays(/مفيش بالكود ده بالظبط: دي اللي فيها «T-1» \(1\)/);
    assert.equal(await page.$('.sa-pop[data-name="pview"]'),null,'جزء من الكود: قايمة، مش فتح على طول');
    await page.fill('#puFindQ','t-100');await page.keyboard.press('Enter');await pop('pview');
    assert.match(await page.textContent('.sa-pop[data-name="pview"] .sa-popbar'),/فاتورة مشتريات رقم T-100/);
    assert.match(await page.textContent('.pu-vinfo'),/المورد\s*مخزن تجربة \(9001\)/);
    assert.match(await page.textContent('.pu-vinfo'),/الحالة\s*غير مسددة/);
    assert.match(await page.textContent('.pu-vinfo'),/اشعار المرتجع\s*~T-100/);
    assert.deepEqual(await page.$$eval('.pu-vtab thead th',h=>h.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','سعر البيع','الخصم','التكلفة','الصلاحية','بونص','إجمالي التكلفة']);
    assert.deepEqual(await page.$$eval('.pu-vtab tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent).join(' | '))),[
      '1 | 201 | DEMOFLU 20 TAB | 2 | 30.00 | 25 | 22.500 | 05/2028 |  | 45.00','2 | 203 | DEMOSYRUP 100ML | 3 | 12.00 | 10 | 10.800 | 12/2030 | 1 | 32.40',
      '3 | 201 | DEMOFLU 20 TAB إشعار | 1 | 30.00 | 25 | 22.500 | '+s.lines[2].expiry.slice(5,7)+'/'+s.lines[2].expiry.slice(0,4)+' |  | 22.50']);
    // «إجمالى سعر الجمهور» = (2 + 3 وبونص 1) بسعر البيع من غير السطر اللي رجع = 60 + 48، والصافي = 45 + 32.40 − 4.90 = 72.50 → (108 − 72.50) ÷ 108
    assert.equal(await page.textContent('.pu-vsum'),'مجموع السطور99.90خصم على الفاتورة-4.90اجمالي الفاتورة95.00إجمالى سعر الجمهور108.00نسبة الخصم الصافية32.87%');
    await focusIs('.sa-pop[data-name="pview"] [data-print]');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-view-1366.png')})}
    await page.evaluate(()=>{window.__printed=[];window.print=()=>{const x=document.querySelector('.pu-sheet.cd-print');window.__printed.push([document.body.classList.contains('cd-printing'),x?x.textContent:''])}});
    await page.keyboard.press('Control+KeyP');
    let printed=await page.evaluate(()=>window.__printed);
    assert.equal(printed.length,1,'Ctrl+P طبع مرة');assert.equal(printed[0][0],true);
    assert.match(printed[0][1],/فاتورة مشتريات رقم T-100/);assert.match(printed[0][1],/DEMOSYRUP 100ML/);assert.match(printed[0][1],/اجمالي الفاتورة95\.00/);
    assert.equal(await page.evaluate(()=>!!document.querySelector('.pu-sheet')||document.body.classList.contains('cd-printing')),false,'الورقة اتشالت بعد الطباعة');
    await page.click('.sa-pop[data-name="pview"] [data-print]');assert.equal((await page.evaluate(()=>window.__printed)).length,2,'وزرار «طباعة الفاتورة»');
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="pview"]',{state:'detached'});await pop('find');
    await page.keyboard.press('Escape');await noPop();

    // «تعديل» زي فارما فلاي: مش مسموح = السبب في شباك الفاتورة
    const openSaved=async(code)=>{await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ',code);await page.keyboard.press('Enter');await pop('pview')};
    db.block='غير مسموح لك بتعديل فواتير المشتريات';await openSaved('t-100');
    await page.click('.sa-pop[data-name="pview"] [data-edit]');
    await page.waitForFunction(()=>/غير مسموح لك بتعديل فواتير المشتريات/.test(document.querySelector('.sa-pop[data-name="pview"] .sa-err').textContent));
    assert.equal(db.calls.some(c=>c.includes('purchase_edit_load')),false,'مش مسموح: الفاتورة مانزلتش');
    await page.keyboard.press('Escape');await pop('find');await page.keyboard.press('Escape');await noPop();db.block=null;
    // «تعديل الفاتورة»: بتنزل في الشاشة بسطورها ورأسها، والعنوان «تعديل فاتورة مشتريات»
    await openSaved('t-100');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);await focusIs('#puDoc');
    assert.equal(await page.textContent('.sa-title'),'تعديل فاتورة مشتريات رقم \u2068T-100\u2069');
    assert.equal(await page.inputValue('#puDoc'),'T-100');assert.equal(await page.textContent('#puSupName'),'مخزن تجربة');
    // زي فارما فلاي: «تعديل» بيبدأ من رقم الفاتورة، وEnter ×3 (الرقم ← التاريخ ← المورد) بينزّل على السطور
    await page.keyboard.press('Enter');await focusIs('#puDay');await page.keyboard.press('Enter');await focusIs('#puSup');await page.keyboard.press('Enter');await focusIs('#puCode');
    assert.equal(await page.textContent('#puLoc'),'مخزن انتظار تجربة','مخزن الفاتورة');
    r=await rows();assert.deepEqual(r.map(x=>[x.code,x.qty,x.price,x.total]),[['201','2','30.00','45.00'],['203','3','12.00','32.40'],['201','1','30.00','22.50']]);
    assert.match(r[2].name,/رجع للمورد بإشعار/);assert.equal(r[1].bonus,'1','البونص ظاهر');
    assert.match(await page.textContent('.sa-bill'),/قبل التعديل 95\.00/);
    // السطر اللي رجع بإشعار مايتعدلش، والمخزن مايتغيرش
    await page.keyboard.press('Home');await msgHas(/السطر ده رجع للمورد بإشعار: مايتعدلش/);await focusIs('#puCode');
    await page.keyboard.press('Minus');await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من ازالة ارجاع هذا الصنف على الفاتورة؟/);
    await page.keyboard.press('KeyN');await noPop();assert.match((await rows())[2].name,/رجع للمورد بإشعار/,'«لا»: السطر زي ما هو');
    await page.click('[data-key="loc"]');await msgHas(/مخزن الفاتورة مايتغيرش في التعديل/);assert.equal(await page.$('.sa-pop'),null);
    // Delete على الشراب، وHome على السطر الأول: 4 علب
    // زي فارما فلاي: سهم لفوق مرتين لسطر الشراب ← Enter ← الكمية 0 = السطر بيتشال، والمؤشر على السطر اللي بعده
    await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');await step('qty');
    await page.fill('.sa-entry input[data-s="qty"]','0');await page.keyboard.press('Enter');await step('d1');await page.keyboard.press('Enter');await step('x');
    await page.keyboard.press('Enter');await step('bonus');await page.keyboard.press('Enter');await nRows(2);await msgHas(/السطر اتشال من الفاتورة \(الكمية 0\)/);
    await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Home');await step('qty');
    assert.equal(await page.inputValue('.sa-entry input[data-s="qty"]'),'2');
    await type('4');await step('d1');await page.keyboard.press('Enter');await step('x');await page.keyboard.press('Enter');await step('bonus');await page.keyboard.press('Enter');
    await focusIs('#puCode');r=await rows();assert.deepEqual(r.map(x=>[x.code,x.qty,x.total]),[['201','4','90.00'],['201','1','22.50']]);
    // صنف جديد على الفاتورة
    await type('203');await step('qty');await type('2');await step('d1');await page.keyboard.press('Enter');await step('x');await type('122030');await step('bonus');await page.keyboard.press('Enter');await nRows(3);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-edit-1366.png')})}
    [side,below]=await fits();assert.ok(side<=1,'التعديل: من غير سكرول بالعرض: '+side);assert.ok(below<=0,'التعديل: الأزرار جوه الشاشة: '+below);
    // «انهاء»: السطور 132.50 والخصم اللي كان على الفاتورة (−4.90) جاهز = 127.60، والإجمالي قبل التعديل 95
    await page.keyboard.press('Escape');await pop('finish');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-popbar'),/انهاء تعديل فاتورة مشتريات/);
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'127.60');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-acct'),/اجمالي الفاتورة قبل التعديل95\.00/);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-edit-finish-1366.png')})}
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتعدّلت: فاتورة مشتريات رقم T-100 · الإجمالي 127\.60 بدل 95\.00/);
    const ed=db.edits[0];
    assert.equal(ed.purchase_id,1);assert.equal(ed.supplier_doc_no,'T-100');assert.equal(ed.net_total,127.6);assert.equal(ed.location_id,2);assert.equal(ed.note,'ملاحظة تجربة');
    assert.deepEqual(ed.lines.map(l=>[l.line_id||null,l.item_id,l.packs,l.disc,!!l.returned]),[[101,201,4,25,false],[103,201,1,25,false],[null,203,2,0,false]],
      'السطور القديمة برقمها (والشراب الممسوح مش فيها)، والجديد من غير رقم');
    // زي فارما فلاي: التعديل بيسأل «ارسال الاصناف الى حقيبة اللواصق؟» (الفاتورة كلها)، ومفيش سداد بعده
    await lbAsk(/^ارسال الاصناف الى حقيبة اللواصق؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});
    assert.equal(await page.$('.sa-pop'),null,'التعديل: مفيش سداد بعده');
    await nRows(0);assert.equal(await page.textContent('.sa-title'),'فاتورة مشتريات');assert.equal(await page.inputValue('#puDoc'),'');
    // «آخر تعديل» في الفاتورة المحفوظة، وShift+X في التعديل = «متأكد من عدم حفظ التعديلات…»
    await openSaved('t-100');assert.match(await page.textContent('.pu-vinfo'),/آخر تعديل\s*\d\d\/\d\d\/\d{4} 11:30 · م\. طاهر \(1 مرة\)/);
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من عدم حفظ التعديلات على فاتورة المشتريات الحالية/);
    await page.keyboard.press('KeyY');await noPop();await nRows(0);assert.equal(await page.textContent('.sa-title'),'فاتورة مشتريات');
    assert.equal(db.edits.length,1,'الإلغاء مابعتش حاجة');
    // «−» على فاتورة محفوظة زي فارما فلاي: على سطر عادي = بيرجع للمورد مع الحفظ، وعلى سطر راجع = بيرجع شرا ويتعدّل، و«−» تالتة بترجّعه زي ما كان
    await openSaved('t-100');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);
    const minus=async()=>{await page.keyboard.press('Minus');await pop('ask');const q=await page.textContent('.sa-pop[data-name="ask"]');await page.keyboard.press('Enter');await noPop();return q};
    await page.focus('#puCode');assert.match(await minus(),/متأكد من ازالة ارجاع هذا الصنف على الفاتورة؟/);assert.doesNotMatch((await rows())[2].name,/إشعار/);
    await page.focus('#puCode');await page.keyboard.press('Home');await step('qty');await type('6');await step('d1');await page.keyboard.press('Enter');await step('x');
    await page.keyboard.press('Enter');await pop('ask');await page.keyboard.press('Enter');await noPop();                       // صلاحيته أقل من سنة: السؤال العادي
    await step('bonus');await page.keyboard.press('Enter');
    await focusIs('#puCode');assert.equal((await rows())[2].qty,'6','بقى سطر شرا بيتعدّل');
    assert.match(await minus(),/متأكد من ارجاع هذا الصنف على الفاتورة؟/);r=await rows();assert.match(r[2].name,/رجع للمورد بإشعار/);assert.equal(r[2].qty,'1','رجع زي ما كان في الدفتر');
    await minus();await page.focus('#puCode');await page.keyboard.press('ArrowUp');
    assert.match(await minus(),/متأكد من ارجاع هذا الصنف على الفاتورة؟/);r=await rows();assert.match(r[1].name,/إشعار: بيرجع للمورد/);assert.doesNotMatch(r[2].name,/إشعار/);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-edit-back-1366.png')})}
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتعدّلت: فاتورة مشتريات رقم T-100 .*وإشعار المرتجع رقم PR-9/);
    assert.deepEqual(db.edits[1].lines.map(l=>[l.line_id,l.packs,l.returned]),[[101,2,undefined],[102,3,true],[103,1,false]],'الراجع والمرجّع متعلّمين للدفتر');
    assert.equal(db.edits[1].gone,undefined);
    await lbAsk(/^ارسال الاصناف الى حقيبة اللواصق؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});await nRows(0);
    // «حذف الصنف بعد ان كان مرتجعا»: «−» على الراجع وبعدها كميته 0 = بيتشال، والدفتر بيتقاله برقم سطره
    await openSaved('t-100');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);
    await page.focus('#puCode');await minus();await page.focus('#puCode');await page.keyboard.press('Home');await step('qty');await type('0');await step('d1');
    await page.keyboard.press('Enter');await step('x');await page.keyboard.press('Enter');await pop('ask');await page.keyboard.press('Enter');await noPop();await step('bonus');await page.keyboard.press('Enter');await nRows(2);
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتعدّلت: فاتورة مشتريات رقم T-100/);await page.waitForFunction(()=>true);
    assert.deepEqual([db.edits[2].lines.map(l=>l.line_id),db.edits[2].gone],[[101,102],[103]],'السطر الراجع اتمسح');
    await lbAsk(/^ارسال الاصناف الى حقيبة اللواصق؟$/);await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});await nRows(0);
    // الصيدلي: الاشعار على فاتورة محفوظة للمالك والمدير، فبيتقال على طول. واللي عليها اشعار واتشالت سطورها كلها: مابتتحذفش كده، والطريق بيتقال
    await openSaved('t-100');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);
    await page.evaluate(()=>{window.AgzaApp.session().role='pharmacist'});
    await page.focus('#puCode');await page.keyboard.press('Minus');await msgHas(/ارجاع صنف على فاتورة محفوظة: للمالك والمدير بس/);await noPop();
    await page.evaluate(()=>{window.AgzaApp.session().role='owner'});
    await minus();
    for(let i=3;i>0;i--){await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');await step('qty');await page.fill('.sa-entry input[data-s="qty"]','0');
      for(let k=0;k<9&&await page.$('.sa-entry input[data-s="qty"]');k++){await page.keyboard.press('Enter');await page.waitForTimeout(60)}await focusIs('#puCode');await nRows(i-1)}
    await page.focus('#puCode');await page.keyboard.press('Escape');await msgHas(/عليها اشعار مرتجع، فمابتتحذفش كده: Shift\+X يلغي التعديل/);await noPop();
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);assert.equal(db.edits.length,3);
    // «حذف الفاتورة»: السؤال قبل الحذف و«نعم» عليها المؤشر (طلبه 2026-12-14)، و«لا» (N) مابتبعتش حاجة
    await openSaved('t-100');await page.click('.sa-pop[data-name="pview"] [data-del]');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من حذف فاتورة المشتريات رقم \u2068T-100\u2069؟ أصنافها هتطلع من المخزون، وإجماليها \(95\.00\) هيطلع من حساب المورد/);
    await focusIs('.sa-pop[data-name="ask"] [data-yes]');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-delete-1366.png')})}
    await page.keyboard.press('KeyN');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});await pop('pview');
    assert.equal(db.calls.some(c=>c.includes('delete_purchase')),false,'«لا»: مااتبعتش حذف');
    await page.keyboard.press('Escape');await pop('find');await page.keyboard.press('Escape');await noPop();
    await page.focus('#puDoc');

    // نفس رقم فاتورة المورد زي فارما فلاي: أول ما المورد يتختار «تم ادخال فاتورة سابقة لها نفس هذا الرقم» (OK)،
    // وبعدها «هل تريد استخدام هذا الرقم لفاتورة اخرى؟»: «لا» يرجع للرقم، و«نعم» يكمّل على الأصناف ومايسألش تاني
    await type('T-100');await page.keyboard.press('Enter');await type('9001');await pop('msg');
    assert.match(await page.textContent('.sa-pop[data-name="msg"]'),/تم ادخال فاتورة سابقة لها نفس هذا الرقم \(فاتورتنا PI-1\)/);
    await focusIs('.sa-pop[data-name="msg"] [data-ok]');await page.keyboard.press('Enter');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/^هل تريد استخدام هذا الرقم لفاتورة اخرى؟$/);
    await page.keyboard.press('KeyN');await noPop();await focusIs('#puDoc');await msgHas(/غيّر رقم فاتورة المورد/);
    // المورد متختار: السؤال بعد Enter على الرقم، و«نعم» يرجّع المؤشر للتاريخ؛ واختيار المورد تاني مابيسألش على نفس الرقم
    await type('T-100');await pop('msg');await page.keyboard.press('Enter');await pop('ask');
    await focusIs('.sa-pop[data-name="ask"] [data-yes]');await page.keyboard.press('Enter');await noPop();await focusIs('#puDay');
    await page.keyboard.press('Enter');await type('9001');await focusIs('#puCode');await page.waitForTimeout(300);assert.equal(await page.$('.sa-pop'),null,'مااتسألش تاني');
    await page.focus('#puDoc');
    // المورد بالرمز زي فارما فلاي (SKY، PHAR…): «اختيار المورد» والرمز المطابق أول سطر، وبعده اللي بيبدأ بيه، وبعده اللي في اسمه
    await page.fill('#puDoc','T-101');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await type('dmx');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="sup"] tbody tr').length===3);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="sup"] tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent).join('|'))),['9001|DMX|مخزن تجربة','9002|DMX2|شركة تجربة','9003|ZZ|DMX موزع تجربة']);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="sup"] thead th',t=>t.map(x=>x.textContent)),['الرقم','الرمز','اسم المورد']);
    await page.keyboard.press('Enter');await focusIs('#puCode');assert.equal(await page.textContent('#puSupName'),'مخزن تجربة');
    // صنف عليه رصيد بالسالب: «له ارصدة ذات قيمة سالبة هل تود فى الاستمرار»، «لا» ← «هل تريد جرد هذا الصنف» (زي فارما فلاي) و«لا» تانية ترجع للكود، و«نعم» يكمّل
    await type('204');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/الصنف DEMONEG CREAM له ارصدة ذات قيمة سالبة هل تود فى الاستمرار/);
    await page.keyboard.press('KeyN');
    await page.waitForFunction(()=>/هل تريد جرد هذا الصنف DEMONEG CREAM؟/.test((document.querySelector('.sa-pop[data-name="ask"]')||{}).textContent||''));
    await page.keyboard.press('KeyN');await noPop();await focusIs('#puCode');
    await type('204');await pop('ask');await page.keyboard.press('Enter');await step('qty');
    assert.equal(await page.$eval('.sa-entry input[data-s="x"]',x=>x.disabled),true,'«له تاريخ No»: مالوش خانة صلاحية زي فارما فلاي');
    for(let i=0;i<5&&(await page.$$('.sa-rows tr')).length<1;i++){await page.keyboard.press('Enter');await page.waitForTimeout(150)}
    await nRows(1);
    // «انهاء» ← حفظ ← «هل تود سداد هذه الفاتورة؟» نعم ← «تصفية مشتريات» والمورد والفاتورة دي متعلّم عليها
    await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة مشتريات رقم PI-2/);
    await lbAsk(/حقيبة اللواصق/);await page.keyboard.press('KeyN');   // «لا» والحقيبة فاضية: على السداد على طول
    await pop('ask');await page.keyboard.press('KeyY');
    await page.waitForSelector('.ag-win[data-kind="cash-supplier"] #cpRows tr.sel');
    assert.match(await page.textContent('#cpWho'),/مخزن تجربة/);
    assert.deepEqual(await page.$$eval('#cpRows tr.sel td:nth-child(2)',t=>t.map(x=>x.textContent)),['T-101'],'الفاتورة اللي اتحفظت بس متعلّم عليها');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-pay-1366.png')})}
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="ask"]');await page.keyboard.press('KeyY');   // «متأكد من الخروج وعدم الحفظ؟»
    await page.waitForFunction(()=>!document.querySelector('.ag-win[data-kind="cash-supplier"]'));

    // «مرتجع مشتريات» من القايمة: المخزن، والصلاحية من الموجود فيه (الأقدم الأول)، ومايعدّيش الموجود
    await page.click('.ag-menu-btn:text-is("مشتريات")');await page.click('.ag-item:has-text("مرتجع مشتريات")');
    await page.waitForFunction(()=>document.getElementById('puLoc')&&document.getElementById('puLoc').textContent!=='');
    assert.equal(await page.textContent('.sa-title'),'اشعار مرتجع مشتريات');
    assert.deepEqual(await page.$$eval('.pu-grid thead th',h=>h.map(x=>x.textContent)),
      ['م','الكود','اسم الصنف','الصلاحية','الكمية','سعر البيع','خصم تجارى','خصم إضافي','التكلفة','بونص','إجمالي التكلفة'],'المرتجع: «خصم تجارى» زي فارما فلاي');
    await focusIs('#puDoc');await type('R-5');await page.keyboard.press('Enter');await type('9001');
    // «اختيار المخزن» زي فارما فلاي: بيتفتح بعد المورد، المعلّم المخزن الافتراضي، وEnter ياخده
    await pop('loc');assert.equal(await page.textContent('.sa-pop[data-name="loc"] tbody tr.on td:nth-child(2)'),await page.textContent('#puLoc'));
    if(shots){await page.screenshot({path:path.join(shots,'preturns-store-1366.png')})}
    await page.keyboard.press('Enter');await focusIs('#puCode');
    // «حصر البحث عن صنف فى المخزن المختار فقط» زي فارما فلاي: متعلّم من الأول، والبحث بيجيب اللي عليه رصيد في المخزن بس، والموجود هو اللي فيه
    assert.equal(await page.getAttribute('[data-key="inloc"]','aria-checked'),'true');
    await page.keyboard.press('Enter');await pop('search');
    assert.equal(await page.getAttribute('.sa-pop[data-name="search"] .sa-inloc','aria-pressed'),'true');
    await page.keyboard.type('demo');
    await page.waitForFunction(()=>/الموجود في Main - الرئيسي/.test(document.querySelector('.sa-count').textContent));
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="search"] tbody tr',t=>t.map(r=>r.children[0].textContent+'|'+r.children[3].textContent)),['201|5'],'15 جزء في المخزن = 5 علب');
    await page.fill('#puQ','demos');
    await page.waitForFunction(()=>/مفيش منه رصيد في Main - الرئيسي: F2 يدوّر في كل الأصناف/.test(document.querySelector('.sa-count').textContent));
    // F2 جوه البحث: كل الأصناف (3)، وF2 تاني يرجّع العلامة
    await page.fill('#puQ','demo');await page.keyboard.press('F2');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="search"] tbody tr').length===3);
    assert.doesNotMatch(await page.textContent('.sa-count'),/الموجود في/);assert.equal(await page.getAttribute('[data-key="inloc"]','aria-checked'),'false');
    if(shots){await page.screenshot({path:path.join(shots,'preturns-search-all-1366.png')})}
    await page.keyboard.press('F2');await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="search"] tbody tr').length===1);
    await page.keyboard.press('Escape');await noPop();
    assert.equal(await page.getAttribute('[data-key="inloc"]','aria-checked'),'true');
    // F2 على الشاشة بيشيل العلامة ويرجّعها
    await page.focus('#puCode');await page.keyboard.press('F2');assert.equal(await page.getAttribute('[data-key="inloc"]','aria-checked'),'false');
    await msgHas(/البحث في كل الأصناف/);await page.keyboard.press('F2');assert.equal(await page.getAttribute('[data-key="inloc"]','aria-checked'),'true');
    // بالاسم وEnter: نتيجة واحدة في المخزن بتنزل على طول
    await page.focus('#puCode');await type('demo');await pop('exp');await page.keyboard.press('Escape');await noPop();await focusIs('#puCode');
    await type('203');await msgHas(/مفيش رصيد من DEMOSYRUP 100ML في Main - الرئيسي/);
    await type('201');await pop('exp');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="exp"] tbody tr td:first-child',t=>t.map(x=>x.textContent)),['03/2027','01/2028']);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await step('qty');
    await type('4');await step('d1');await page.keyboard.press('Enter');await msgHas(/الموجود من الصلاحية دي 3 بس/);await step('qty');
    await type('2');await step('d1');await page.keyboard.press('Enter');await nRows(1);
    r=await rows();assert.deepEqual([r[0].x,r[0].qty,r[0].d1,r[0].total],['01/2028','2','25','45.00']);
    await page.keyboard.press('Escape');await pop('finish');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-popbar'),/انهاء اشعار مرتجع مشتريات/);
    assert.match(await page.textContent('.sa-pop[data-name="finish"]'),/الاجمالي المطبوع/);
    if(shots){await page.screenshot({path:path.join(shots,'preturns-finish-1366.png')})}
    await page.keyboard.press('Enter');await msgHas(/اتحفظت: اشعار مرتجع رقم PR-1/);
    assert.deepEqual(db.backs[0].lines,[{item_id:201,batch_id:12,packs:2,bonus:0,price:30,disc:25,disc2:0}]);
    assert.equal(db.backs[0].location_id,1);assert.equal(db.backs[0].credit_note_no,'R-5');assert.equal(db.backs[0].net_total,45);
    // «تعديل مرتجع مشتريات» زي فارما فلاي، على الموبايل 412 الأول: الاشعار المحفوظ و«تعديل الاشعار» من غير سكرول بالعرض، وShift+X يسيبه
    await page.setViewportSize({width:412,height:860});
    await openSaved('R-5');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="pview"] .sa-acts button',b=>b.map(x=>x.textContent)),['طباعة الفاتورة (Ctrl+P)','تعديل الاشعار','حذف الاشعار','خروج']);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: الاشعار المحفوظ من غير سكرول بالعرض');
    if(shots){await page.screenshot({path:path.join(shots,'preturns-view-412.png')})}
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(1);
    assert.equal(await page.textContent('.sa-title'),'تعديل مرتجع مشتريات رقم \u2068R-5\u2069');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: تعديل الاشعار من غير سكرول بالعرض');
    if(shots){await page.screenshot({path:path.join(shots,'preturns-edit-412.png'),fullPage:true})}
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من عدم حفظ التعديلات على اشعار المرتجع الحالي/);
    await page.keyboard.press('KeyY');await noPop();await nRows(0);assert.equal(await page.textContent('.sa-title'),'اشعار مرتجع مشتريات');
    await page.setViewportSize({width:1366,height:768});
    // وعلى 1366: بينزل بسطوره وصلاحياته، والسطر يزيد لحد الموجود + اللي في الاشعار، والحفظ بيبعت الاشعار الجديد
    await openSaved('R-5');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(1);await focusIs('#puDoc');
    assert.equal(await page.textContent('.sa-title'),'تعديل مرتجع مشتريات رقم \u2068R-5\u2069');assert.equal(await page.inputValue('#puDoc'),'R-5');
    r=await rows();assert.deepEqual([r[0].x,r[0].qty,r[0].d1,r[0].total],['01/2028','2','25','45.00']);
    assert.match(await page.textContent('.sa-bill'),/قبل التعديل 45\.00/);
    await page.click('[data-key="loc"]');await msgHas(/مخزن الاشعار مايتغيرش في التعديل/);assert.equal(await page.$('.sa-pop'),null);
    await page.focus('#puCode');await page.keyboard.press('Home');await step('qty');assert.equal(await page.inputValue('.sa-entry input[data-s="qty"]'),'2');
    await type('6');await step('d1');await page.keyboard.press('Enter');await msgHas(/الموجود من الصلاحية دي 5 بس/);await step('qty');
    await type('3');await step('d1');await page.keyboard.press('Enter');await focusIs('#puCode');
    // صنف يتضاف: صلاحية الاشعار بالموجود + اللي رجع فيها
    await type('201');await pop('exp');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="exp"] tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent).join('|'))),['03/2027|2','01/2028|5']);
    await page.keyboard.press('Enter');await step('qty');await type('1');await step('d1');await page.keyboard.press('Enter');await nRows(2);
    r=await rows();assert.deepEqual(r.map(x=>[x.x,x.qty,x.total]),[['01/2028','3','67.50'],['03/2027','1','22.50']]);
    if(shots){await page.screenshot({path:path.join(shots,'preturns-edit-1366.png')})}
    await page.keyboard.press('Escape');await pop('finish');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-popbar'),/انهاء تعديل اشعار مرتجع مشتريات/);
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'90.00');
    assert.match(await page.textContent('.sa-pop[data-name="finish"] .sa-acct'),/اجمالي الاشعار قبل التعديل45\.00/);
    await page.keyboard.press('Enter');await msgHas(/اتعدّل: اشعار مرتجع رقم R-5 · الإجمالي 90\.00 بدل 45\.00/);
    const re=db.retEdits[0];assert.equal(re.return_id,1);assert.equal(re.location_id,1);assert.equal(re.net_total,90);assert.equal(re.credit_note_no,'R-5');
    assert.deepEqual(re.lines.map(l=>[l.batch_id,l.packs,l.disc]),[[12,3,25],[11,1,25]]);
    await nRows(0);assert.equal(await page.textContent('.sa-title'),'اشعار مرتجع مشتريات');
    // «حذف الاشعار»: السؤال قبل الحذف، وأصنافه بترجع المخزون وقيمته بتتشال من حساب المورد
    await openSaved('R-5');await page.click('.sa-pop[data-name="pview"] [data-del]');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من حذف اشعار المرتجع رقم \u2068R-5\u2069؟ أصنافه هترجع المخزون، وقيمته \(90\.00\) هتتشال من حساب المورد/);
    if(shots){await page.screenshot({path:path.join(shots,'preturns-delete-1366.png')})}
    await page.keyboard.press('KeyY');await noPop();
    await msgHas(/اتمسح: اشعار مرتجع رقم R-5 · أصنافه رجعت المخزون، و90\.00 اتشالت من حساب المورد/);
    assert.equal(db.retDels.length,1);assert.equal(db.retDels[0].return_id,1);assert.ok(db.retDels[0].client_uuid,'client_uuid');
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','R-5');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/لا يوجد اشعار مرتجع له الكود المدخل/.test(document.querySelector('.sa-pop[data-name="find"] .sa-count').textContent));
    await page.keyboard.press('Escape');await noPop();

    // (2026-12-11، زي فارما فلاي) «أجزاء» و«رقم التشغيلة» بدوسة على عنوانهم، و«رقم المنشأة» فوق، و«خصم اضافى» / «تكاليف اضافية» في «انهاء»
    await page.keyboard.press('Control+KeyP');await page.waitForFunction(()=>document.querySelector('.sa-title').textContent==='فاتورة مشتريات');await focusIs('#puDoc');   // فاتورة فاضية: المؤشر في رقمها زي أول مرة
    
    await type('T-102');await page.keyboard.press('Enter');await type('9001');await focusIs('#puCode');
    await page.click('#puRef2');await type('MN-77');await focusIs('#puCode');
    await page.click('th[data-col="units"]');await page.click('th[data-col="lot"]');
    assert.equal(await page.textContent('th[data-col="units"]'),'أجزاء *');assert.equal(await page.textContent('th[data-col="lot"]'),'رقم التشغيلة *');
    // جزئين من علبة 3 أجزاء: الكمية 0 والأجزاء 2، و«الربحية» للسطر في المربع
    await page.focus('#puCode');await type('201');await step('qty');
    assert.match(await page.textContent('.sa-info'),/الربحية 25\.00%/);
    await type('0');await step('units');await type('2');await step('d1');await page.keyboard.press('Enter');await step('x');
    await type('052028');await step('lot');await type('LOT-A1');await step('bonus');await page.keyboard.press('Enter');await nRows(1);
    r=await rows();assert.deepEqual([r[0].qty,r[0].units,r[0].lot,r[0].total],['0','2','LOT-A1','15.00']);
    // صنف علبته جزء واحد: «أجزاء» مقفولة
    await type('203');await step('qty');assert.equal(await page.isDisabled('.sa-entry input[data-s="units"]'),true,'الصنف ده مالوش أجزاء');
    await type('1');await step('d1');await page.keyboard.press('Enter');await step('x');await type('122030');await step('lot');await page.keyboard.press('Enter');await step('bonus');await page.keyboard.press('Enter');await nRows(2);
    // كسر علبة مع أجزاء: لأ؛ و4 أجزاء من علبة 3 = علبة زيادة وجزء
    await type('201');await step('qty');await type('1.5');await msgHas(/الكسر لازم يطلع أجزاء صحيحة/);await step('qty');
    await page.fill('.sa-entry input[data-s="qty"]','1');await page.keyboard.press('Enter');await step('units');
    await page.fill('.sa-entry input[data-s="units"]','4');await page.keyboard.press('Enter');await step('d1');
    assert.equal(await page.inputValue('.sa-entry input[data-s="qty"]'),'2');assert.equal(await page.inputValue('.sa-entry input[data-s="units"]'),'1');
    await page.keyboard.press('Enter');await step('x');await type('052028');await step('lot');await page.keyboard.press('Enter');await step('bonus');await page.keyboard.press('Enter');await nRows(3);
    r=await rows();assert.deepEqual(r.map(x=>[x.qty,x.units,x.lot,x.total]),[['0','2','LOT-A1','15.00'],['1','','','10.00'],['2','1','','52.50']]);
    assert.equal(await page.textContent('.sa-total strong'),'77.50');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-parts-1366.png')})}
    [side,below]=await fits();assert.ok(side<=1,'الأعمدة الجديدة: من غير سكرول بالعرض: '+side);assert.ok(below<=0,'الأعمدة الجديدة: الأزرار جوه الشاشة: '+below);
    // «انهاء»: الخصم والتكاليف الإضافية بيعدّلوا الإجمالي، والفرق التاني صفر
    await page.keyboard.press('Escape');await pop('finish');
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'77.50');
    await page.fill('.sa-pop[data-name="finish"] [data-xd]','2.5');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'75.00');
    await page.fill('.sa-pop[data-name="finish"] [data-xc]','1');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'76.00');
    assert.equal(await page.textContent('.sa-pop[data-name="finish"] [data-diff]'),'0.00');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-extras-finish-1366.png')})}
    await page.keyboard.press('Enter');await focusIs('.sa-pop[data-name="finish"] [data-net]');
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة مشتريات رقم PI-3 · الإجمالي 76\.00/);
    const s3=db.buys[2];
    assert.equal(s3.ref2,'MN-77');assert.equal(s3.extra_discount,2.5);assert.equal(s3.extra_charge,1);assert.equal(s3.net_total,76);
    assert.deepEqual(s3.lines.map(l=>[l.item_id,l.packs,l.units,l.patch]),[[201,0,2,'LOT-A1'],[203,1,undefined,''],[201,2,1,'']]);
    await lbAsk(/حقيبة اللواصق/);await page.keyboard.press('KeyN');await pop('ask');await page.keyboard.press('KeyN');await noPop();
    assert.equal(await page.inputValue('#puRef2'),'','الفاتورة الجديدة من غير رقم منشأة');
    // الفاتورة المحفوظة: «أجزاء» و«رقم التشغيلة» و«رقم المنشأة»، والخصم والتكاليف الإضافية لوحدهم تحت
    await openSaved('T-102');
    assert.deepEqual(await page.$$eval('.pu-vtab thead th',h=>h.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','الخصم','التكلفة','الصلاحية','رقم التشغيلة','بونص','إجمالي التكلفة']);
    assert.equal((await page.$$eval('.pu-vtab tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent).join(' | '))))[0],'1 | 201 | DEMOFLU 20 TAB | 0 | 2 | 30.00 | 25 | 22.500 | 05/2028 | LOT-A1 |  | 15.00');
    assert.match(await page.textContent('.pu-vinfo'),/رقم المنشأة\s*MN-77/);
    // الجمهور: (2 شريط من 3 = ثلثين علبة) × 30 + 1 × 10 + (2 وشريط) × 30 = 100، والصافي 77.50 − 2.50 + 1 = 76 → 24%
    assert.equal(await page.textContent('.pu-vsum'),'مجموع السطور77.50خصم اضافى-2.50تكاليف اضافية1.00اجمالي الفاتورة76.00إجمالى سعر الجمهور100.00نسبة الخصم الصافية24.00%');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-parts-view-1366.png')})}
    // «تعديل الفاتورة»: الأجزاء ورقم التشغيلة والمنشأة والخصم والتكاليف نازلين زي ما اتحفظوا
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(3);await focusIs('#puDoc');await page.focus('#puCode');
    assert.equal(await page.inputValue('#puRef2'),'MN-77');assert.match(await page.textContent('.sa-bill'),/رقمنا PI-3/);
    r=await rows();assert.deepEqual(r.map(x=>[x.qty,x.units,x.lot,x.total]),[['0','2','LOT-A1','15.00'],['1','','','10.00'],['2','1','','52.50']]);
    await page.keyboard.press('Escape');await pop('finish');
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'76.00');
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-xd]'),'2.50');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-xc]'),'1.00');
    await page.click('.sa-pop[data-name="finish"] [data-close]');await noPop();
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    assert.equal(await page.inputValue('#puRef2'),'');

    // (2026-12-11، زي فارما فلاي) «نوع الفاتورة»: أول Enter في رقم الفاتورة الفاضي ← «أختيار نوع فاتورة المشتريات» ← «بحساب سعر التكلفة لكل صنف»
    for(const c of ['units','lot','tax','bonus','d2']){if(/\*$/.test(await page.textContent(`th[data-col="${c}"]`)))await page.click(`th[data-col="${c}"]`)}
    await page.focus('#puDoc');await page.keyboard.press('Enter');await pop('type');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="type"] tbody td',t=>t.map(x=>x.textContent)),['بحساب نسبة الخصم للأصناف','بحساب سعر التكلفة لكل صنف']);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await noPop();await focusIs('#puDoc');
    assert.match(await page.textContent('.sa-bill'),/بحساب سعر التكلفة لكل صنف/);
    assert.equal(await page.textContent('th[data-h="cost"]'),'التكلفة *');
    await type('T-103');await page.keyboard.press('Enter');await type('9001');await focusIs('#puCode');
    // المؤشر بيقف عند «التكلفة» (جاهزة من آخر شرا 22.5)، والخصم بيتحسب منها
    await type('201');await step('qty');await type('2');await step('cost');
    assert.equal(await page.inputValue('.sa-entry input[data-s="cost"]'),'22.5','التكلفة جاهزة من آخر شرا');
    await page.fill('.sa-entry input[data-s="cost"]','19.5');
    assert.equal(await page.textContent('.sa-entry [data-c="d1"]'),'35','الخصم بيتحسب من التكلفة وهي بتتكتب');
    await page.keyboard.press('Enter');await step('x');await type('052028');await nRows(1);
    r=await rows();assert.deepEqual([r[0].price,r[0].d1,r[0].cost,r[0].total],['30.00','35','19.500','39.00']);
    // تكلفة أعلى من سعر البيع: تنبيه، و«انهاء» مايحفظش لحد ما سعر البيع يتعدّل
    await type('203');await step('qty');await type('1');await step('cost');assert.equal(await page.inputValue('.sa-entry input[data-s="cost"]'),'10');
    await type('12');await msgHas(/أعلى من سعر بيعه \(10\.00\)/);await step('x');await type('122030');await nRows(2);
    await page.keyboard.press('Escape');await msgHas(/بعض الأصناف سعر تكلفتها أعلى من سعر بيعها \(DEMOSYRUP 100ML\)/);
    assert.equal(await page.$('.sa-pop'),null,'مفيش «انهاء» والتكلفة أعلى من سعر البيع');
    // «Options» (Alt+O): القايمة زي فارما فلاي، و5 = «تعديل سعر البيع»
    await page.keyboard.press('Alt+KeyO');await pop('opts');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="opts"] tbody tr',t=>t.map(r=>r.children[1].textContent)),['نوع الفاتورة','خصم اضافى','تكاليف اضافية','ملاحظات على الفاتورة','تعديل سعر البيع','اختصارات']);
    assert.match(await page.textContent('.sa-pop[data-name="opts"] tbody tr'),/بحساب سعر التكلفة لكل صنف/);
    await page.keyboard.press('Digit5');await pop('upd');
    await page.waitForFunction(()=>[...document.querySelectorAll('.sa-pop[data-name="upd"] [data-last]')].every(c=>c.textContent!=='…'));
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="upd"] thead th',h=>h.map(x=>x.textContent)),['الكود','اسم الصنف','التكلفة الجديدة','اخر سعر تكلفة','سعر البيع الحالى','سعر البيع الجديد','الربحية']);
    assert.match(await page.textContent('.sa-pop[data-name="upd"] .sa-err'),/بعض الأصناف سعر تكلفتها أعلى من سعر بيعها/);
    // «مع الحفاظ على نسبة الخصم»: خصم آخر شرا 25% ← 19.5 ÷ 0.75 = 26.00؛ الشراب مالوش خصم معروف فبيتكتب بإيد
    await page.click('.sa-pop[data-name="upd"] [data-calc]');
    assert.equal(await page.inputValue('.sa-pop[data-name="upd"] [data-np="0"]'),'26.00');
    await page.fill('.sa-pop[data-name="upd"] [data-np="1"]','15');
    assert.equal(await page.textContent('.sa-pop[data-name="upd"] .sa-err'),'');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="upd"] [data-pr]',t=>t.map(x=>x.textContent)),['25.00%','20.00%']);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-cost-updater-1366.png')})}
    await page.click('.sa-pop[data-name="upd"] [data-save]');await noPop();await msgHas(/عدد الاصناف اللتي تم تعديل سعر بيعها: 2/);
    r=await rows();assert.deepEqual(r.map(x=>[x.price,x.d1,x.cost,x.total]),[['26.00 جديد','25','19.500','39.00'],['15.00 جديد','20','12.000','12.00']],'السعر الجديد (هيتكتب في الكارت) والتكلفة زي ما هي');
    // «خصم اضافى» من «Options»: تحت الجدول، والمجموع الكلى بيقل
    await page.keyboard.press('Alt+KeyO');await pop('opts');await page.keyboard.press('Digit2');await pop('amt');await type('1');await noPop();
    assert.match(await page.textContent('.pu-vat'),/خصم اضافى -1\.00/);assert.equal(await page.textContent('.sa-total strong'),'50.00');
    await page.keyboard.press('Alt+KeyO');await pop('opts');await page.keyboard.press('Digit6');await pop('keys');
    assert.match(await page.textContent('.sa-pop[data-name="keys"]'),/Alt\+O/);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-keys-1366.png')})}
    await page.keyboard.press('Escape');await noPop();
    if(shots){await page.screenshot({path:path.join(shots,'purchases-costmode-1366.png')})}
    [side,below]=await fits();assert.ok(side<=1,'بحساب التكلفة: من غير سكرول بالعرض: '+side);assert.ok(below<=0,'بحساب التكلفة: الأزرار جوه الشاشة: '+below);
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('finish');
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'50.00');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-xd]'),'1.00');
    await focusIs('.sa-pop[data-name="finish"] [data-net]');
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة مشتريات رقم PI-4 · الإجمالي 50\.00/);
    const s4=db.buys[3];
    assert.equal(s4.cost_mode,true);assert.equal(s4.extra_discount,1);assert.equal(s4.net_total,50);
    assert.deepEqual(s4.lines.map(l=>[l.item_id,l.packs,l.price,l.cost,l.disc,l.disc2,!!l.set_price]),[[201,2,26,19.5,25,0,true],[203,1,15,12,20,0,true]]);
    await lbAsk(/حقيبة اللواصق/);await page.keyboard.press('KeyN');await pop('ask');await page.keyboard.press('KeyN');await noPop();
    assert.equal(await page.$('th[data-h="cost"].pu-on'),null,'الفاتورة الجديدة بحساب نسبة الخصم من الأول');
    // الفاتورة المحفوظة عليها نوعها، والتعديل بينزل بالتكلفة (المؤشر عند «التكلفة» وقيمتها زي ما اتحفظت)
    await openSaved('T-103');
    assert.match(await page.textContent('.pu-vinfo'),/نوع الفاتورة\s*بحساب سعر التكلفة لكل صنف/);
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(2);
    assert.match(await page.textContent('.sa-bill'),/بحساب سعر التكلفة لكل صنف/);assert.equal(await page.textContent('th[data-h="cost"]'),'التكلفة *');
    await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await page.keyboard.press('Home');await step('qty');await page.keyboard.press('Enter');await step('cost');
    assert.equal(await page.inputValue('.sa-entry input[data-s="cost"]'),'19.5');
    await page.keyboard.press('Escape');await nRows(2);
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);

    // الموبايل 412: الخانات تحت بعض والجدول بيتسحب جوه نفسه، والصفحة من غير سكرول بالعرض
    await page.setViewportSize({width:412,height:860});
    await page.keyboard.press('Control+KeyP');await page.waitForFunction(()=>document.querySelector('.sa-title').textContent==='فاتورة مشتريات');   // Ctrl+P من المرتجع بيفتح الفاتورة
    const wide=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(wide<=1,'412: الصفحة من غير سكرول بالعرض: '+wide);
    // الإجمالي وبيانات الصنف تحت بعض (عمود واحد): بعمودين كان مربع الإجمالي بيتقص من غير ما الصفحة تتسحب
    const under=await page.evaluate(()=>getComputedStyle(document.querySelector('.pu .sa-under')).gridTemplateColumns);
    assert.equal(under.split(' ').length,1,'412: عمود واحد تحت الجدول: '+under);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-412.png'),fullPage:true})}
    // «نوع الفاتورة» على 412 (أول Enter في رقم الفاتورة الفاضي)، و«Esc» = «بحساب نسبة الخصم» زي ما هي
    await page.focus('#puDoc');await page.keyboard.press('Enter');await pop('type');
    const wideT=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(wideT<=1,'412: نوع الفاتورة من غير سكرول بالعرض: '+wideT);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-type-412.png')})}
    await page.keyboard.press('Escape');await noPop();await focusIs('#puDoc');assert.equal(await page.$('th[data-h="cost"].pu-on'),null);
    // والفاتورة المحفوظة على 412: الجدول بيتسحب جوه نفسه، والصفحة من غير سكرول بالعرض
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','T-101');await page.keyboard.press('Enter');await pop('pview');
    const wideV=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(wideV<=1,'412: الفاتورة المحفوظة من غير سكرول بالعرض: '+wideV);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-view-412.png')})}
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(1);
    assert.equal(await page.textContent('.sa-title'),'تعديل فاتورة مشتريات رقم \u2068T-101\u2069');
    const wideE=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(wideE<=1,'412: التعديل من غير سكرول بالعرض: '+wideE);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-edit-412.png'),fullPage:true})}
    // «Options» ← «تعديل سعر البيع» على 412: الجدول بيتسحب جوه نفسه، والصفحة من غير سكرول بالعرض
    await page.focus('#puCode');await page.keyboard.press('Alt+KeyO');await pop('opts');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-options-412.png')})}
    await page.keyboard.press('Digit5');await pop('upd');
    const wideU=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(wideU<=1,'412: تعديل سعر البيع من غير سكرول بالعرض: '+wideU);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-updater-412.png')})}
    await page.keyboard.press('Escape');await noPop();
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','T-101');await page.keyboard.press('Enter');await pop('pview');
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(1);
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','T-101');await page.keyboard.press('Enter');await pop('pview');
    db.delBlock='من DEMONEG CREAM اتباع أو اتنقل جزء (الموجود 0 علبة من 1): الفاتورة مابتتمسحش. عدّلها وقلّل السطر ده على قد الموجود';
    await page.click('.sa-pop[data-name="pview"] [data-del]');await pop('ask');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>/الفاتورة مابتتمسحش/.test(document.querySelector('.sa-pop[data-name="pview"] .sa-err').textContent));
    assert.equal(db.dels.length,0);assert.equal(await page.textContent('.sa-title'),'تعديل فاتورة مشتريات رقم \u2068T-101\u2069','مااتمسحتش: التعديل زي ما هو');
    db.delBlock=null;
    await page.click('.sa-pop[data-name="pview"] [data-del]');await pop('ask');
    if(shots){await page.screenshot({path:path.join(shots,'purchases-delete-412.png')})}
    await page.keyboard.press('KeyY');await noPop();
    await msgHas(/اتمسحت: فاتورة مشتريات رقم T-101 · أصنافها طلعت من المخزون، و20\.00 طلعت من حساب المورد/);
    assert.equal(db.dels.length,1);assert.equal(db.dels[0].purchase_id,2);assert.ok(db.dels[0].client_uuid,'client_uuid');
    await nRows(0);assert.equal(await page.textContent('.sa-title'),'فاتورة مشتريات','كانت مفتوحة للتعديل: الشاشة رجعت فاتورة جديدة');
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','T-101');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/لا توجد فاتورة مشتريات لها الكود المدخل/.test(document.querySelector('.sa-pop[data-name="find"] .sa-count').textContent));
    await page.keyboard.press('Escape');await noPop();

    // «فاتورة بالقيمة» زي فارما فلاي (2026-12-17): كود 1 «أصناف متنوعة» (مالوش مخزون، سعره 1) سطر عادي بنفس المفاتيح: الكود ← الكمية = القيمة
    // (من غير حد الكمية) ← الخصم، من غير وقفة صلاحية ولا رقم تشغيلة، و«−» عليه بيرجّعه للمورد في الاشعار، ومالوش لواصق؛ وفي المرتجع من غير «اختيار تاريخ الصلاحية»
    await page.setViewportSize({width:1366,height:768});
    const nb=db.buys.length,nr=db.backs.length,nbag=db.bagAdds.length;
    // خانة «بالقيمة» مابتقفش حتى لو عمود «رقم التشغيلة» ظاهر (والأعمدة التانية مقفولة)
    for(const c of ['units','lot','tax','bonus','d2']){if(/\*$/.test(await page.textContent(`th[data-col="${c}"]`)))await page.click(`th[data-col="${c}"]`)}
    await page.click('th[data-col="lot"]');assert.equal(await page.textContent('th[data-col="lot"]'),'رقم التشغيلة *');
    await page.focus('#puDoc');await type('T-150');await page.keyboard.press('Enter');await type('9001');await focusIs('#puCode');
    await type('1');await step('qty');
    assert.match(await page.textContent('.sa-info'),/فاتورة بالقيمة: الصنف ده مالوش مخزون ولا صلاحية/);
    assert.equal(await page.isDisabled('.sa-entry input[data-s="x"]'),true,'بالقيمة: مفيش خانة صلاحية');
    assert.equal(await page.isDisabled('.sa-entry input[data-s="lot"]'),true,'ولا رقم تشغيلة');
    await type('12500');await step('d1');await type('2.5');await nRows(1);await focusIs('#puCode');   // 12500 فوق 9999 عادي: الكمية = القيمة
    r=await rows();assert.deepEqual([r[0].code,r[0].qty,r[0].d1,r[0].x,r[0].total],['1','12500','2.5','','12187.50']);
    if(shots){await page.screenshot({path:path.join(shots,'purchases-byvalue-1366.png')})}
    // «−» عليه زي أي سطر: سؤال، والاشعار بقيمته بعد الخصم، و«−» تاني بيشيله
    await page.keyboard.press('Minus');await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من ارجاع هذا الصنف على الفاتورة؟/);
    await page.keyboard.press('KeyY');await noPop();assert.equal(await page.locator('.sa-rows tr.back').count(),1,'السطر بالقيمة راجع');
    assert.match(await page.textContent('.pu .sa-foot, .pu'),/الإشعار[^0-9]*-?12187\.50/);assert.match(await page.textContent('.sa-info'),/إشعار: السطر ده بيرجع للمورد/);
    await page.keyboard.press('Escape');await pop('finish');assert.match(await page.textContent('.sa-pop[data-name="finish"]'),/الإشعار \(بيرجع للمورد\)/);
    await page.keyboard.press('Escape');await noPop();
    await page.keyboard.press('Minus');await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/متأكد من ازالة ارجاع/);await page.keyboard.press('KeyY');await noPop();
    assert.equal(await page.locator('.sa-rows tr.back').count(),0,'و«−» تاني: رجع شرا');
    await page.keyboard.press('Escape');await pop('finish');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'12187.50');
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(new RegExp('اتحفظت: فاتورة مشتريات رقم PI-'+(nb+1)+' · الإجمالي 12187\\.50'));
    await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تود سداد هذه الفاتورة؟/,'مفيش لواصق لسطر بالقيمة: على السداد على طول');
    await page.keyboard.press('KeyN');await noPop();
    const sv=db.buys[nb];assert.equal(sv.supplier_doc_no,'T-150');assert.equal(sv.net_total,12187.5);assert.equal(db.bagAdds.length,nbag,'مفيش حاجة راحت حقيبة اللواصق');
    assert.deepEqual(sv.lines.map(l=>[l.item_id,l.packs,l.disc,l.disc2,l.expiry,l.price,l.patch,!!l.returned]),[[1,12500,2.5,0,null,1,'',false]]);
    // «تعديل» الفاتورة: سطر كود 1 بينزل «بالقيمة» (من غير خانة صلاحية)، وShift+X يسيبها
    await openSaved('T-150');await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(1);
    await page.focus('#puCode');await page.keyboard.press('Minus');await pop('ask');await page.keyboard.press('KeyY');await noPop();assert.equal(await page.locator('.sa-rows tr.back').count(),1,'و«−» عليه في «تعديل» كمان');
    await page.keyboard.press('Minus');await pop('ask');await page.keyboard.press('KeyY');await noPop();assert.equal(await page.locator('.sa-rows tr.back').count(),0);
    await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Home');await step('qty');
    assert.match(await page.textContent('.sa-info'),/فاتورة بالقيمة/);assert.equal(await page.isDisabled('.sa-entry input[data-s="x"]'),true);
    await page.keyboard.press('Escape');await focusIs('#puCode');
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    // المرتجع: كود 1 من غير «اختيار تاريخ الصلاحية» ولا الموجود، والسطر بيروح للدفتر من غير تشغيلة
    await page.click('.ag-menu-btn:text-is("مشتريات")');await page.click('.ag-item:has-text("مرتجع مشتريات")');
    await page.waitForFunction(()=>(document.querySelector('.sa-title')||{}).textContent==='اشعار مرتجع مشتريات');await nRows(0);
    await page.focus('#puDoc');await type('R-9');await page.keyboard.press('Enter');await type('9001');
    await pop('loc');await page.keyboard.press('Enter');await focusIs('#puCode');
    await type('1');await step('qty');assert.equal(await page.$('.sa-pop[data-name="exp"]'),null,'المرتجع بالقيمة: من غير «اختيار تاريخ الصلاحية»');
    assert.match(await page.textContent('.sa-info'),/اشعار بالقيمة/);
    await type('3000');await step('d1');
    for(let i=0;i<4;i++){const s=await page.evaluate(()=>{const a=document.activeElement;return a&&a.closest('.sa-entry')?a.getAttribute('data-s'):null});if(!s)break;await page.keyboard.press('Enter')}
    await nRows(1);await focusIs('#puCode');
    r=await rows();assert.deepEqual([r[0].code,r[0].x,r[0].qty,r[0].total],['1','من غير','3000','3000.00']);
    if(shots){await page.setViewportSize({width:412,height:860});await page.screenshot({path:path.join(shots,'preturns-byvalue-412.png'),fullPage:true});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: المرتجع بالقيمة من غير سكرول بالعرض');
      await page.setViewportSize({width:1366,height:768});await page.focus('#puCode')}
    await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');
    await msgHas(new RegExp('اتحفظت: اشعار مرتجع رقم PR-'+(nr+1)));
    assert.deepEqual(db.backs[nr].lines,[{item_id:1,batch_id:null,packs:3000,bonus:0,price:1,disc:0,disc2:0}]);assert.equal(db.backs[nr].net_total,3000);

    // الرقم اتغيّر لرقم مكرر بعد ما المورد اتختار: الدفتر بيرفض وقت الحفظ، فنفس السؤالين، و«نعم» بيحفظ بنفس الرقم (dup_ok)
    await page.keyboard.press('Control+KeyP');await page.waitForFunction(()=>document.querySelector('.sa-title').textContent==='فاتورة مشتريات');await focusIs('#puDoc');
    await type('T-160');await page.keyboard.press('Enter');await type('9001');await focusIs('#puCode');
    await type('1');await step('qty');await type('50');await step('d1');await type('0');await nRows(1);
    await page.fill('#puDoc','T-100');
    const nb2=db.buys.length;
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await pop('msg');assert.match(await page.textContent('.sa-pop[data-name="msg"]'),/تم ادخال فاتورة سابقة لها نفس هذا الرقم \(فاتورتنا PI-1\)/);
    assert.equal(db.buys.length,nb2,'الرفض الأول مااتحفظش');
    await page.keyboard.press('Enter');await pop('ask');await page.keyboard.press('KeyY');
    await msgHas(new RegExp('اتحفظت: فاتورة مشتريات رقم PI-'+(nb2+1)));
    assert.equal(db.buys[nb2].supplier_doc_no,'T-100');assert.equal(db.buys[nb2].dup_ok,true);
    await pop('ask');await page.keyboard.press('KeyN');await noPop();
    assert.equal(db.buys.filter(b=>b.supplier_doc_no==='T-100').length,2,'فاتورتين بنفس الرقم لنفس المورد');

    // ------------------------------------------------ شغل الكيبورد زي اللي بيدخّل فواتير بسرعة (طلبه 2026-12-23 «جربها مرة واتنين وتلاتة»)
    const nb3=db.buys.length;
    // رقم مورد غلط: بيتحدد، فالصح بيحل محله من غير مسح، والرسالة بتتشال
    await page.focus('#puDoc');await type('T-170');await page.keyboard.press('Enter');await type('7777');await msgHas(/مفيش مورد بالرقم 7777/);
    await type('9001');await focusIs('#puCode');assert.equal(await page.textContent('#puSupName'),'مخزن تجربة');
    assert.doesNotMatch(await page.textContent('.sa-msg'),/مفيش مورد/);
    // الكود والكمية والخصم والصلاحية ورا بعض والصنف لسه بينزل: كل رقم في خانته
    db.slow=350;
    await page.keyboard.type('203');await page.keyboard.press('Enter');for(const v of ['4','15','052031']){await page.keyboard.type(v);await page.keyboard.press('Enter')}
    await page.waitForFunction(()=>{const e=document.querySelector('.sa-entry input[data-s="x"]');return !e||e.value==='052031'});db.slow=0;
    if(await page.$('.sa-entry')){await step('lot');await page.keyboard.press('Enter')}   // عمود التشغيلة لسه مفتوح من فوق
    await nRows(1);await focusIs('#puCode');
    r=await rows();assert.deepEqual([r[0].code,r[0].qty,r[0].d1,r[0].x],['203','4','15','05/2031'],'الأرقام اللي سبقت الصنف');
    // اسم صنف أوله I أو U أو Shift+X والفاتورة فيها سطور: بيتكتب في خانة الكود، ومابيفتحش السعر ولا الجرد ولا الإلغاء
    for(const [w,d] of [['insul',0],['insul',300],['ursof',0],['ursof',300],['Xarel',0],['Imodium',0]]){
      if(/^[A-Z]/.test(w)){await page.keyboard.press('Shift+Key'+w[0]);await page.keyboard.type(w.slice(1))}else await page.keyboard.type(w,{delay:d});await page.waitForFunction(w=>!document.querySelector('.sa-pop')&&document.querySelector('#puCode').value===w,w);
      await page.keyboard.press('Enter');await pop('search');assert.equal(await page.inputValue('.sa-pop[data-name="search"] input'),w);await page.keyboard.press('Escape');await noPop();
      await page.fill('#puCode','');await nRows(1)}
    // والحرف لوحده بيفتح شباكه زي الأول
    await page.keyboard.press('ArrowUp');await page.keyboard.press('KeyI');await pop('price');await page.keyboard.press('Escape');await noPop();
    await page.keyboard.press('ArrowDown');
    // تعديل قلّل صنف عن اللي طلع منه: بيتقال بالاسم قبل الحفظ، و«لا» مابتبعتش
    await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    const eds=db.edits.length;db.gone=true;{const docs=db.buys.map(b=>b.supplier_doc_no);await openSaved(db.buys.filter(b=>b.supplier_doc_no&&docs.indexOf(b.supplier_doc_no)===docs.lastIndexOf(b.supplier_doc_no)&&b.lines.every(l=>l.item_id!==1)).pop().supplier_doc_no)}
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length>0);await page.focus('#puCode');
    await page.keyboard.press('Escape');await pop('finish');await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/رصيد الصلاحية هيبقى بالسالب: DEMO[A-Z ]+.*\(طلع منه 900 والفاتورة بقى فيها/);
    await page.keyboard.press('KeyN');await noPop();assert.equal(db.edits.length,eds,'«لا»: التعديل مااتبعتش');db.gone=false;
    // تعديل اتشالت سطوره كلها: بيسأل «تحذف الفاتورة كلها؟» (كان بيقفل ساكت والتعديل يفضل مفتوح)، و«لا» بيفضل في التعديل
    for(let i=await page.$$eval('.sa-rows tr',t=>t.length);i>0;i--){await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');await step('qty');await page.fill('.sa-entry input[data-s="qty"]','0');for(let k=0;k<9&&await page.$('.sa-entry input[data-s="qty"]');k++){await page.keyboard.press('Enter');await page.waitForTimeout(60)}await focusIs('#puCode');await nRows(i-1)}
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('ask');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/مفيش أصناف في الفاتورة رقم .*تحذف الفاتورة كلها؟/);
    await page.keyboard.press('KeyN');await noPop();await msgHas(/لسه بتعدّل الفاتورة/);
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();
    assert.equal(await page.textContent('.sa-title'),'فاتورة مشتريات');assert.equal(db.buys.length,nb3,'ولا حاجة اتحفظت بالغلط');

    // ---- «بحث عن صنف» زي فارما فلاي (طلبه 2026-12-26): السعر من / الى، الفئة، المورد، بالكيبورد، في الفاتورة والمرتجع (find.js)
    db.cats=[{id:1,no:3,name_ar:'TABLETS + CAPSULES'},{id:2,no:84,name_ar:'DROPS'}];
    for(let i=0;i<130;i++)db.items.push({id:9000+i,name_en:'SAMPLE '+String(i).padStart(3,'0')+(i%2?' DROPS':' TAB'),name_ar:'',pack_parts:1,price:40+(i%20),pass_through:false,track_stock:true,active:true,onhand:i%4?0:6,has_expiry:true,last:null,
      supplier:i%5?'مخزن تجربة':'شركة تجربة',category:i%2?'DROPS':'TABLETS + CAPSULES',batches:{1:i%8?[]:[{batch_id:90000+i,expiry:'2029-06-28',qty:4}],2:[]}});
    // مالوش رصيد يتباع (صلاحيته خلصت) وموجود في المخزن: لازم يبان في المرتجع
    db.items.push({id:9200,name_en:'SAMPLE OLD',name_ar:'',pack_parts:1,price:47,pass_through:false,track_stock:true,active:true,onhand:0,has_expiry:true,last:null,supplier:'مخزن تجربة',category:'TABLETS + CAPSULES',batches:{1:[{batch_id:92000,expiry:'2025-01-31',qty:4}],2:[]}});
    const SP='.sa-pop[data-name="search"]',cnt=re=>page.waitForFunction(s=>{const w=document.querySelector('.sa-pop[data-name="search"]');return w&&new RegExp(s).test(w.querySelector('.sa-count').textContent)},re.source);
    const found=()=>page.$$eval(SP+' .sa-list tbody tr[data-k]',t=>t.map(r=>[r.children[0].textContent,Number(r.children[2].textContent),r.children[3].textContent]));
    const onF=()=>page.evaluate(()=>{const a=document.activeElement;return a.id||a.getAttribute('data-open')||(a.hasAttribute('data-p1')?'p1':a.hasAttribute('data-p2')?'p2':a.tagName)});
    const po0=await page.getAttribute('[data-key="po"]','aria-checked');if(po0==='true')await page.keyboard.press('F2');
    await page.focus('#puDoc');await type('T-FIND');await page.keyboard.press('Enter');await page.focus('#puSup');await type('9002');await page.waitForFunction(()=>!/اختار/.test(document.querySelector('.sa-msg').textContent));
    await page.focus('#puCode');await page.keyboard.press('Enter');await pop('search');
    for(const [k,f] of [['ArrowDown','p1'],['ArrowDown','p2'],['ArrowDown','cat'],['ArrowDown','sup'],['ArrowUp','cat'],['F4','p1']]){await page.keyboard.press(k);assert.equal(await onF(),f)}
    await page.keyboard.type('45');await cnt(/البحث: 7$/);await page.keyboard.press('ArrowDown');await page.keyboard.type('46');await cnt(/البحث: 14$/);
    await page.keyboard.press('ArrowDown');await page.keyboard.type('dr');await pop('fpick');await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===1);
    await page.keyboard.press('Enter');assert.equal(await onF(),'sup');await cnt(/البحث: 7$/);assert.ok((await found()).every(r=>r[1]===45));
    await page.keyboard.press('ArrowDown');await page.waitForSelector(SP+' tbody tr.on');await page.keyboard.press('ArrowDown');const got=(await found())[1][0];
    await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="search"]'));await page.waitForFunction(n=>{const e=document.querySelector('.sa-entry');return e&&e.textContent.includes(n)},'SAMPLE '+got.slice(1));   // الصنف المختار نزل في السطر
    await page.keyboard.press('Escape');await focusIs('#puCode');
    // المرتجع: نفس الخانات، والأصناف اللي عليها رصيد في المخزن المختار بس، والموجود هو اللي فيه
    await page.click('.ag-menu-btn:text-is("مشتريات")');await page.click('.ag-item:has-text("مرتجع مشتريات")');
    await page.waitForFunction(()=>document.querySelector('.sa-title').textContent==='اشعار مرتجع مشتريات');
    if(await page.getAttribute('[data-key="inloc"]','aria-checked')!=='true'){await page.focus('#puCode');await page.keyboard.press('F2')}
    await page.focus('#puCode');await page.keyboard.press('Enter');await pop('search');await page.keyboard.press('F4');await page.keyboard.type('40');await page.keyboard.press('ArrowDown');await page.keyboard.type('50');
    await cnt(/البحث: \d+/);await page.waitForFunction(()=>{const w=document.querySelector('.sa-pop[data-name="search"]'),t=[...w.querySelectorAll('tbody tr[data-k]')];return t.length&&t.every(r=>Number(r.children[2].textContent)<=50)});
    {const want=db.items.filter(i=>i.id>=9000&&(i.batches[1]||[]).length&&i.price>=40&&i.price<=50).map(i=>String(i.id)),l=(await found()).filter(r=>Number(r[0])>=9000);
      assert.deepEqual(l.map(r=>r[0]).sort(),want.sort(),'اللي عليه رصيد في المخزن وبالسعر ده بس');assert.ok(l.every(r=>r[2]==='4'),'والموجود هو اللي في المخزن');assert.ok(l.some(r=>r[0]==='9200'),'اللي صلاحيته خلصت بيبان في المرتجع');}
    await page.keyboard.press('Escape');await noPop();
    // مخزن فيه أصناف كتير: القايمة بتكمّل على دفعات لحد آخرها
    for(let i=0;i<700;i++)db.items.push({id:20000+i,name_en:'BULK '+String(i).padStart(3,'0'),name_ar:'',pack_parts:1,price:170,pass_through:false,track_stock:true,active:true,onhand:i%2,has_expiry:true,last:null,supplier:'مخزن تجربة',category:'DROPS',batches:{1:i%2?[{batch_id:300000+i,expiry:'2029-06-28',qty:1}]:[],2:[]}});
    await page.focus('#puCode');await page.keyboard.press('Enter');await pop('search');await page.keyboard.press('F4');await page.keyboard.type('17');await page.waitForTimeout(120);await page.keyboard.type('0');await cnt(/البحث: 50\+/);
    await page.keyboard.press('PageDown');for(let i=0;i<40;i++){await page.keyboard.press('PageDown');await page.waitForTimeout(25)}await cnt(/البحث: 350 /);
    {const l=await found();assert.equal(new Set(l.map(r=>r[0])).size,350);assert.ok(l.every(r=>Number(r[0])%2===1&&r[2]==='1'));assert.equal(await page.$$eval(SP+' tbody tr',t=>t.findIndex(r=>r.classList.contains('on'))),349,'وصل لآخر صنف');}
    await page.keyboard.press('Escape');await noPop();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('AGZA PURCHASES OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
