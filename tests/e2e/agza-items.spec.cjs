// «أجزا» المرحلة 3 (2026-12-07): شاشة «برنامج تعريف الأصناف» (Ctrl+I) في agza.html. الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف
// مصنوعة: مفيش PostgreSQL ولا أي طلب بره. بيجرب: البحث (اسم عربي وإنجليزي، كود، @باركود)، عدد النتيجة، فتح الكارت بـ Enter،
// تغيير السعر وسؤال التأكيد، الباركود (إضافة ومسح وتكرار)، الخروج من غير حفظ، صنف جديد، نسخ الصنف، حركة الصنف، المكونات،
// وحذف (إلغاء) صنف. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const MODERN=process.env.AGZA_DESIGN==='modern';   // agza-modern-same
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: أصناف مصنوعة (مش من الصيدلية)، وكل كتابة بتتسجّل
function fakeBooks(){
  const db={bag:[],bagAdds:[],stockAdds:[],noStock:true,items:[
    {id:101,name_en:'DEMOCOLD 500MG 20TAB',name_ar:'ديموكولد 500 مجم 20 قرص',category_id:9,main_category_id:1,supplier_id:10001,pack_parts:2,public_price:42.5,is_fridge:false,track_stock:true,variable_price:false,active:true,onhand_units:7,
      reorder_visible:true,reorder_general:false,bag_id:null,min_stock:2,reorder_note:null,name_old:'DEMOCOLD 500MG 20 TABS'},
    {id:102,name_en:'DEMOCOLD SYRUP 120ML',name_ar:'ديموكولد شراب',category_id:21,main_category_id:1,supplier_id:10001,pack_parts:1,public_price:31,is_fridge:false,track_stock:true,variable_price:false,active:true,onhand_units:-2},
    {id:103,name_en:'SAMPLEZINC DROPS',name_ar:null,category_id:15,main_category_id:1,supplier_id:10002,pack_parts:1,public_price:null,is_fridge:true,track_stock:true,variable_price:true,active:true,onhand_units:0},
    {id:104,name_en:'OLD SAMPLE CREAM',name_ar:'كريم قديم',category_id:3,main_category_id:2,supplier_id:10002,pack_parts:1,public_price:18,is_fridge:false,track_stock:true,variable_price:false,active:false,onhand_units:0},
    {id:105,name_en:'DEMOPACK BOX',name_ar:'علبة تجربة',category_id:null,main_category_id:2,supplier_id:10001,pack_parts:1,public_price:5,is_fridge:false,track_stock:false,variable_price:false,active:true,onhand_units:0}],
    sups:[{id:10001,name:'DEMO SUPPLIER',active:true},{id:10002,name:'SAMPLE STORE',active:true},{id:10003,name:'OLD STORE',active:false}],
    mains:[{id:1,no:1,name:'أدوية تجربة',active:true},{id:2,no:2,name:'مستحضرات تجربة',active:true},{id:3,no:3,name:'نوعية موقوفة',active:false},{id:4,no:4,name:'غير مخصص',active:true}],
    cats:[{id:9,name_ar:'TABLETS + CAPSULES'},{id:21,name_ar:'SYRUPS + SUSPENSIONS'},{id:15,name_ar:'DROPS'},{id:3,name_ar:'CREAMS'}],
    bars:[{barcode:'6221234567890',item_id:101},{barcode:'6229999999999',item_id:102}],
    contents:[{master_item_id:105,item_id:101,qty_units:3}],
    moves:[{item_id:101,business_day:'2026-12-05',doc_type:'sale',op:'مبيعات',qty_units:-2,balance_after:9,at:'2026-12-05T10:00:00',no:'S-17',party:'عميل تجربة'},
           {item_id:101,business_day:'2026-12-04',doc_type:'purchase',qty_units:11,balance_after:11,at:'2026-12-04T09:00:00',no:'P-4',party:'DEMO SUPPLIER'}],
    sci:[{id:1001,name:'Paracetamol'},{id:1002,name:'Pseudoephedrine'},{id:1003,name:'Chlorpheniramine'}],itemSci:[{sci_id:1001,item_id:101,concentration:500}],sciCalls:[],
    prices:[],writes:[],calls:[],nextId:1000000,
    offers:[{id:7,name:'عرض تجربة',pct:5,from:'2026-12-01T00:00',to:'2026-12-31T23:59',state:'running',user:'م. طاهر',ids:[101,102]}],offerSaves:[],offerDrops:[],
    pics:[],picAdds:[],picMains:[],picDels:[],
      sns:[{id:801,item_id:101,serial:'DEMO-SN-OLD',sold:true,customers:{name:'عميل تجربة'}}],snAdds:[],snDels:[]};
  const listRow=i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,public_price:i.public_price,pack_parts:i.pack_parts,onhand_units:i.onhand_units,
    category:(db.cats.find(c=>c.id===i.category_id)||{}).name_ar||null,active:i.active});
  function idsOf(v){const m=/^in\.\((.*)\)$/.exec(v||'');return m?m[1].split(',').map(Number):null}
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
    if(p==='/categories')return json(200,db.cats);
    if(p==='/main_categories')return json(200,db.mains);
    if(p==='/suppliers')return json(200,db.sups);
    if(p==='/vat_types')return json(200,[{id:1,name:'ضريبة تجربة',pct:14,active:true}]);   // «تطبيق ضريبة القيمة المضافة» (vat.js)
    // «جرد الصنف [F6]»: شاشة الجرد بتطلب الصنف ده بالكود في كل مخازنه (زي فارما فلاي)
    if(p==='/rpc/count_item_sheet'){db.countAsk=body;const it=db.items.find(i=>i.id===body.p_item);
      return json(200,it?[{item_id:it.id,name:it.name_en,parts:it.pack_parts,price:it.public_price,location_id:1,store:'المخزن الرئيسي',units:it.onhand_units,x:false}]:[])}
    if(p==='/v_item_list'&&db.slow&&sp.get('and'))await new Promise(ok=>setTimeout(ok,db.slow));   // دفتر بطيء
    if(p==='/v_item_list'){
      let rows=db.items.slice();
      const id=sp.get('id');
      if(id&&id.startsWith('eq.'))rows=rows.filter(i=>i.id===Number(id.slice(3)));
      else if(idsOf(id))rows=rows.filter(i=>idsOf(id).includes(i.id));
      if(sp.get('active')==='eq.true')rows=rows.filter(i=>i.active);
      const and=sp.get('and');
      if(and){const ts=[...and.matchAll(/name_en\.ilike\.(\*?)([^,*)]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()}));   // «*t*» في أي حتة، «t*» أول الاسم
        rows=rows.filter(i=>ts.every(({mid,t})=>[i.name_en,i.name_ar||''].some(n=>mid?n.toLowerCase().includes(t):n.toLowerCase().startsWith(t))))}
      rows.sort((a,b)=>a.name_en.localeCompare(b.name_en));
      return json(200,rows.slice(0,Number(sp.get('limit')||1000)).map(listRow));
    }
    if(p==='/rpc/item_next_code')return json(200,db.nextId);   // GetItemsNextCode
    if(p==='/items'){
      // «بحث عن صنف» (F2): ‎/items?select=id بفلاتر المورد والفئة والسعر والاسم والنشط
      if(m==='GET'&&sp.get('select')==='id'){let rows=db.items.slice();const g=k=>sp.get(k);db.advAsk=decodeURIComponent(u.search);
        if(g('active')==='eq.true')rows=rows.filter(i=>i.active);
        if(g('supplier_id'))rows=rows.filter(i=>i.supplier_id===Number(g('supplier_id').slice(3)));
        if(g('category_id'))rows=rows.filter(i=>i.category_id===Number(g('category_id').slice(3)));
        sp.getAll('public_price').forEach(v=>{const n=Number(v.slice(4));if(v.startsWith('gte.'))rows=rows.filter(i=>i.public_price!=null&&i.public_price>=n);if(v.startsWith('lte.'))rows=rows.filter(i=>i.public_price!=null&&i.public_price<=n)});
        if(idsOf(g('id')))rows=rows.filter(i=>idsOf(g('id')).includes(i.id));
        const and=g('and');
        if(and){const ts=[...and.matchAll(/name_en\.ilike\.(\*?)([^,*)]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()}));
          rows=rows.filter(i=>ts.every(({mid,t})=>[i.name_en,i.name_ar||''].some(n=>mid?n.toLowerCase().includes(t):n.toLowerCase().startsWith(t))))}
        rows.sort((a,b)=>a.name_en.localeCompare(b.name_en));return json(200,rows.slice(0,Number(g('limit')||1000)).map(i=>({id:i.id})))}
      if(m==='GET'){
        const id=sp.get('id');let rows=db.items;
        if(id&&id.startsWith('eq.'))rows=rows.filter(i=>i.id===Number(id.slice(3)));else if(idsOf(id))rows=rows.filter(i=>idsOf(id).includes(i.id));
        // «هذا الصنف مسجل بالبرنامج من قبل بنفس الاسم والسعر»: name_en=ilike.<الاسم> و public_price=eq.<السعر>
        const nm=sp.get('name_en'),pr=sp.get('public_price');
        if(nm&&nm.startsWith('ilike.'))rows=rows.filter(i=>i.name_en.toLowerCase()===nm.slice(6).toLowerCase());
        if(pr&&pr.startsWith('eq.'))rows=rows.filter(i=>Number(i.public_price)===Number(pr.slice(3)));
        return json(200,rows);
      }
      if(m==='PATCH'){const id=Number(sp.get('id').slice(3)),it=db.items.find(i=>i.id===id);
        if(db.refuse){db.refuse=false;return json(200,[])}   // الدفتر رفض (مالوش حق يعدّل الأصناف)
        if(!it)return json(200,[]);if('public_price' in body&&body.public_price!==it.public_price)db.prices.push({item_id:id,old_price:it.public_price,new_price:body.public_price});   // زي تريجر سجل الأسعار
        if('name_en' in body&&body.name_en!==it.name_en)it.name_old=it.name_en;   // وتريجر الاسم القديم
        Object.assign(it,body);db.writes.push({op:'PATCH items',id,body});return json(200,[it])}
      if(m==='POST'&&body.id!=null&&db.items.some(i=>i.id===body.id))return json(409,{code:'23505',message:'duplicate key value violates unique constraint "items_pkey"'});
      if(m==='POST'){const it=Object.assign({id:db.nextId++,onhand_units:0},body);db.items.push(it);db.writes.push({op:'POST items',id:it.id,body});return json(201,[it])}
    }
    if(p==='/item_barcodes'){
      if(m==='GET'){
        const b=sp.get('barcode'),iid=sp.get('item_id');let rows=db.bars;
        if(b)rows=rows.filter(x=>x.barcode===b.slice(3));if(iid)rows=rows.filter(x=>x.item_id===Number(iid.slice(3)));
        return json(200,rows);
      }
      if(m==='POST'){if(db.failBar){db.failBar=false;return json(500,{message:'demo'})}body.forEach(r=>db.bars.push(r));db.writes.push({op:'POST barcodes',body});return json(201)}
      if(m==='DELETE'){const iid=Number(sp.get('item_id').slice(3)),gone=/^in\.\((.*)\)$/.exec(sp.get('barcode'))[1].split(',');
        const del=db.bars.filter(x=>x.item_id===iid&&gone.includes(x.barcode));db.bars=db.bars.filter(x=>!del.includes(x));
        db.writes.push({op:'DELETE barcodes',gone});return json(200,del)}
    }
    if(p==='/rpc/item_contents_set'){db.partSets=(db.partSets||[]).concat([body.p]);const mid=body.p.item_id;
      db.contents=db.contents.filter(c=>c.master_item_id!==mid).concat(body.p.lines.map(l=>({master_item_id:mid,item_id:l.item_id,qty_units:l.qty_units})));
      return json(200,db.contents.filter(c=>c.master_item_id===mid).sort((a,b)=>a.item_id-b.item_id).map(c=>{const i=db.items.find(x=>x.id===c.item_id);return {item_id:c.item_id,qty_units:c.qty_units,name:i.name_en,parts:i.pack_parts}}))}
    if(p==='/item_contents'&&sp.get('item_id'))return json(200,db.contents.filter(c=>c.item_id===Number(sp.get('item_id').slice(3))).map(c=>{const k=db.items.find(x=>x.id===c.master_item_id);return {qty_units:c.qty_units,card:{name_en:k.name_en}}}));
    if(p==='/item_contents'&&db.failParts){db.failParts=false;return json(500,{message:'demo'})}
    if(p==='/item_contents')return json(200,db.contents.filter(c=>c.master_item_id===Number(sp.get('master_item_id').slice(3))));
    // «صنف (له رصيد) يصنع من المكونات التالية» (ph.item_recipe / item_recipe_set): الوصفة لعبوة بتكلفتها (أرقام مصنوعة)
    if(p==='/item_recipes')return json(200,(db.recipes||[]).filter(r=>r.master===Number(sp.get('master_item_id').slice(3))).map(r=>({item_id:r.item_id,qty_units:r.qty_units})));
    if(p==='/rpc/item_recipe'||p==='/rpc/item_recipe_set'){
      const COST={101:5,102:10};
      if(p==='/rpc/item_recipe_set'){db.recSets=(db.recSets||[]).concat([body.p]);const mi=db.items.find(i=>i.id===body.p.item_id);mi.manufactured=body.p.manufactured;
        db.recipes=(db.recipes||[]).filter(r=>r.master!==mi.id).concat(body.p.lines.map(l=>({master:mi.id,item_id:l.item_id,qty_units:l.qty_units})))}
      const rid=p==='/rpc/item_recipe'?body.p_item:body.p.item_id,ri=db.items.find(i=>i.id===rid);
      const lines=(db.recipes||[]).filter(r=>r.master===rid).map(r=>{const c=db.items.find(i=>i.id===r.item_id),uc=COST[r.item_id];
        return {item_id:r.item_id,name:c.name_en,parts:c.pack_parts,qty_units:r.qty_units,raw_material:r.item_id===101,unit_cost:uc==null?null:uc,cost:uc==null?null:Math.round(uc*r.qty_units*100)/100}})
        .sort((a,b)=>a.name.localeCompare(b.name));
      return json(200,{item_id:rid,manufactured:!!(ri&&ri.manufactured),raw_material:!!(ri&&ri.raw_material),lines,total_cost:lines.reduce((s,l)=>s+(l.cost||0),0),no_cost:lines.filter(l=>l.unit_cost==null).length});
    }
    if(p==='/v_item_card'){let mv=db.moves.filter(x=>x.item_id===Number(sp.get('item_id').slice(3))).sort((a,b)=>b.at.localeCompare(a.at));
      const dt=/^in\.\((.*)\)$/.exec(sp.get('doc_type')||'');if(dt)mv=mv.filter(x=>dt[1].split(',').includes(x.doc_type));
      return json(200,mv.slice(0,Number(sp.get('limit')||1000)))}
    // «كارت الصنف لـــ…» [F8] (ph.item_moves) و«حركة مشتريات هذا الصنف» [F9] (ph.item_purchases)
    if(p==='/rpc/item_moves')return json(200,db.moves.filter(x=>x.item_id===body.p_item).sort((a,b)=>b.at.localeCompare(a.at)).map(x=>({at:x.at.replace('T',' ').slice(0,16),day:x.business_day,
      type:x.doc_type,op:x.op,no:x.no,qty:x.qty_units,balance:x.balance_after,store_balance:x.balance_after,store:'المخزن الرئيسي',party:x.party,user:'م. طاهر'})));
    // عروض الصنف (ph.item_offers / item_offer_drop) و«عروض خصم سعر» (ph.save_offer)
    if(p==='/rpc/item_offers')return json(200,db.offers.filter(o=>o.ids.includes(body.p_item)).map(o=>({id:o.id,name:o.name,pct:o.pct,from:o.from,to:o.to,state:o.state,user:o.user,items:o.ids.length})));
    if(p==='/rpc/item_offer_drop'){db.offerDrops.push(body.p);const o=db.offers.find(x=>x.id===body.p.offer_id),one=o.ids.length===1;if(one)o.state='stopped';else o.ids=o.ids.filter(i=>i!==body.p.item_id);return json(200,{id:o.id,name:o.name,stopped:one})}
    if(p==='/rpc/save_offer'){db.offerSaves.push(body.p);const id=100+db.offerSaves.length;db.offers.unshift({id,name:body.p.name,pct:body.p.pct,from:body.p.from,to:body.p.to,state:'soon',user:'م. طاهر',ids:body.p.items});return json(200,{id,repeat:false})}
    // «ارقام متسلسلة» (ph.item_serials و item_serial_add / item_serial_delete)
    if(p==='/item_serials'){const iid=Number((sp.get('item_id')||'eq.0').slice(3));return json(200,db.sns.filter(x=>x.item_id===iid).sort((a,b)=>(a.sold-b.sold)||(a.id-b.id)))}
    if(p==='/rpc/item_serial_add'){db.snAdds.push(body);const s=String(body.p_serial).trim();if(db.sns.some(x=>x.item_id===body.p_item&&x.serial.toLowerCase()===s.toLowerCase()))return json(400,{message:'الرقم المتسلسل ده متسجل للصنف قبل كده'});
      const id=900+db.snAdds.length;db.sns.push({id,item_id:body.p_item,serial:s,sold:false,customers:null});return json(200,{id,serial:s})}
    if(p==='/rpc/item_serial_delete'){db.snDels.push(body.p_id);db.sns=db.sns.filter(x=>x.id!==body.p_id);return json(200,{deleted:body.p_id})}
    // «صورة الصنف» (ph.item_pics و item_pic_add / item_pic_main / item_pic_delete)
    if(p==='/item_pics'){let rows=db.pics.slice();const iid=sp.get('item_id'),ids=idsOf(sp.get('id'));
      if(iid)rows=rows.filter(x=>x.item_id===Number(iid.slice(3)));if(sp.get('is_main')==='is.true')rows=rows.filter(x=>x.is_main);if(ids)rows=rows.filter(x=>ids.includes(x.id));
      rows.sort((a,b)=>(b.is_main-a.is_main)||(a.id-b.id));const cols=(sp.get('select')||'').split(',');return json(200,rows.map(x=>Object.fromEntries(cols.map(c=>[c,x[c]]))))}
    if(p==='/rpc/item_pic_add'){db.picAdds.push(body);const n=db.pics.filter(x=>x.item_id===body.p_item).length;if(n>=10)return json(400,{message:'للصنف 10 صور: احذف صورة الأول'});
      const id=500+db.picAdds.length;db.pics.push({id,item_id:body.p_item,data:body.p_data,is_main:n===0});return json(200,{id,main:n===0,count:n+1})}
    if(p==='/rpc/item_pic_main'){db.picMains.push(body.p_id);const x=db.pics.find(q=>q.id===body.p_id);db.pics.forEach(q=>{if(q.item_id===x.item_id)q.is_main=q.id===x.id});return json(200,{item_id:x.item_id,main:x.id})}
    if(p==='/rpc/item_pic_delete'){db.picDels.push(body.p_id);const x=db.pics.find(q=>q.id===body.p_id);db.pics=db.pics.filter(q=>q!==x);
      if(x.is_main){const nx=db.pics.find(q=>q.item_id===x.item_id);if(nx)nx.is_main=true}return json(200,{item_id:x.item_id})}
    if(p==='/rpc/item_costs')return json(200,body.p_item===101&&!db.noBuys?{last_cost:30.6,avg_cost:28.1}:{last_cost:null,avg_cost:null});
// «تكلفة مخزون الصنف» (ph.item_stock_cost): الرصيد بكل مخزن وتاريخ وقيمته
if(p==='/rpc/item_stock_cost'){db.costAsk=body;return json(200,db.stockCost||{name:'DEMOCOLD 500MG 20TAB',pack_parts:2,price:42.5,units:9,sale:191.25,cost:137.7,average:126.45,last_cost:30.6,avg_cost:28.1,law_missing:false,
  rows:[{store:'المخزن الرئيسي',expiry:'2027-08-31',units:6,sale:127.5,cost:91.8},{store:'المخزن الرئيسي',expiry:'2028-02-29',units:3,sale:63.75,cost:45.9}]})}
    if(p==='/rpc/item_purchases')return json(200,body.p_item===101?[{no:'P-4',doc_no:'INV-77',date:'2026-12-04',supplier:'DEMO SUPPLIER',packs:5,bonus:1,price:42.5,cost:30.6,net_cost:25.5,discount:40,expiry:'2027-08-31'}]:[]);
    // «المواد الفعالة» (ph.sci_list / item_sci / ph.sci_item_set)
    // اللواصق (labels.js): [F7] و«لكل كميات هذا الصنف»
    if(p==='/rpc/labels_item')return json(200,body.p_item===101?{item_id:101,name:'DEMOCOLD 500MG 20TAB',price:42.5,parts:1,vendor:'DEMO',barcode:'6220000000006',batches:[{expiry:'2027-08',packs:4},{expiry:'2028-06',packs:1}]}:null);
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:[{id:1,name:'zebra2',default:true,page_w:4.1,page_h:2.8,label_w:3.8,label_h:1.25,cols:1,rows:2,left_margin:0.2,top_margin:0,h_gap:0,v_gap:0,elements:[{type:0,x:0.1,y:0.05,size:7},{type:5,x:2.7,y:0.9,size:7},{type:1,x:0.5,y:0.4,size:12,align:1}]}],bag:db.bag});
    if(p==='/rpc/labels_bag_add'){db.bagAdds.push(body.p);body.p.lines.forEach(l=>db.bag.push({id:db.bag.length+1,item_id:l.item_id,name:'DEMOCOLD 500MG 20TAB',expiry:l.expiry,packs:l.packs,price:42.5,vendor:'DEMO',src:body.p.src,barcode:'6220000000006'}));return json(200,{added:body.p.lines.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_add_stock'){db.stockAdds.push(body.p);if(db.noStock)return json(200,{added:0,in_bag:db.bag.length});db.bag.push({id:db.bag.length+1,item_id:101,name:'DEMOCOLD 500MG 20TAB',expiry:'2027-08',packs:4,price:42.5,vendor:'DEMO',src:body.p.src,barcode:'6220000000006'});return json(200,{added:1,in_bag:db.bag.length})}
    if(p==='/rpc/labels_bag_clear'){const k=db.bag.length;db.bag=[];return json(200,{removed:k,in_bag:0})}
    if(p==='/rpc/sci_list')return json(200,db.sci.map(s=>({id:s.id,name:s.name,n:db.itemSci.filter(x=>x.sci_id===s.id).length})));
    if(p==='/item_sci')return json(200,db.itemSci.filter(x=>x.item_id===Number(sp.get('item_id').slice(3))).map(x=>({sci_id:x.sci_id,concentration:x.concentration})));
    if(p==='/rpc/sci_item_set'){db.sciCalls.push(body);const iid=Number(body.p_item);db.itemSci=db.itemSci.filter(x=>!(x.sci_id===body.p_sci&&x.item_id===iid));
      if(!body.p_remove)db.itemSci.push({sci_id:body.p_sci,item_id:iid,concentration:body.p_concentration});return json(200,[])}
    // «محاولة تعديل الأرصدة السالبة» (ph.fix_negative_batches)
    if(p==='/rpc/fix_negative_batches'){db.negAsk=body;return json(200,Object.assign({nos:[]},db.neg||{negative:0,fixed:0}))}
    // «تصفير الكميات» (ph.item_store_qty / item_zero_all) و«تغيير كود هذا الصنف» (ph.change_item_code): أرقام مصنوعة
    if(p==='/rpc/item_store_qty'){const it=db.items.find(i=>i.id===body.p_item);
      return json(200,it&&it.onhand_units?[{location_id:1,store:'المخزن الرئيسي',units:it.onhand_units,minus:Math.min(0,it.onhand_units)},{location_id:2,store:'مخزن تجربة',units:-1,minus:-3}]:[])}
    if(p==='/rpc/item_zero_all'){db.zeroAsk=(db.zeroAsk||[]).concat([body]);const it=db.items.find(i=>i.id===body.p_item);const had=!!(it&&it.onhand_units);if(it)it.onhand_units=0;
      return json(200,had?{rows:3,repeat:false,stores:[{store:'المخزن الرئيسي',units:7,no:'ADJ-1-9'},{store:'مخزن تجربة',units:-1,no:'ADJ-1-10'}]}:{rows:0,stores:[],repeat:false})}
    if(p==='/item_code_changes')return json(200,(db.recodeAsk||[]).map(x=>({old_id:x.p_item,new_id:x.p_new})));   // الصور بتمشي ورا الكود الجديد (media.js)
    if(p==='/rpc/change_item_code'){db.recodeAsk=(db.recodeAsk||[]).concat([body]);const it=db.items.find(i=>i.id===body.p_item);
      if(db.items.some(i=>i.id===body.p_new))return json(400,{message:'لا يمكن استخدام هذا الكود'});
      it.id=body.p_new;db.bars.forEach(b=>{if(b.item_id===body.p_item)b.item_id=body.p_new});return json(200,{old:body.p_item,new:body.p_new,name:it.name_en,moved:{}})}
    if(p==='/price_changes')return json(200,db.prices.filter(x=>x.item_id===Number(sp.get('item_id').slice(3))).reverse().slice(0,1));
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
    const rows=()=>page.$$eval('#itRows tr',t=>t.map(r=>({code:r.children[0].textContent,name:r.children[1].textContent,price:r.children[2].textContent,stock:r.children[3].textContent,sel:r.classList.contains('sel')})));
    const count=()=>page.textContent('#itCount');
    const cardMsg=()=>page.textContent('#itCardMsg');
    // يبحث ويستنى لحد ما أكواد النتيجة تبقى بالظبط اللي متوقّعة (من غير ما نعتمد على العدد: ممكن يبقى نفسه من بحث قبله)
    const find=async(q,exp)=>{await page.fill('#itQ',q);await page.keyboard.press('Enter');
      await page.waitForFunction(e=>[...document.querySelectorAll('#itRows tr td:first-child')].map(x=>x.textContent).join(',')===e,exp)};
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // Ctrl+I يفتح «الأصناف» بزراير فارما فلاي وأعمدتها، والمؤشر في خانة البحث
    await page.keyboard.press('Control+I');
    await page.waitForSelector('#itQ');
    assert.match(await page.textContent('.ag-win-bar b'),/الأصناف/);
    assert.deepEqual(await page.$$eval('.it-grid th',h=>h.map(x=>x.textContent)),['الكود','اسم الصنف','سعر البيع','الموجود']);
    const bottom=await page.$$eval('.it-bottom button',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
    assert.deepEqual(bottom,['جديد [F3]','تعديل [F4]','حذف [F5]','خروج']);
    assert.match(await page.textContent('.it-top'),/بحث \[F2\]/);assert.match(await page.textContent('.it-top'),/جرد الصنف \[F6\]/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'itQ');
    assert.equal(await count(),'0');
    // باركود العلبة (13 رقم) وملصقها (كود + صلاحية) في خانة البحث: كانوا بيتدوّر عليهم كأنهم اسم (2027-01-01)
    await find('6221234567890','101');db.bars.push({barcode:'100102',item_id:102});await find('1001020729','102');await find('@1001020729','102');db.bars.pop();
    await page.fill('#itQ','');
    // زي فارما فلاي (طلبه 2026-12-08): القايمة بتظهر وهو بيكتب، من غير Enter، والجدول من الشمال لليمين
    await page.type('#itQ','democ',{delay:40});
    await page.waitForFunction(()=>[...document.querySelectorAll('#itRows tr td:first-child')].map(x=>x.textContent).join(',')==='101,102');
    assert.equal(await page.$eval('.it-grid',t=>getComputedStyle(t).direction),'ltr');
    assert.ok(await page.$eval('.it-grid',t=>{const h=t.querySelectorAll('th');return h[0].getBoundingClientRect().x<h[3].getBoundingClientRect().x}),'الكود على الشمال');
    // Enter على قايمة ظهرت وهو بيكتب: الأولى بتدخل القايمة، والتانية تفتح الكارت
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/Enter تاني/.test(document.getElementById('itMsg').textContent));
    assert.equal(await page.$('.it-card'),null,'أول Enter مافتحش الكارت');
    await page.fill('#itQ','');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='0');

    // البحث بالاسم الإنجليزي وجزء من الكلمة، والملغى مش بيظهر، والعدد
    await page.fill('#itQ','demo');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='3');
    let r=await rows();
    assert.deepEqual(r.map(x=>x.code),['101','102','105'],'الأصناف النشطة بالاسم، مرتبة');
    assert.equal(r[0].sel,true,'أول صنف معلّم');
    assert.equal(r[0].price,'42.50');assert.equal(r[0].stock,'3 : 1','زي فارما فلاي «علب : أجزاء»: 7 وحدات في علبة 2 = 3 علب ووحدة');
    assert.match(r[0].name,/ديموكولد 500 مجم/,'الاسم العربي تحت الإنجليزي');
    assert.equal(r[1].stock,'-2','رصيد سالب بيتعرض');
    // كلمتين (الاتنين لازم يكونوا في الاسم) وبالعربي
    await find('democold 500','101');
    await find('شراب','102');
    // «الملغى كمان»
    await find('sample','103');
    await page.check('#itOld');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='2');
    assert.match(await page.textContent('#itRows tr.off'),/ملغى/);
    assert.deepEqual((await rows()).map(x=>x.code),['103','104'],'اللي بيبدأ بالكلمة الأول (SAMPLEZINC) قبل اللي فيها في النص (OLD SAMPLE)');
    await page.uncheck('#itOld');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='1');
    // الكود، والباركود بـ @، ومفيش نتيجة
    await find('102','102');
    await find('@6221234567890','101');
    await page.fill('#itQ','zzzz');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/مفيش صنف/.test(document.getElementById('itMsg').textContent));
    assert.equal(await count(),'0');
    // Enter تاني (من غير تغيير) يفتح كارت الصنف المعلّم، والسهم لتحت بيغيّر التعليم
    // «بحث [F2]» = شباك «بحث عن صنف» زي فارما فلاي: الاسم، المورد «..»، السعر من / الى، الأرشيفية، و«وسط الاسم» (F3)
    await page.keyboard.press('F2');await page.waitForSelector('.it-adv [data-v="name"]');
    assert.equal(await page.inputValue('.it-adv [data-v="name"]'),'zzzz','اللي في خانة البحث بينزل في الشباك');
    await page.fill('.it-adv [data-v="name"]','');await page.keyboard.press('Enter');
    assert.match(await page.textContent('.it-advmsg'),/اكتب جزء من الاسم/);
    await page.click('.it-adv button[data-v="pick-sup"]');await page.waitForSelector('.it-adv .it-pick tbody tr[data-p]');
    assert.deepEqual(await page.$$eval('.it-adv .it-pick tbody td:first-child',t=>t.map(x=>x.textContent)),['كل الموردين','DEMO SUPPLIER','SAMPLE STORE'],'الموقوف مش فيها');
    await page.fill('.it-adv .it-pickq','sample');await page.waitForFunction(()=>document.querySelectorAll('.it-adv .it-pick tbody tr[data-p]').length===2);
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.waitForSelector('.it-adv .it-sub',{state:'detached'});
    assert.equal(await page.textContent('.it-adv output[data-v="pick-sup"]'),'SAMPLE STORE');
    await page.fill('.it-adv [data-v="p1"]','10');await page.fill('.it-adv [data-v="p2"]','5');await page.focus('.it-adv [data-v="p2"]');await page.keyboard.press('Enter');
    assert.match(await page.textContent('.it-advmsg'),/أكبر من/);
    await page.fill('.it-adv [data-v="p2"]','');await page.focus('.it-adv [data-v="p1"]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/مفيش صنف بالشروط دي/.test(document.querySelector('.it-advmsg').textContent));   // 103 من غير سعر، و104 ملغى
    assert.match(db.advAsk,/supplier_id=eq\.10002/);assert.match(db.advAsk,/public_price=gte\.10/);assert.match(db.advAsk,/active=eq\.true/);
    await page.check('.it-adv [data-v="old"]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-adv-1366.png')});
    await page.click('.it-adv [data-v="find"]');await page.waitForSelector('.it-adv',{state:'detached'});
    assert.deepEqual((await rows()).map(x=>x.code),['104']);assert.equal(await page.isChecked('#itOld'),true,'«الأرشيفية» = «الملغى كمان»');
    await page.keyboard.press('F2');await page.waitForSelector('.it-adv');
    await page.fill('.it-adv [data-v="name"]','sample');await page.keyboard.press('F3');assert.equal(await page.isChecked('.it-adv [data-v="mid"]'),false);
    await page.keyboard.press('Enter');await page.waitForSelector('.it-adv',{state:'detached'});
    assert.deepEqual((await rows()).map(x=>x.code),['103'],'من غير «وسط الاسم»: SAMPLEZINC بتبدأ بيها، OLD SAMPLE لأ');
    await page.keyboard.press('F2');await page.waitForSelector('.it-adv');await page.keyboard.press('Escape');await page.waitForSelector('.it-adv',{state:'detached'});
    await page.uncheck('#itOld');    await find('demo','101,102,105');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-list-1366.png')});
    await page.keyboard.press('ArrowDown');
    assert.equal((await rows()).findIndex(x=>x.sel),1);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.it-card [data-f="name_en"]');
    assert.equal(await page.inputValue('#itCode'),'101');
    assert.equal(await page.inputValue('[data-f="name_en"]'),'DEMOCOLD 500MG 20TAB');
    assert.equal(await page.inputValue('[data-f="name_ar"]'),'ديموكولد 500 مجم 20 قرص');
    assert.equal(await page.inputValue('[data-f="public_price"]'),'42.50');
    assert.equal(await page.inputValue('[data-f="pack_parts"]'),'2');
    // «سعر القطعة» = سعر البيع ÷ الوحدات، وبيتحدّث وانت بتكتب
    assert.equal(await page.inputValue('#itPartPrice'),'21.25');
    assert.equal(await page.getAttribute('[data-f="name_ar"]','dir'),'auto','«اسم الصنف التفصيلى» مش لازم عربي');
    // «نوعية الصنف» و«فئة التصنيف» و«المورد / المصنع» زي فارما فلاي: الاسم وجنبه «..»
    assert.deepEqual(await page.$$eval('.it-pickrow output',o=>o.map(x=>x.textContent)),['أدوية تجربة','TABLETS + CAPSULES','DEMO SUPPLIER']);
    assert.deepEqual(await page.$$eval('.it-tab',t=>t.map(x=>x.textContent.replace(/\s+/g,' ').trim())),
      ['مواصفات عامة [F2]','نواقص و باركود [F3]','خيارات [F4]','مكونات [F5]','أخرى [F6]']);
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-f')),'name_en');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-card-1366.png')});
    // كارت الصنف يبان كله من غير شريط تمرير في كل تاب (طلبه 2026-12-20: «لازم الكارت قدامي في الشاشة ظاهر كله حتة واحدة»)، على 1366×768
    // وعلى الشاشة القصيرة 1280×720؛ والصناديق اللي فيها قوايم (صور وأرقام متسلسلة وعروض) مفيهاش تمرير بالبيانات العادية
    for(const [vw,vh] of [[1366,768],[1536,730],[1280,720]]){
      await page.setViewportSize({width:vw,height:vh});
      for(let t=0;t<5;t++){
        await page.click('.it-tab[data-tab="'+t+'"]');
        if(t===4){await page.waitForSelector('#itOffers table');await page.waitForSelector('#itSerials table')}
        await page.waitForTimeout(150);
        const fit=await page.evaluate(()=>{const w=document.querySelector('.it-cardwrap'),p=document.querySelector('.it-pane:not([hidden])');
          const bad=[...p.querySelectorAll('.it-notes,.it-profit,.it-ws,.it-pics,.it-serials,#itOffers')].filter(b=>b.scrollHeight>b.clientHeight+1).length;
          return {wrap:w.scrollHeight<=w.clientHeight+1,pane:p.scrollHeight<=p.clientHeight+1,bad}});
        // برواز واحد: الكارت هو الشباك نفسه، والخانات والزراير جوه خط البرواز بمسافة، والشباك كله فوق سطر الحالة
        const one=await page.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),w=r('.ag-win[data-kind="items"]'),c=r('.it-tabbed'),n=r('.it-tabbed .it-tabs'),b=r('.it-tabbed > .it-bottom');
          return {same:Math.abs(w.left-c.left)<4&&Math.abs(w.right-c.right)<4&&Math.abs(w.top-c.top)<4&&Math.abs(w.bottom-c.bottom)<4,air:c.right-n.right>=20&&n.left-c.left>=20&&c.bottom-b.bottom>=20,over:w.bottom<=r('footer.ag-status').top+1}});
        if(!MODERN)assert.deepEqual(one,{same:true,air:true,over:true},'برواز واحد حوالين كارت الصنف: تاب '+t+' على '+vw+'×'+vh);
        assert.deepEqual(fit,{wrap:true,pane:true,bad:0},'كارت الصنف لازم يبان كله من غير تمرير: تاب '+t+' على '+vw+'×'+vh);
        if(shots&&vw===1366)await page.screenshot({path:path.join(shots,'agza-items-card-tab'+t+'-1366.png')});
      }
    }
    await page.setViewportSize({width:1366,height:768});
    await page.click('.it-tab[data-tab="0"]');
    // الرقم يتعلّم كله أول ما الخانة تاخد الفوكس (الكتابة تبدّله)
    await page.focus('[data-f="public_price"]');
    assert.equal(await page.evaluate(()=>{const e=document.activeElement;return e.selectionStart===0&&e.selectionEnd===e.value.length}),true);

    // تغيير السعر: سؤال زي فارما فلاي، «لا» ما بيحفظش، «نعم» بيحفظ والدفتر بيتغيّر
    await page.fill('[data-f="public_price"]','٤٥٫٧٥');   // أرقام عربي
    assert.equal(await page.inputValue('#itPartPrice'),'22.88');
    await page.keyboard.press('F10');
    await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/من 42\.50 إلى 45\.75/);
    await page.click('.it-ask [data-ask="no"]');
    assert.equal(db.writes.length,0,'«لا»: ماحصلش حفظ');
    // اللي مالوش حق يعدّل الأصناف (الدفتر رفض): رسالة فارما فلاي
    db.refuse=true;
    await page.click('[data-c="save"]');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>/صلاحياتك كمستخدم لا تمكنك من اجراء اى تعديلات على الاصناف/.test(document.getElementById('itCardMsg').textContent));
    assert.equal(db.writes.length,0,'ماتحفظش');
    await page.click('[data-c="save"]');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[0],{op:'PATCH items',id:101,body:{public_price:45.75}},'اتبعت السعر بس');
    assert.equal(db.items[0].public_price,45.75);

    // التكلفة زي فارما فلاي: نسبة الخصم، إضافى، الضريبة، «سعر التكلفة»، «اخر سعر التكلفة» (قانون التكلفة) ونسبة المكسب عليه، والمتوسط
    assert.equal(await page.isVisible('.it-costs'),true);
    await page.waitForFunction(()=>document.getElementById('itLastCost').textContent==='30.60');
    assert.equal(await page.textContent('#itAvgCost'),'28.10');
    assert.equal(await page.textContent('#itLastPct'),'33.11%');
    assert.equal(await page.inputValue('#itCost'),'45.75','من غير خصم: التكلفة = السعر');
    await page.fill('[data-f="buy_tax"]','0.75');await page.fill('[data-f="buy_discount"]','20');await page.fill('[data-f="buy_extra_discount"]','10');
    assert.equal(await page.inputValue('#itCost'),'33.15','(45.75 − 0.75) × 0.8 × 0.9 + 0.75');
    // «خصم بالقيمة»: تكتب سعر التكلفة ونسبة الخصم بتتحسب
    await page.check('input[name="itDiscBy"][value="val"]');
    assert.equal(await page.$eval('#itCost',e=>e.readOnly),false);assert.equal(await page.$eval('[data-f="buy_discount"]',e=>e.readOnly),true);
    await page.fill('#itCost','27.75');
    assert.equal(await page.inputValue('[data-f="buy_discount"]'),'33.33');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-costs-1366.png')});
    let nw=db.writes.length;
    await page.click('[data-c="save"]');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[nw],{op:'PATCH items',id:101,body:{buy_discount:33.33,buy_extra_discount:10,buy_tax:0.75}});
    // التكلفة أعلى من السعر: سؤال فارما فلاي، و«لا» مابيحفظش
    await page.fill('#itCost','50');
    assert.equal(await page.inputValue('[data-f="buy_discount"]'),'-21.6');
    nw=db.writes.length;
    await page.click('[data-c="save"]');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/سعر التكلفة اعلى من سعر البيع متأكد من الاستمرار؟/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(db.writes.length,nw,'«لا»: ماحصلش حفظ');
    await page.check('input[name="itDiscBy"][value="pct"]');await page.fill('[data-f="buy_discount"]','33.33');
    assert.equal(await page.inputValue('#itCost'),'27.75');
    // «تطبيق تاريخ للصلاحية» (في المواصفات العامة زي فارما فلاي): متعلّم، والشيل بسؤال فارما فلاي («لا» بيسيبه)، و«نعم» بيتحفظ
    await page.click('.it-card [data-tab="0"]');
    assert.equal(await page.isChecked('[data-f="has_expiry"]'),true);
    await page.click('[data-f="has_expiry"]');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/متأكد من عدم استخدام تاريخ الصلاحية لهذا الصنف/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(await page.isChecked('[data-f="has_expiry"]'),true);
    await page.click('[data-f="has_expiry"]');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    assert.equal(await page.isChecked('[data-f="has_expiry"]'),false);
    nw=db.writes.length;
    await page.click('[data-c="save"]');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[nw],{op:'PATCH items',id:101,body:{has_expiry:false}});
    // «تطبيق ضريبة القيمة المضافة» ونوعها: النوع مقفول لحد ما المربع يتعلّم، ونوع واحد = مختار لوحده، والحفظ بيبعت النوع بس
    assert.equal(await page.isChecked('[data-f="vat_on"]'),false);assert.equal(await page.isDisabled('[data-f="vat_id"]'),true);
    await page.check('[data-f="vat_on"]');assert.equal(await page.isDisabled('[data-f="vat_id"]'),false);
    assert.deepEqual(await page.$$eval('[data-f="vat_id"] option',o=>o.map(x=>x.textContent)),['ضريبة تجربة (14%)']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-vat-1366.png')});
    nw=db.writes.length;
    await page.click('[data-c="save"]');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[nw],{op:'PATCH items',id:101,body:{vat_id:1}});
    await page.click('.it-card [data-tab="0"]');

    // التاب التاني: الباركود (واحد موجود)، نضيف جديد ونمسح القديم
    await page.keyboard.press('F3');
    assert.equal(await page.isVisible('#itBars'),true);
    assert.deepEqual(await page.$$eval('#itBars li span',s=>s.map(x=>x.textContent)),['6221234567890']);
    await page.fill('#itBarIn','12');await page.keyboard.press('Enter');
    assert.match(await cardMsg(),/من 4 لـ 40/);
    await page.fill('#itBarIn','6229999999999');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/متسجل على الصنف «DEMOCOLD SYRUP 120ML»/.test(document.getElementById('itCardMsg').textContent));
    // ملصق علبة صنف تاني (رقمه متسجل، أو بكود الصنف بس): مايتسجلش هنا
    db.bars.push({barcode:'100103',item_id:103});for(const t of ['1001030729','1001020729']){await page.fill('#itBarIn',t);await page.keyboard.press('Enter');
      const w=db.items.find(i=>i.id===Number(t.slice(3,6))).name_en;await page.waitForFunction(x=>document.getElementById('itCardMsg').textContent.includes('متسجل على الصنف «'+x+'»'),w);assert.ok(!(await page.textContent('#itBars')).includes(t));await page.fill('#itBarIn','');await page.evaluate(()=>{document.getElementById('itCardMsg').textContent=''})}
    db.bars.pop();
    // ملصق الصنف ده نفسه ورقمه مش متسجل: بيتسجل الرقم من غير الصلاحية
    await page.fill('#itBarIn','1001010729');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('#itBars [data-rm="100101"]'));assert.ok(!(await page.textContent('#itBars')).includes('0729'));await page.click('#itBars [data-rm="100101"]');await page.click('.it-ask [data-ask="yes"]');
    // رقم التحقق غلط: «غير متوافق مع النظام» وبيسأل؛ «لا» = ماتضافش
    await page.fill('#itBarIn','6220000000001');await page.keyboard.press('Enter');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/غير متوافق مع النظام/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(await page.$$eval('#itBars li',l=>l.length),1);
    await page.fill('#itBarIn','6220000000006');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('#itBars li').length===2);
    // المسح بيسأل «متأكد من حذف هذا الباركود؟»
    await page.click('[data-rm="6221234567890"]');await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من حذف هذا الباركود/);
    await page.click('.it-ask [data-ask="yes"]');
    assert.deepEqual(await page.$$eval('#itBars li span',s=>s.map(x=>x.textContent)),['6220000000006']);
    // النواقص: اليومية متعلّمة وحد الطلب 2؛ العامة بتشيل اليومية، و«نواقص مورد» بيفتح المورد (الملغى مش فيه)
    assert.equal(await page.isChecked('[data-f="reorder_visible"]'),true);assert.equal(await page.inputValue('[data-f="min_stock"]'),'2');
    assert.equal(await page.isDisabled('[data-f="bag_id"]'),true);
    await page.check('[data-f="reorder_general"]');assert.equal(await page.isChecked('[data-f="reorder_visible"]'),false,'العامة مابتظهرش في غيرها');
    await page.check('[data-f="bag_on"]');assert.equal(await page.isDisabled('[data-f="bag_id"]'),false);
    assert.deepEqual(await page.$$eval('[data-f="bag_id"] option',o=>o.map(x=>x.textContent)),['— اختار المورد —','DEMO SUPPLIER','SAMPLE STORE']);
    await page.keyboard.press('F10');await page.waitForFunction(()=>/اختار المورد/.test(document.getElementById('itCardMsg').textContent));
    await page.selectOption('[data-f="bag_id"]','10002');await page.fill('[data-f="min_stock"]','3');await page.fill('[data-f="reorder_note"]','طلب تجربة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-reorder-1366.png')});
    await page.keyboard.press('F10');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.bars.filter(b=>b.item_id===101).map(b=>b.barcode),['6220000000006'],'الباركود القديم اتمسح والجديد اتضاف');
    assert.deepEqual(db.writes.find(w=>w.op==='PATCH items'&&'min_stock' in w.body).body,{reorder_general:true,reorder_visible:false,bag_id:10002,min_stock:3,reorder_note:'طلب تجربة'},'النواقص اتحفظت');
    // «كوتة المبيعات» و«اقل مبيعات» في تاب «خيارات»
    await page.click('.it-card [data-tab="2"]');
    await page.fill('[data-f="daily_quota"]','5');await page.fill('[data-f="min_sale"]','١');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-quota-1366.png')});
    await page.keyboard.press('F10');
    for(let i=0;i<50&&!db.writes.some(w=>w.op==='PATCH items'&&'daily_quota' in w.body);i++)await page.waitForTimeout(100);
    assert.deepEqual(db.writes.find(w=>w.op==='PATCH items'&&'daily_quota' in w.body).body,{daily_quota:5,min_sale:1},'الكوتة وأقل مبيعات اتحفظوا');
    assert.ok(db.writes.some(w=>w.op==='DELETE barcodes')&&db.writes.some(w=>w.op==='POST barcodes'));

    // التاب التالت: الخيارات، وحركة الصنف بالعلب
    await page.keyboard.press('F4');
    assert.equal(await page.isChecked('[data-f="track_stock_off"]'),false);assert.equal(await page.isChecked('[data-f="active_off"]'),false);
    await page.keyboard.press('F8');   // زي فارما فلاي: F8 «حركة الصنف»
    await page.waitForSelector('.it-moves');
    assert.match(await page.textContent('.it-sub .it-cardbar b'),/كارت الصنف لـــ DEMOCOLD 500MG 20TAB/);
    assert.deepEqual(await page.$$eval('.it-moves thead th',t=>t.map(x=>x.textContent)),['التاريخ والوقت','نوع العملية','رقم المستند','الكمية','الرصيد الكلى الجديد','الرصيد الجديد للمخزن','المخزن','العميل / المورد','المستخدم']);
    assert.deepEqual(await page.$$eval('.it-moves tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent))),
      [['2026-12-05 10:00','مبيعات','S-17','−1','4 و1 وحدة','4 و1 وحدة','المخزن الرئيسي','عميل تجربة','م. طاهر'],['2026-12-04 09:00','مشتريات','P-4','+5 و1 وحدة','5 و1 وحدة','5 و1 وحدة','المخزن الرئيسي','DEMO SUPPLIER','م. طاهر']]);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-moves-1366.png')});
    await page.keyboard.press('Escape');                      // Escape بيقفل الحركة بس، مش الكارت
    assert.equal(await page.isVisible('.it-moves'),false);assert.equal(await page.isVisible('.it-card [data-f="name_en"]'),true);
    // F9 «حركة مشتريات هذا الصنف»: الفاتورة ورقمها عند المورد، والتكلفة قبل وبعد البونص، وصافي الخصم، والصلاحية
    await page.keyboard.press('F9');await page.waitForSelector('.it-buys');
    assert.deepEqual(await page.$$eval('.it-buys tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent))),
      [['P-4INV-77','2026-12-04','DEMO SUPPLIER','5','1','42.50','30.60','25.50','40%','2027-08']]);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-buys-1366.png')});
    await page.keyboard.press('Escape');assert.equal(await page.isVisible('.it-buys'),false);
    // [F7] «طباعة لواصق» زي فارما فلاي: «كم عدد الملصقات المراد طباعتها؟» ← الصلاحية ← «هل تريد ارسال لواصق هذا الصنف الى حقيبة اللواصق؟»
    const lbAsk=re=>page.waitForFunction(s=>new RegExp(s).test([...document.querySelectorAll('.ag-lbl .lb-ask .sa-qtext')].map(x=>x.textContent).join('|')),re.source);
    const lbGone=()=>page.waitForSelector('.ag-lbl',{state:'detached'});
    const cardSays=re=>page.waitForFunction(s=>new RegExp(s).test(document.getElementById('itCardMsg').textContent),re.source);
    await page.keyboard.press('F7');await lbAsk(/^كم عدد الملصقات المراد طباعتها؟$/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-f7-count-1366.png')});
    assert.equal(await page.evaluate(()=>{const b=document.activeElement;return b.classList.contains('lb-num')&&b.selectionStart===0&&b.selectionEnd===b.value.length&&b.value}),'1','العدد 1 ومتعلّم: الكتابة بتبدّله');
    await page.keyboard.type('0');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اكتب عدد من 1 لـ 9999/.test(document.querySelector('.ag-lbl .lb-err').textContent));
    // باركود اتمسح في خانة العدد: رسالة، مش آلاف اللواصق
    await page.keyboard.type('6200000012345');await page.keyboard.press('Enter');await page.waitForTimeout(150);
    assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('lb-num')&&document.activeElement.value),'6200000012345');assert.equal(await page.locator('.ag-lbl .lb-pick').count(),0);
    await page.keyboard.type('3');await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-pick li.on');   // «اختيار تاريخ الصلاحية»: الصنف عليه تاريخين
    assert.deepEqual(await page.$$eval('.ag-lbl .lb-pick li',l=>l.map(x=>x.textContent)),['08/20274 علبة','06/20281 علبة']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-f7-expiry-1366.png')});
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await lbAsk(/^هل تريد ارسال لواصق هذا الصنف الى حقيبة اللواصق؟$/);await page.keyboard.press('KeyN');   // لا = تتطبع على طول
    await cardSays(/اتبعت 3 لاصقة للطابعة/);await lbGone();
    const printed=await page.evaluate(()=>{const d=document.querySelector('iframe.ag-labels').contentDocument;return {n:d.querySelectorAll('.lb').length,text:d.body.textContent}});
    assert.equal(printed.n,3);assert.match(printed.text,/DEMOCOLD 500MG 20TAB/);assert.match(printed.text,/06-28/);
    assert.equal(db.bagAdds.length,0);
    // عدد كبير: سؤال قبل الطباعة، و«لا» مابتطبعش
    await page.evaluate(()=>document.querySelector('iframe.ag-labels').contentDocument.body.setAttribute('data-old','1'));
    await page.keyboard.press('F7');await lbAsk(/كم عدد الملصقات/);await page.keyboard.type('2863');await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-pick li.on');await page.keyboard.press('Enter');
    await lbAsk(/^هل تريد ارسال لواصق هذا الصنف/);await page.keyboard.press('KeyN');await lbAsk(/^هتطبع 2863 لاصقة، متأكد؟$/);await page.keyboard.press('KeyN');await lbGone();
    assert.equal(await page.evaluate(()=>document.querySelector('iframe.ag-labels').contentDocument.body.getAttribute('data-old')),'1','مفيش ورقة جديدة');
    // نعم = الحقيبة وشباك «طباعة لواصق»
    await page.keyboard.press('F7');await lbAsk(/كم عدد الملصقات/);await page.keyboard.type('2');await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-pick li.on');await page.keyboard.press('Enter');
    await lbAsk(/هل تريد ارسال لواصق هذا الصنف/);await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="0"]');
    assert.deepEqual(db.bagAdds,[{src:'كارت الصنف',lines:[{item_id:101,expiry:'2027-08',packs:2}]}]);
    await page.keyboard.press('Escape');await lbAsk(/^تفريغ حقيبة الملصقات؟$/);await page.keyboard.press('KeyY');await lbGone();
    assert.equal(db.bag.length,0);assert.equal(await page.isVisible('.it-card [data-f="name_en"]'),true,'الكارت لسه مفتوح');
    // «طباعة لواصق لكل كميات هذا الصنف»: مفيش رصيد ← رسالة فارما فلاي؛ فيه ← الحقيبة بتواريخه
    await page.keyboard.press('F4');await page.click('[data-c="labels4all"]');
    await cardSays(/لا يمكن طباعة ملصقات لكل كميات هذا الصنف/);
    db.noStock=false;await page.click('[data-c="labels4all"]');await page.waitForSelector('.ag-lbl .lb-grid tr[data-i="0"]');
    assert.deepEqual(db.stockAdds.at(-1),{src:'كارت الصنف',rows:[{item_id:101,location_id:null}]});
    await page.keyboard.press('Escape');await lbAsk(/تفريغ حقيبة الملصقات/);await page.keyboard.press('KeyY');await lbGone();
    // «محاولة تعديل الأرصدة السالبة» زي فارما فلاي: للصنف ده لوحده، وبعدها العدد
    db.neg={negative:2,fixed:1};await page.click('[data-c="negfix"]');
    await cardSays(/^عدد المدخلات ولها أرصدة سالبة 2 — عدد المدخلات التى تم ضبطها 1$/);
    assert.deepEqual(db.negAsk,{p_item:101});
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-negfix-1366.png')});
    db.neg={negative:0,fixed:0};await page.click('[data-c="negfix"]');await cardSays(/^لا توجد أرصدة سالبة لهذا الصنف$/);
    // «تكلفة مخزون الصنف» زي فارما فلاي: الرصيد بكل مخزن وتاريخ بقيمته بقانون التكلفة، وتحته المتوسط وسعر البيع والربح المتوقع
    await page.click('[data-c="stockcost"]');await page.waitForSelector('.it-stockcost tbody tr');
    assert.deepEqual(db.costAsk,{p_item:101});
    assert.deepEqual(await page.$$eval('.it-stockcost tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent))),
      [['المخزن الرئيسي','2027-08','3','91.80'],['المخزن الرئيسي','2028-02','1 و1 وحدة','45.90']]);
    assert.deepEqual(await page.$$eval('.it-sc-row',t=>t.map(r=>r.textContent)),['الكمية4 و1 وحدة','القيمة سعر تكلفة (اخر سعر تكلفة 30.60)137.70',
      'القيمة بمتوسط سعر التكلفة (28.10)126.45','القيمة سعر البيع191.25','الربح المتوقع53.55']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-stockcost-1366.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.it-sub',{state:'detached'});
    assert.equal(await page.isVisible('[data-c="stockcost"]'),true,'Escape بيقفل الشباك بس والكارت فاضل');
    // رصيد صفر: رسالة فارما فلاي
    db.stockCost={name:'DEMOCOLD 500MG 20TAB',pack_parts:2,price:42.5,units:0,sale:0,cost:0,average:null,last_cost:30.6,avg_cost:28.1,law_missing:false,rows:[]};
    await page.click('[data-c="stockcost"]');
    await page.waitForFunction(()=>(document.querySelector('.it-sub .it-card > p')||{}).textContent==='الرصيد المسجل للصنف صفر');
    await page.keyboard.press('Escape');await page.waitForSelector('.it-sub',{state:'detached'});db.stockCost=null;
    // «تعديل متوسط التكلفة بناءا على المشتريات»: المتوسط بيتحسب لوحده من الشرا والحسابات على اخر سعر تكلفة؛ مفيش شرا ← رسالة فارما فلاي
    await page.click('[data-c="avgfix"]');
    await cardSays(/^متوسط سعر التكلفة 28\.10 بيتحسب لوحده من فواتير المشتريات، والحسابات ماشية على اخر سعر تكلفة 30\.60: مفيش حاجة محتاجة تتعدل$/);
    db.noBuys=true;await page.click('[data-c="avgfix"]');await cardSays(/^لا توجد فواتير مشتريات لهذا الصنف$/);
    db.noBuys=false;await page.click('[data-c="avgfix"]');await cardSays(/مفيش حاجة محتاجة تتعدل$/);

    // «المواد الفعالة» (خيارات F4) زي فارما فلاي: الموجود، اضافة بجزء من الاسم + التركيز (لازم)، نفس الاسم مرتين، والغاء بسؤال
    await page.keyboard.press('F4');await page.click('[data-c="actives"]');await page.waitForSelector('.it-sci tbody tr[data-i]');
    const sciRows=()=>page.$$eval('.it-sci tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent)));
    const sciMsg=re=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('.it-scimsg').textContent),re.source);
    assert.deepEqual(await sciRows(),[['Paracetamol','500']]);
    assert.equal(await page.getAttribute('.it-scifind','placeholder'),'اكتب جزء من الاسم المراد البحث عنه');
    await page.keyboard.type('ephed');await page.waitForSelector('.it-scifound:not([hidden]) tr');
    await page.keyboard.press('Enter');                     // الاسم اتختار ← خانة التركيز
    assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('it-sciconc')),true);
    await page.keyboard.press('Enter');await sciMsg(/يجب ادخال قيمة للتركيز/);assert.equal(db.sciCalls.length,0);
    await page.keyboard.type('30');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.it-sci tbody tr[data-i]').length===2);
    assert.deepEqual(await sciRows(),[['Paracetamol','500'],['Pseudoephedrine','30']]);
    assert.deepEqual(db.sciCalls.at(-1),{p_sci:1002,p_item:'101',p_concentration:30});
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-actives-1366.png')});
    await page.keyboard.type('para');await page.waitForSelector('.it-scifound:not([hidden]) tr');
    await page.fill('.it-sciconc','250');await page.focus('.it-sciconc');await page.keyboard.press('Enter');
    await sciMsg(/الاسم العلمى المختار تمت اضافته من قبل لهذا الصنف/);assert.equal(db.sciCalls.length,1);
    await page.click('.it-sci tbody tr[data-i="1"]');await page.keyboard.press('Delete');
    await page.waitForSelector('.it-subask .it-ask');assert.match(await page.textContent('.it-subask'),/متأكد من الغاء «Pseudoephedrine»/);
    await page.click('.it-subask [data-ask="yes"]');
    await page.waitForFunction(()=>document.querySelectorAll('.it-sci tbody tr[data-i]').length===1);
    assert.deepEqual(db.sciCalls.at(-1),{p_sci:1002,p_item:'101',p_remove:true});
    await page.keyboard.press('Escape');assert.equal(await page.isVisible('.it-sci'),false);assert.equal(await page.isVisible('.it-card [data-f="name_en"]'),true);

    // التاب الرابع: المكونات (الصنف ده عادي وعليه رصيد): «صنف (ليس له رصيد) وله مكونات…» مايتعلّمش
    await page.keyboard.press('F5');
    assert.equal(await page.isChecked('#itContainer'),false);assert.equal(await page.isVisible('[data-c="partadd"]'),false);
    await page.click('#itContainer');
    assert.equal(await page.isChecked('#itContainer'),false);assert.match(await page.textContent('#itCardMsg'),/الصنف ده عليه رصيد/);
    // «تصفير الكميات» زي فارما فلاي (فوق «نسخ الصنف»): السؤال وتحته الكمية في كل مخزن، والمؤشر على «نعم»؛ N = لا ومفيش حاجة اتبعتت
    await page.keyboard.press('F4');
    assert.deepEqual(await page.$$eval('.it-ops [data-c]',b=>b.map(x=>x.getAttribute('data-c')).slice(3,6)),['zeroall','copy','recode']);
    await page.click('[data-c="zeroall"]');await page.waitForSelector('#itCardAsk .it-zeroq li');
    assert.equal(await page.textContent('#itCardAsk .it-ask > span'),'متأكد من تصفير الكمية الموجودة بالمخزن لهذا الصنف');
    assert.deepEqual(await page.$$eval('#itCardAsk .it-zeroq li span',s=>s.map(x=>x.textContent)),['المخزن الرئيسي','مخزن تجربة']);
    assert.equal(await page.$$eval('#itCardAsk .it-zeroq li small',s=>s.length),1,'السالب باين');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.getAttribute('data-ask')==='yes');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-zeroall-1366.png')});
    await page.keyboard.press('KeyN');await page.waitForSelector('#itCardAsk .it-ask',{state:'detached'});
    assert.equal((db.zeroAsk||[]).length,0,'«لا»: مفيش تصفير');
    await page.click('[data-c="zeroall"]');await page.waitForSelector('#itCardAsk .it-zeroq li');await page.click('#itCardAsk [data-ask="yes"]');
    await cardSays(/^تم تصفير الكميات ✓ \(تعديل المخزون ADJ-1-9، ADJ-1-10\)$/);
    assert.equal(db.zeroAsk.length,1);assert.equal(db.zeroAsk[0].p_item,101);assert.match(db.zeroAsk[0].p_client_uuid,/^[0-9a-f]{8}-[0-9a-f-]{27}$/);
    await page.click('[data-c="zeroall"]');await cardSays(/^الرصيد المسجل للصنف صفر: مفيش حاجة تتصفّر$/);
    db.items.find(i=>i.id===101).onhand_units=7;db.zeroAsk=[];

    // الخروج بعد الحفظ من غير سؤال، والقايمة بترجع بالسعر الجديد
    await page.keyboard.press('Escape');
    await page.waitForSelector('.it-cardwrap',{state:'detached'});
    await page.waitForFunction(()=>document.querySelector('#itRows tr td')&&document.querySelector('#itRows td:nth-child(3)').textContent==='45.75');

    // الخروج من غير حفظ: بيسأل، «لا» بيفضّل الكارت، «نعم» بيقفل من غير ما يكتب
    await page.keyboard.press('F4');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.fill('[data-f="name_ar"]','اسم تاني');
    const w0=db.writes.length;
    await page.click('[data-c="exit"] >> nth=-1');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/بعض بيانات هذا الصنف تم تغييرها/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(await page.isVisible('.it-card'),true);
    await page.keyboard.press('Escape');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForSelector('.it-cardwrap',{state:'detached'});
    assert.equal(db.writes.length,w0);assert.equal(db.items[0].name_ar,'ديموكولد 500 مجم 20 قرص');

    // نسخ الصنف: كارت جديد بنفس البيانات، مش بيتحفظ لحد F10، وبيطلع كود جديد
    await page.keyboard.press('F4');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.keyboard.press('F4');await page.click('[data-c="copy"]');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من عمل نسخة اخرى من هذا الصنف/);await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.getElementById('itCode').value==='1000000');   // الكود اللي جاي زي فارما فلاي
    assert.equal(await page.inputValue('[data-f="public_price"]'),'45.75');
    await page.fill('[data-f="name_en"]','DEMOCOLD 500MG 40TAB');await page.fill('[data-f="pack_parts"]','4');
    assert.equal(db.items.length,5,'لسه ماتحفظش');
    await page.keyboard.press('F10');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    const made=db.items[5];assert.equal(made.name_en,'DEMOCOLD 500MG 40TAB');assert.equal(made.pack_parts,4);assert.equal(made.id,1000000);
    assert.equal(await page.inputValue('#itCode'),'1000000');assert.equal(await page.getAttribute('#itCode','readonly'),'');
    assert.equal(db.writes.at(-1).body.id,undefined,'الكود زي اللي جاي: الدفتر بيدّيه لوحده');
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});

    // صنف جديد من الأول: F3 من القايمة، اسم قصير مرفوض، سعر صفر مرفوض، وبعد الحفظ بيظهر في القايمة
    await page.fill('#itQ','');await page.waitForFunction(()=>document.getElementById('itCount').textContent==='0');
    await page.keyboard.press('F3');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.waitForFunction(()=>document.getElementById('itCode').value==='1000001');
    assert.equal(await page.getAttribute('#itCode','readonly'),null,'الكود بيتعدّل قبل الحفظ');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-newcode-1366.png')});
    await page.keyboard.press('F10');assert.match(await cardMsg(),/اكتب اسم الصنف/);
    await page.fill('[data-f="name_en"]','BRANDNEW GEL 30G');await page.fill('[data-f="public_price"]','0');
    await page.keyboard.press('F10');assert.match(await cardMsg(),/أكبر من صفر/);
    await page.fill('[data-f="public_price"]','12.5');
    // «..» فئة التصنيف: «اكتب جزء من الاسم المراد البحث عنه» وEnter
    await page.click('button[data-c="pick-cat"]');await page.waitForSelector('.it-pickq');
    assert.equal(await page.getAttribute('.it-pickq','placeholder'),'اكتب جزء من الاسم المراد البحث عنه');
    await page.fill('.it-pickq','cre');await page.waitForFunction(()=>document.querySelectorAll('.it-pick tbody tr[data-p]').length===1);
    await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    assert.equal(await page.textContent('output[data-name="category_id"]'),'CREAMS');
    await page.keyboard.press('F10');assert.match(await cardMsg(),/يجب اختيار نوعية لهذا الصنف/);
    await page.click('button[data-c="pick-main"]');await page.waitForSelector('.it-pick tbody tr[data-p]');
    assert.deepEqual(await page.$$eval('.it-pick tbody td:first-child',t=>t.map(x=>x.textContent)),['أدوية تجربة','مستحضرات تجربة','غير مخصص'],'الموقوفة مش فيها');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await page.keyboard.press('F10');assert.match(await cardMsg(),/يجب اختيار مورد لهذا الصنف/);
    await page.click('output[data-name="supplier_id"]');await page.waitForSelector('.it-pickq');await page.fill('.it-pickq','sample');
    await page.waitForFunction(()=>document.querySelectorAll('.it-pick tbody tr[data-p]').length===1);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-pick-1366.png')});
    await page.dblclick('.it-pick tbody tr[data-p]');await page.waitForSelector('.it-sub',{state:'detached'});
    await page.keyboard.press('F4');await page.check('[data-f="is_fridge"]');
    // كود مكتوب زي فارما فلاي: مش رقم = «كود الصنف المدخل غير صالح»، متسجل = «لا يمكن استخدام هذا الكود»، فاضي = بيتحفظ بيه
    await page.fill('#itCode','12x');await page.keyboard.press('F10');assert.match(await cardMsg(),/كود الصنف المدخل غير صالح/);
    await page.fill('#itCode','101');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/لا يمكن استخدام هذا الكود/.test(document.getElementById('itCardMsg').textContent));
    await page.fill('#itCode','5000');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.equal(db.writes.at(-1).body.id,5000);assert.equal(await page.inputValue('#itCode'),'5000');
    const gel=db.items[6];assert.equal(gel.name_en,'BRANDNEW GEL 30G');assert.equal(gel.public_price,12.5);assert.equal(gel.category_id,3);assert.equal(gel.main_category_id,2);assert.equal(gel.supplier_id,10002);assert.equal(gel.is_fridge,true);assert.equal(gel.name_ar,null);
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='1'&&document.querySelector('#itRows tr td').textContent==='5000');

    // كارت جديد بـ Enter بس زي فارما فلاي (طريقته 2026-11-08 وروبوت الكارت): الاسم ← التفصيلى ← النوعية («غير مخصص» لوحدها) ←
    // الفئة (شباك الاختيار، اللي بيبدأ بالحرف الأول) ← المورد (شباك الاختيار) ← الوحدات ← 4 Enter للسعر ← الخصم ← الإضافى ← «حفظ»، وEnter كمان يقفل
    const on=sel=>page.waitForFunction(s=>document.activeElement&&document.activeElement.matches(s),sel);
    const nItems=db.items.length;
    await page.keyboard.press('F3');await page.waitForSelector('.it-card [data-f="name_en"]');await on('[data-f="name_en"]');
    await page.keyboard.type('ENTERNEW DROPS 10ML');await page.keyboard.press('Enter');await on('[data-f="name_ar"]');
    await page.keyboard.press('Enter');await on('button[data-c="pick-main"]');
    await page.keyboard.press('Enter');await on('button[data-c="pick-cat"]');assert.equal(await page.textContent('output[data-name="main_category_id"]'),'غير مخصص');
    await page.keyboard.press('Enter');await page.waitForSelector('.it-pick tbody tr[data-p]');await on('.it-pickq');
    await page.keyboard.type('s');await page.waitForFunction(()=>document.querySelectorAll('.it-pick tbody tr[data-p]').length===4);
    assert.deepEqual(await page.$$eval('.it-pick tbody td:first-child',t=>t.map(x=>x.textContent)),['SYRUPS + SUSPENSIONS','TABLETS + CAPSULES','DROPS','CREAMS'],'اللي بيبدأ بالحرف الأول');
    await page.fill('.it-pickq','dr');await page.waitForFunction(()=>document.querySelectorAll('.it-pick tbody tr[data-p]').length===1);
    await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});await on('button[data-c="pick-sup"]');
    assert.equal(await page.textContent('output[data-name="category_id"]'),'DROPS');
    await page.keyboard.press('Enter');await on('.it-pickq');await page.keyboard.type('demo');
    await page.waitForFunction(()=>document.querySelectorAll('.it-pick tbody tr[data-p]').length===1);
    await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});await on('[data-f="pack_parts"]');
    await page.keyboard.type('2');
    for(const s of ['.it-firstopts [data-c="labels"]','[data-f="has_expiry"]','[data-f="vat_on"]','[data-f="public_price"]']){await page.keyboard.press('Enter');await on(s)}
    await page.keyboard.type('22.5');await page.keyboard.press('Enter');await on('[data-f="buy_discount"]');await page.keyboard.type('20');
    await page.keyboard.press('Enter');await on('[data-f="buy_extra_discount"]');await page.keyboard.press('Enter');await on('.it-bottom [data-c="save"]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-enterchain-1366.png')});
    await page.keyboard.press('Enter');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    await on('.it-bottom [data-c="exit"]');
    const en=db.items[nItems];assert.equal(en.name_en,'ENTERNEW DROPS 10ML');
    assert.deepEqual([en.main_category_id,en.category_id,en.supplier_id,en.pack_parts,en.public_price,en.buy_discount],[4,15,10001,2,22.5,20]);
    await page.keyboard.press('Enter');await page.waitForSelector('.it-cardwrap',{state:'detached'});

    // المكونات: صنف «بالقرص» ليه مكوّنات من صنف تاني
    const card105=db.items.find(i=>i.id===105);card105.category_id=3;   // عشان الكارت يتحفظ من غير سؤال عن الفئة
    await find('demopack','105');
    await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.keyboard.press('F4');assert.equal(await page.isChecked('[data-f="track_stock_off"]'),true,'خدمة من غير مخزون');
    await page.keyboard.press('F5');
    await page.waitForFunction(()=>/DEMOCOLD 500MG 20TAB/.test(document.getElementById('itParts').textContent));
    assert.equal(await page.isChecked('#itContainer'),true,'«صنف (ليس له رصيد) وله مكونات تخصم مع كل عملية بيع»');
    // 3 وحدات من صنف عبوته جزئين = عبوة وجزء
    assert.deepEqual(await page.$$eval('#itParts tbody tr td',t=>t.map(x=>x.textContent)),['101','DEMOCOLD 500MG 20TAB','1','1']);
    // «اضافة» = شباك «اضافة مكونات»: اسم الصنف (بحث)، العبوات، الأجزاء
    await page.click('[data-c="partadd"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','syrup');await page.waitForSelector('.it-ipres tr[data-ri]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/DEMOCOLD SYRUP 120ML/.test(document.querySelector('.it-ippicked').textContent));
    assert.equal(await page.isDisabled('#ipUnits'),true,'الصنف من غير أجزاء: العبوات بس');
    assert.equal(await page.evaluate(()=>document.activeElement&&document.activeElement.id),'ipPacks');
    await page.keyboard.type('2');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-parts-add-1366.png')});
    await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    assert.deepEqual(db.partSets.at(-1),{item_id:105,lines:[{item_id:101,qty_units:3},{item_id:102,qty_units:2}]},'القايمة كلها للدفتر');
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tbody tr[data-pi]').length===2);
    assert.match(await page.textContent('#itCardMsg'),/اتضاف للمكونات/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-parts-1366.png')});
    // «حذف» المكوّن المختار بسؤال فارما فلاي
    await page.click('#itParts tr[data-pi="1"]');await page.click('[data-c="partdel"]');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من حذف هذا المكون؟/);
    await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tbody tr[data-pi]').length===1);
    assert.deepEqual(db.partSets.at(-1).lines,[{item_id:101,qty_units:3}]);
    // وحدات عبوة الكارت اتغيّرت وهو مفتوح: الدفتر بيقسّم كميات المكونات، وأول إضافة بعدها بتبعت الكمية الجديدة مش القديمة
    await page.keyboard.press('F2');await page.fill('[data-f="pack_parts"]','10');
    db.contents.find(c=>c.master_item_id===105&&c.item_id===101).qty_units=0.3;
    // قراية الكميات الجديدة وقفت بعد ما الوحدات اتحفظت: «حفظ» تاني بيقراها (كان بيسيب القديمة، وأول «اضافة» ترجّعها للدفتر)
    db.failParts=true;await page.keyboard.press('F10');await page.waitForFunction(()=>{const t=document.getElementById('itCardMsg').textContent;return t&&!/بيحفظ|اتحفظ/.test(t)});
    assert.equal(db.items.find(i=>i.id===105).pack_parts,10);
    await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    await page.keyboard.press('F5');await page.click('[data-c="partadd"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','syrup');await page.waitForSelector('.it-ipres tr[data-ri]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/DEMOCOLD SYRUP 120ML/.test(document.querySelector('.it-ippicked').textContent));
    await page.keyboard.type('1');await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    assert.deepEqual(db.partSets.at(-1).lines,[{item_id:101,qty_units:0.3},{item_id:102,qty_units:1}],'كمية المكوّن بعد تغيير الوحدات من الدفتر');
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tbody tr[data-pi]').length===2);
    await page.click('#itParts tr[data-pi="1"]');await page.click('[data-c="partdel"]');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tbody tr[data-pi]').length===1);
    assert.equal(card105.pack_parts,10);Object.assign(card105,{pack_parts:1,category_id:null});
    // «تحميل المكونات من صنف آخر»: صنف من غير مكونات
    await page.click('[data-c="partload"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','zinc');await page.waitForSelector('.it-ipres tr[data-ri]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/الصنف الذى قمت باختياره ليس له مكونات/.test(document.getElementById('ipMsg').textContent));
    await page.keyboard.press('Escape');await page.waitForSelector('.it-sub',{state:'detached'});
    // شيل المربع وعليه مكونات: سؤال، و«لا» مابيمسحش حاجة
    const sets=db.partSets.length;
    await page.click('#itContainer');await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من حذف كل المكونات؟/);
    await page.click('.it-ask [data-ask="no"]');
    assert.equal(await page.isChecked('#itContainer'),true);assert.equal(db.partSets.length,sets);
    assert.equal(await page.isDisabled('#itMade'),true,'الصنف اللي مكوناته بتتخصم مع البيع مايتعلّمش «يصنع من المكونات»');
    // «نعم»: المكونات اتشالت، والدفتر رجّعه صنف ليه رصيد: علامة «خدمة من غير مخزون» في الكارت المفتوح بتتشال معاها، والخروج من غير سؤال حفظ
    await page.click('#itContainer');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>!document.getElementById('itContainer').checked&&!document.querySelector('[data-f="track_stock_off"]').checked);
    assert.deepEqual(db.partSets.at(-1).lines,[]);db.contents.push({master_item_id:105,item_id:101,qty_units:3});   // اللي بعده بيحمّل منه
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});

    // «صنف (له رصيد) يصنع من المكونات التالية»: الوصفة لعبوة واحدة، بتتحفظ على طول، وتكلفتها بآخر فاتورة شرا لكل مكوّن
    await find('samplezinc','103');
    await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.keyboard.press('F5');await page.waitForSelector('#itMade');
    assert.equal(await page.isChecked('#itMade'),false);assert.equal(await page.isDisabled('#itMade'),false);assert.equal(await page.isVisible('[data-c="recadd"]'),false);
    await page.click('#itMade');
    await page.waitForFunction(()=>/بقى «يصنع من المكونات»/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.recSets.at(-1),{item_id:103,manufactured:true,lines:[]});
    assert.equal(await page.isDisabled('#itContainer'),true,'الاتنين مايجتمعوش على صنف');
    await page.click('[data-c="recadd"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','syrup');await page.waitForSelector('.it-ipres tr[data-ri]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/DEMOCOLD SYRUP 120ML/.test(document.querySelector('.it-ippicked').textContent));
    await page.keyboard.type('2');await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    await page.waitForFunction(()=>/اتضاف للوصفة/.test(document.getElementById('itCardMsg').textContent));
    // عبوة وجزء من صنف عبوته جزئين = 3 وحدات
    await page.click('[data-c="recadd"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','20tab');await page.waitForSelector('.it-ipres tr[data-ri]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/DEMOCOLD 500MG 20TAB/.test(document.querySelector('.it-ippicked').textContent));
    await page.keyboard.type('1');await page.fill('#ipUnits','1');await page.press('#ipUnits','Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tr[data-qi]').length===2);
    assert.deepEqual(db.recSets.at(-1),{item_id:103,manufactured:true,lines:[{item_id:102,qty_units:2},{item_id:101,qty_units:3}]},'الوصفة كلها للدفتر');
    assert.deepEqual(await page.$$eval('#itParts .it-recipe tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent).join(' | '))),
      ['101 | DEMOCOLD 500MG 20TAB خام | 1 | 1 | 5.00 | 15.00','102 | DEMOCOLD SYRUP 120ML | 2 | 0 | 10.00 | 20.00']);
    assert.match(await page.textContent('.it-rectotal'),/اجمالى تكلفة الاصناف.*35\.00/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-recipe-1366.png')});
    // «حذف» المكوّن المختار
    await page.click('#itParts tr[data-qi="1"]');await page.click('[data-c="recdel"]');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من حذف هذا المكون؟/);
    await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.querySelectorAll('#itParts tr[data-qi]').length===1);
    assert.deepEqual(db.recSets.at(-1).lines,[{item_id:101,qty_units:3}]);
    // «تحميل المكونات من صنف آخر»: صنف مالوش وصفة بس له مكونات بتتخصم مع البيع = بتتاخد هي
    await page.click('[data-c="recload"]');await page.waitForSelector('.it-sub #ipName');
    await page.fill('#ipName','demopack');await page.waitForSelector('.it-ipres tr[data-ri]');await page.keyboard.press('Enter');
    await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/هتتبدل بمكونات «DEMOPACK BOX» \(1\)/);
    await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>/اتحمّل 1 مكوّن من «DEMOPACK BOX»/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.recSets.at(-1),{item_id:103,manufactured:true,lines:[{item_id:101,qty_units:3}]});
    // «مادة خام تستخدم لصناعة صنف» بتتحفظ مع الكارت
    const wr=db.writes.length;
    await page.check('[data-f="raw_material"]');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[wr],{op:'PATCH items',id:103,body:{raw_material:true}});
    // شيل العلامة وعليه وصفة: سؤال، و«نعم» بيمسحها والصنف بيرجع صنف عادي
    await page.click('#itMade');await page.waitForSelector('.it-ask');assert.match(await page.textContent('.it-ask'),/متأكد من حذف وصفة الصنف؟/);
    await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>/الوصفة اتحذفت/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.recSets.at(-1),{item_id:103,manufactured:false,lines:[]});
    assert.equal(await page.isChecked('#itMade'),false);assert.equal(await page.isDisabled('#itContainer'),false);
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});

    // حذف F5 زي فارما فلاي: الصنف اللي اتباع مابيتلغيش («لا يمكن الغائه حيث تم استخدامه فى المبيعات»)؛ اللي مالوش حركة بيسأل
    // «متأكد من الغاء هذا الصنف؟»، «لا» ما بيعملش حاجة، «نعم» بيلغيه (مش بيمسحه) والقايمة بتتحدّث
    await page.fill('#itQ','democold');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='3');
    await page.keyboard.press('F5');
    await page.waitForFunction(()=>/لا يمكن الغائه حيث تم استخدامه فى المبيعات/.test(document.getElementById('itMsg').textContent));
    assert.equal(await page.$('.it-ask'),null);assert.equal(db.items[0].active,true);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('F5');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/متأكد من الغاء هذا الصنف؟ \(«DEMOCOLD 500MG 40TAB»/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(db.items[5].active,true);
    await page.keyboard.press('F5');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='2');
    assert.equal(db.items[5].active,false);assert.equal(db.items.length,8,'الصنف لسه موجود');   // 6 + جديدين (F3 والكارت بـ Enter)
    assert.equal(await page.evaluate(()=>/بوت|دكتور|د\. طاهر/.test(document.body.innerText)),false,'لا «بوت» ولا «دكتور»');

    // «جرد الصنف [F6]»: شاشة الجرد على الصنف المعلّم لوحده (بالكود)، وخروج بالزرار
    await page.keyboard.press('F6');
    await page.waitForFunction(()=>/جرد المخزون/.test(document.querySelector('.ag-win-bar b').textContent)&&/جرد الصنف «DEMOCOLD 500MG 20TAB»/.test(document.getElementById('cnMsg').textContent));
    assert.deepEqual(db.countAsk,{p_item:101});
    // زي فارما فلاي: شاشة الأصناف كانت مفتوحة ورا الجرد (وفي أسماء الشاشات فوق)، والخروج من الجرد بيرجّعها بحالتها
    assert.match(await page.textContent('#agTabs'),/الأصناف/,'الأصناف مفتوحة ورا الجرد');
    await page.click('[data-act="exit"]');await page.waitForSelector('.ag-win[data-kind="items"]');
    if(!MODERN)assert.equal(await page.isVisible('#agTabs'),false,'شاشة واحدة مفتوحة: من غير أسماء فوق');
    // «جرد هذا الصنف» من تاب «خيارات» في الكارت: نفس الشاشة على الصنف ده لوحده
    await page.keyboard.press('Control+I');await page.waitForSelector('#itQ');
    await find('democold 500','101');await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    db.countAsk=null;await page.keyboard.press('F4');await page.click('[data-c="count"]');
    // لو الكارت رفض («احفظ الكارت الأول» / الحقوق) الرسالة بتبان في الغلطة بدل مهلة 30 ثانية (وقعت مرة على CI)
    const cnText=()=>page.evaluate(()=>((document.getElementById('cnMsg')||{}).textContent||'')+' | الكارت: '+((document.getElementById('itCardMsg')||{}).textContent||''));
    await page.waitForFunction(()=>/جرد الصنف «DEMOCOLD 500MG 20TAB»|احفظ الكارت|ليس لديك/.test(((document.getElementById('cnMsg')||{}).textContent||'')+((document.getElementById('itCardMsg')||{}).textContent||''))).catch(async e=>{throw new Error('جرد هذا الصنف: '+await cnText())});
    assert.match(await cnText(),/جرد الصنف «DEMOCOLD 500MG 20TAB»/);
    assert.deepEqual(db.countAsk,{p_item:101});
    await page.click('[data-act="exit"]');await page.waitForSelector('.ag-win[data-kind="items"] .it-card [data-f="name_en"]');   // الكارت رجع بحالته

    // عروض الصنف (تاب «أخرى» [F6]) زي فارما فلاي: العروض بالحالة و«المستخدم»، «عروض خصم سعر» = عرض بصنف واحد، و«متأكد من حذف هذا العرض؟»
    const ofRows=()=>page.$$eval('#itOffers tbody tr',r=>r.map(x=>[...x.cells].slice(0,6).map(c=>c.textContent.trim())));
    await page.keyboard.press('F6');await page.waitForSelector('#itOffers tbody tr');
    assert.deepEqual(await ofRows(),[['عرض تجربة · 2 صنف','5%','2026-12-01 00:00','2026-12-31 23:59','شغال','م. طاهر']]);
    await page.click('[data-c="offernew"]');await page.waitForSelector('.it-sub #ioPct');
    assert.match(await page.textContent('.it-sub .it-cardbar'),/عروض خصم سعر/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'ioPct');
    await page.keyboard.press('Enter');assert.match(await page.textContent('#ioMsg'),/نسبة الخصم من 0 لـ 100/);assert.equal(db.offerSaves.length,0);
    const pr=Number(await page.inputValue('[data-f="public_price"]'));await page.fill('#ioPct','10');assert.equal(await page.textContent('#ioAfter'),(Math.round(pr*90)/100).toFixed(2),'سعر الكارت ناقص 10%');
    await page.fill('#ioFrom','2027-01-10');await page.fill('#ioTo','2027-01-01');await page.focus('#ioPct');await page.keyboard.press('Enter');
    assert.match(await page.textContent('#ioMsg'),/الى تاريخ لازم يبقى بعد من تاريخ/);
    await page.fill('#ioFrom','2027-01-01');await page.fill('#ioTo','2027-01-10');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-offer-new-1366.png')});
    await page.focus('#ioPct');await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'});
    assert.equal(db.offerSaves.length,1);const sv=db.offerSaves[0];assert.match(sv.client_uuid,/^[0-9a-f-]{36}$/);delete sv.client_uuid;
    assert.deepEqual(sv,{name:'خصم سعر: DEMOCOLD 500MG 20TAB',pct:10,from:'2027-01-01T00:00',to:'2027-01-10T23:59',items:[101]});
    assert.match(await cardMsg(),/اتعمل عرض 10% على الصنف/);
    await page.waitForFunction(()=>document.querySelectorAll('#itOffers tbody tr').length===2);
    assert.deepEqual((await ofRows())[0],['خصم سعر: DEMOCOLD 500MG 20TAB','10%','2027-01-01 00:00','2027-01-10 23:59','لسه هيبدأ','م. طاهر']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-offers-1366.png')});
    await page.evaluate(()=>{document.body.getBoundingClientRect();return document.fonts.ready.then(()=>0)});   // الخط («ريدكس») يكون نزل قبل القياس: من غيره العرض بيتغيّر بعد ما الخط يوصل (وقعت على CI)
    assert.ok(await page.$eval('#itOffers .it-ofgrid',g=>g.scrollWidth<=g.clientWidth+1),'الجدول كله باين في الكارت (من غير سحب)');
    // العرض اللي فيه صنفين: السؤال بيقول إن الصنف ده بس هيخرج؛ «لا» مابيعملش حاجة
    await page.click('#itOffers tbody tr:nth-child(2) [data-ofdrop]');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/متأكد من حذف هذا العرض؟ \(العرض «عرض تجربة» فيه 2 صنف: الصنف ده بس هيخرج منه\)/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(db.offerDrops.length,0);
    await page.click('#itOffers tbody tr:nth-child(2) [data-ofdrop]');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForFunction(()=>document.querySelectorAll('#itOffers tbody tr').length===1);
    assert.deepEqual(db.offerDrops,[{offer_id:7,item_id:101}]);assert.match(await cardMsg(),/الصنف خرج من العرض «عرض تجربة»/);
    // عرض الصنف لوحده: بيقف، ومالوش × بعدها
    await page.click('#itOffers [data-ofdrop]');await page.waitForSelector('.it-ask');
    assert.equal((await page.textContent('.it-ask span')).trim(),'متأكد من حذف هذا العرض؟');
    await page.click('.it-ask [data-ask="yes"]');await page.waitForFunction(()=>/اتوقف/.test(document.getElementById('itCardMsg').textContent));
    await page.waitForFunction(()=>(document.querySelector('#itOffers tbody tr')||{}).textContent.includes('اتوقف'));
    assert.equal(await page.$('#itOffers [data-ofdrop]'),null,'اللي اتوقف مالوش ×');
    await page.setViewportSize({width:412,height:915});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=412,'عروض الصنف: مفيش سحب للجنب');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-offers-412.png')});
    await page.setViewportSize({width:1366,height:768});
    await page.keyboard.press('F2');

    // تاب «أخرى» (2026-12-11): «ملاحظات» بتتحفظ بـ F10، و«صورة الصنف» جوه الدفتر: إضافة (ملف أو لصق)، «خليها الأساسية»، حذف، ولحد 10
    await page.keyboard.press('F6');await page.waitForSelector('#itPics .it-picsys');
    assert.match(await page.textContent('#itPics'),/صورة السيستم \(لو موجودة\)، واللي هتضيفها هتظهر بدلها/);
    await page.fill('[data-f="notes"]','DEMO: يتحفظ بعيد عن الشمس\nسطر تاني');
    const wn=db.writes.length;await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[wn],{op:'PATCH items',id:101,body:{notes:'DEMO: يتحفظ بعيد عن الشمس\nسطر تاني'}});
    // «حساب الارباح»: فاضي = آخر فاتورة شرا (قانون التكلفة)، والقيمة مقفولة لحد ما يختار ثابتة أو نسبة، وبتتحفظ مع الصنف
    assert.equal(await page.inputValue('[data-f="profit_method"]'),'');assert.equal(await page.isDisabled('[data-f="profit_value"]'),true);
    assert.match(await page.textContent('.it-profit'),/حسب اخر سعر للشراء \(قانون التكلفة\)[\s\S]*بيفتحوا على آخر فاتورة شرا/);
    await page.selectOption('[data-f="profit_method"]','fixed');await page.waitForFunction(()=>document.activeElement.getAttribute('data-f')==='profit_value');
    assert.equal(await page.textContent('#itProfitUnit'),'الربح في العلبة');
    await page.keyboard.press('F10');await page.waitForFunction(()=>/اكتب الربح في العلبة/.test(document.getElementById('itCardMsg').textContent));
    await page.fill('[data-f="profit_value"]','3.5');
    const wp=db.writes.length;await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[wp],{op:'PATCH items',id:101,body:{profit_method:'fixed',profit_value:3.5}});
    if(shots){await page.$eval('.it-profit',e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(shots,'agza-items-profit-1366.png')})}
    // «ارقام متسلسلة والضمان» (2026-12-11): العلامتين ومعلومات الضمان (مقفولة لحد «صنف له ضمان»)، والأرقام: إضافة بـ Enter، المكرر مرفوض،
    // والمباع من غير ×، والموجود بيتمسح بسؤال
    await page.waitForSelector('#itSerials table');
    assert.deepEqual(await page.$$eval('#itSerials tbody tr td',t=>t.map(x=>x.textContent)),['DEMO-SN-OLD','مباع','عميل تجربة','']);
    assert.equal(await page.isDisabled('[data-f="guaranty_info"]'),true);
    await page.check('[data-f="has_serial"]');await page.check('[data-f="has_guaranty"]');
    await page.waitForFunction(()=>document.activeElement.getAttribute('data-f')==='guaranty_info');await page.keyboard.type('DEMO: ضمان سنة');
    await page.fill('[data-sn-new]','  DEMO-SN-1 ');await page.press('[data-sn-new]','Enter');await page.waitForFunction(()=>document.querySelectorAll('#itSerials tbody tr').length===2);
    assert.deepEqual(db.snAdds.at(-1),{p_item:101,p_serial:'DEMO-SN-1'});assert.match(await page.textContent('#itCardMsg'),/الرقم DEMO-SN-1 اتضاف/);
    assert.match(await page.textContent('.it-sncount'),/2 رقم · 1 مباع/);
    await page.fill('[data-sn-new]','demo-sn-1');await page.click('[data-c="snadd"]');await page.waitForFunction(()=>/متسجل للصنف قبل كده/.test(document.getElementById('itCardMsg').textContent));
    await page.click('[data-sn-del="0"]');assert.match(await page.textContent('#itCardAsk'),/متأكد من حذف الرقم المتسلسل؟ \(DEMO-SN-1\)/);
    await page.click('#itCardAsk [data-ask="yes"]');await page.waitForFunction(()=>document.querySelectorAll('#itSerials tbody tr').length===1);assert.equal(db.snDels.length,1);
    const wsn=db.writes.length;await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[wsn],{op:'PATCH items',id:101,body:{has_serial:true,has_guaranty:true,guaranty_info:'DEMO: ضمان سنة'}});
    if(shots){await page.$eval('.it-serials',e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(shots,'agza-items-serials-1366.png')})}
    // «مبيعات الجملة» (2026-12-12، فارما فلاي Discount1 / Discount2): خصم الجملة والموزع، والسعر بعد الخصم قصادهم، و150٪ مرفوضة
    assert.deepEqual([await page.inputValue('[data-f="wholesale_disc"]'),await page.inputValue('#itWsPrice'),await page.inputValue('#itDistPrice')],['','45.75','45.75']);
    await page.fill('[data-f="wholesale_disc"]','12.5');await page.fill('[data-f="dist_disc"]','150');
    assert.equal(await page.inputValue('#itWsPrice'),'40.03');
    await page.keyboard.press('F10');await page.waitForFunction(()=>/لا يمكن ادخال نسبة خصم اكبر من 100%/.test(document.getElementById('itCardMsg').textContent));
    await page.fill('[data-f="dist_disc"]','20');assert.equal(await page.inputValue('#itDistPrice'),'36.60');
    const wws=db.writes.length;await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.writes[wws],{op:'PATCH items',id:101,body:{wholesale_disc:12.5,dist_disc:20}});
    if(shots){await page.$eval('.it-ws',e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(shots,'agza-items-wholesale-1366.png')})}
    const png=async(color,label)=>Buffer.from(await page.evaluate(([c,t])=>{const cv=document.createElement('canvas');cv.width=1600;cv.height=900;const g=cv.getContext('2d');
      g.fillStyle=c;g.fillRect(0,0,1600,900);g.fillStyle='#fff';g.font='bold 160px sans-serif';g.fillText(t,200,500);return cv.toDataURL('image/png').split(',')[1]},[color,label]),'base64');
    await page.setInputFiles('[data-pic-file]',{name:'demo1.png',mimeType:'image/png',buffer:await png('#217bab','DEMO 1')});
    await page.waitForSelector('#itPics .it-pic.main img');
    assert.equal(db.picAdds.length,1);assert.equal(db.picAdds[0].p_item,101);assert.match(db.picAdds[0].p_data,/^data:image\/jpeg;base64,/,'اتصغّرت JPEG');
    assert.deepEqual(await page.evaluate(d=>new Promise(ok=>{const i=new Image();i.onload=()=>ok([i.naturalWidth,i.naturalHeight]);i.src=d}),db.picAdds[0].p_data),[1000,563],'أطول ضلع 1000');
    assert.match(await cardMsg(),/الصورة اتحفظت/);assert.match(await page.textContent('#itPics .it-pic.main figcaption'),/★ الأساسية/);
    await page.waitForSelector('.it-idrow .ph img[src^="blob:"]');   // الأساسية بقت صورة الصنف في كل الشاشات (من الدفتر)
    // صورة من الحافظة (Ctrl+V) جوه الكارت
    const b64=(await png('#5aa9d6','DEMO 2')).toString('base64');
    await page.evaluate(b=>{const bin=atob(b),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([a],'demo2.png',{type:'image/png'}));
      document.querySelector('[data-f="notes"]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))},b64);
    await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===2);
    assert.equal(db.picAdds.length,2);assert.equal(await page.inputValue('[data-f="notes"]'),'DEMO: يتحفظ بعيد عن الشمس\nسطر تاني','اللصق ماكتبش حاجة في الملاحظات');
    // ملف مش صورة
    await page.setInputFiles('[data-pic-file]',{name:'demo.txt',mimeType:'text/plain',buffer:Buffer.from('demo')});
    await page.waitForFunction(()=>/الملف ده مش صورة/.test(document.getElementById('itCardMsg').textContent));assert.equal(db.picAdds.length,2);
    // «خليها الأساسية»
    const second=db.pics.find(x=>!x.is_main).id;
    await page.click('#itPics [data-pic-main="1"]');await page.waitForFunction(()=>/دي بقت الصورة الأساسية للصنف/.test(document.getElementById('itCardMsg').textContent));
    assert.deepEqual(db.picMains,[second]);await page.waitForFunction(()=>document.querySelector('#itPics .it-pic:first-child').classList.contains('main'));
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-pics-1366.png')});
    // 10 صور: الإضافة مقفولة
    for(let i=0;i<8;i++)db.pics.push({id:900+i,item_id:101,data:db.pics[0].data,is_main:false});
    await page.keyboard.press('F2');await page.keyboard.press('F6');await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===10);
    assert.equal(await page.isDisabled('[data-c="picadd"]'),true);assert.match(await page.textContent('#itPics'),/للصنف 10 صور: احذف صورة عشان تضيف/);
    db.pics=db.pics.filter(x=>x.id<900);
    await page.keyboard.press('F2');await page.keyboard.press('F6');await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===2);
    // «حذف»: «متأكد من حذف هذه الصورة؟»، واللي بعدها بقت الأساسية
    await page.click('#itPics .it-pic.main [data-pic-del]');await page.waitForSelector('.it-ask');
    assert.equal((await page.textContent('.it-ask span')).trim(),'متأكد من حذف هذه الصورة؟');
    await page.click('.it-ask [data-ask="yes"]');await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===1);
    assert.deepEqual(db.picDels,[second]);assert.equal(db.pics.length,1);assert.equal(db.pics[0].is_main,true,'اللي فاضلة بقت الأساسية');
    // «صوّر بالكاميرا» (2027-01-01): Enter يصوّر والصورة تدخل مع الصور، والكاميرا بتتطفي مع الشباك. كاميرا وهمية: كانفس بيتحرك
    await page.evaluate(()=>{window.camLog=[];const md={enumerateDevices:async()=>[{kind:'videoinput',deviceId:'a'},{kind:'videoinput',deviceId:'b'},{kind:'audioinput',deviceId:'x'}],getUserMedia:async w=>{if(window.camFail){const e=new Error('x');e.name=window.camFail;throw e}
      const c=document.createElement('canvas');c.width=1280;c.height=720;const g=c.getContext('2d'),t=setInterval(()=>{g.fillStyle='#1b6';g.fillRect(0,0,1280,720)},40);const s=c.captureStream(25),tr=s.getVideoTracks()[0],id=(w.video.deviceId||{exact:'a'}).exact,stop=tr.stop.bind(tr);
      camLog.push('on '+id);tr.getSettings=()=>({deviceId:id});tr.stop=()=>{clearInterval(t);camLog.push('off '+id);stop()};return s}};Object.defineProperty(navigator,'mediaDevices',{configurable:true,get:()=>window.camNone?undefined:md})});
    const cam=()=>page.evaluate(()=>camLog.join(',')),camMsg=()=>page.textContent('.it-sub .it-msg'),n0=db.picAdds.length;
    await page.click('[data-c="picshoot"]');await page.waitForFunction(()=>document.activeElement.getAttribute('data-cam')==='shot');
    await page.click('[data-cam="next"]');await page.waitForFunction(()=>camLog.join(',')==='on a,off a,on b'&&document.activeElement.getAttribute('data-cam')==='shot');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-camera-1366.png')});
    await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===2);
    assert.equal(db.picAdds.length,n0+1);assert.match(db.picAdds.at(-1).p_data,/^data:image\/jpeg;base64,/);assert.equal(await cam(),'on a,off a,on b,off b','الكاميرا اتطفت');
    await page.keyboard.press('Enter');assert.equal(await page.$('.it-sub'),null,'Enter مضغوط من الصورة اللي فاتت مايفتحش الكاميرا تاني');await page.waitForTimeout(800);
    await page.click('[data-c="picshoot"]');await page.waitForFunction(()=>document.activeElement.getAttribute('data-cam')==='shot');await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('.it-sub')&&camLog.at(-1)==='off a');assert.ok(await page.isVisible('#itPics'),'Esc قفل الكاميرا بس، والكارت مفتوح');
    // شاشة تانية اتفتحت فوقها: الكاميرا بتتطفي
    await page.click('[data-c="picshoot"]');await page.waitForFunction(()=>document.activeElement.getAttribute('data-cam')==='shot');await page.evaluate(()=>window.AgzaApp.open('suppliers'));
    await page.waitForFunction(()=>camLog.at(-1)==='off a'&&!document.querySelector('.it-sub'));await page.evaluate(()=>window.AgzaApp.open('items'));await page.waitForSelector('#itPics');
    for(const [e,re] of [['NotFoundError',/مفيش كاميرا/],['NotAllowedError',/سماح/],['NotReadableError',/برنامج تاني/]]){await page.evaluate(x=>{window.camFail=x},e);await page.click('[data-c="picshoot"]');await page.waitForSelector('.it-sub .it-msg.ag-err');assert.match(await camMsg(),re);assert.equal(await page.isDisabled('[data-cam="shot"]'),true);await page.click('[data-cam="exit"]')}
    await page.evaluate(()=>{window.camNone=true});await page.click('[data-c="picshoot"]');assert.match(await camMsg(),/إضافة صورة…/);await page.keyboard.press('Escape');assert.equal(db.picAdds.length,n0+1);
    db.pics=db.pics.filter(x=>x.is_main);await page.keyboard.press('F2');await page.keyboard.press('F6');await page.waitForFunction(()=>document.querySelectorAll('#itPics .it-pic').length===1);
    await page.setViewportSize({width:412,height:915});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=412,'صورة الصنف: مفيش سحب للجنب');
    if(shots){await page.locator('#itPics').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'agza-items-pics-412.png')})}
    await page.setViewportSize({width:1366,height:768});
    await page.keyboard.press('F2');

    // خانات فارما فلاي في الكارت (2026-12-09): الرجوع للاسم القديم ولسعر البيع القديم، الرف والدرج، أقصى حد وحجم الطلب والتنبيه
    // قبل الصلاحية، وحظر البيع؛ وعدد الأجزاء مايتغيّرش والرصيد فيه علبة مفتوحة
    await page.keyboard.press('Control+I');await page.waitForSelector('#itQ');
    // العلب مقفولة: التقسيم بيتغيّر، والرسالة بتقول كارت «بالقرص» بياخد كام جزء من العلبة الجديدة؛ والرقم اللي اتكتب غلط بيتصلّح والكارت مفتوح
    {const it=db.items.find(x=>x.id===101),had=it.onhand_units,cs=db.contents;it.onhand_units=8;
      db.contents=[{master_item_id:105,item_id:101,qty_units:1}];
      if(await page.$('.it-cardwrap')){await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'})}   // الكارت اللي مفتوح من قبلها
      // Enter مرتين ورا بعض قبل ما النتيجة تيجي: الكارت بيفتح لوحده (كان بيدوّر تاني ويستنى Enter تالت)
      await page.fill('#itQ','democold 500');await page.focus('#itQ');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="pack_parts"]');
      assert.equal(await page.inputValue('.it-card [data-f="name_en"]'),it.name_en);
      await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});
      // والدفتر بطيء: كمّل كتابة بعدهم = الكارت بتاع الكلام القديم مايفتحش والحروف ماتروحش في اسم الصنف · فتح «بحث عن صنف» = المؤشر يفضل فيه
      db.slow=500;await page.fill('#itQ','demo');await page.focus('#itQ');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await page.waitForTimeout(250);
      await page.keyboard.press('End');await page.keyboard.type('pack',{delay:60});await page.waitForTimeout(1500);
      assert.equal(await page.inputValue('#itQ'),'demopack');assert.equal(!!(await page.$('.it-cardwrap')),false,'كارت الكلام القديم مايفتحش');
      await page.fill('#itQ','democold');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await page.keyboard.press('F2');await page.waitForTimeout(1300);
      assert.equal(!!(await page.$('.it-card [data-f="name_en"]')),false,'والشباك التاني مفتوح: الكارت مايفتحش فوقه');await page.keyboard.press('Escape');
      db.slow=0;await find('democold 500','101');await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="pack_parts"]');
      const save=async v=>{await page.fill('[data-f="pack_parts"]',v);await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ|لا يمكنك/.test(document.getElementById('itCardMsg').textContent));return cardMsg()};
      assert.equal(await save('20'),'اتحفظ ✓ · «DEMOPACK BOX» بياخد 1 جزء من 20: لو مش كده عدّله من «مكونات»');
      if(shots)await page.screenshot({path:path.join(shots,'agza-items-loose-1366.png')});
      db.contents=[{master_item_id:105,item_id:101,qty_units:3}];
      assert.equal(await save('2'),'اتحفظ ✓ · «DEMOPACK BOX» بياخد 1 عبوة و1 جزء من 2: لو مش كده عدّله من «مكونات»');
      // التقسيم اتحفظ والباركود اللي بعده وقف: «حفظ» تاني بيكمّل، مش بيترفض «رصيد اجزاء» · والكمية لوحدة من الكارت، زي تاب «مكونات» · وعلبة ناقصة شعرة من التقريب = علبة
      const bars=db.bars.slice();db.failBar=true;db.contents=[{master_item_id:105,item_id:101,qty_units:2.99999999}];
      await page.keyboard.press('F3');await page.fill('#itBarIn','6220000099994');await page.press('#itBarIn','Enter');await page.waitForFunction(()=>/6220000099994/.test(document.getElementById('itBars').textContent));await page.click('.it-card [data-tab="0"]');
      await page.fill('[data-f="pack_parts"]','3');await page.keyboard.press('F10');await page.waitForFunction(()=>{const t=document.getElementById('itCardMsg').textContent;return t&&!/بيحفظ|اتحفظ/.test(t)});
      assert.equal(it.pack_parts,3);assert.equal(/اجزاء/.test(await cardMsg()),false);
      await page.keyboard.press('F10');await page.waitForFunction(()=>/اتحفظ|لا يمكنك/.test(document.getElementById('itCardMsg').textContent));
      assert.equal(await cardMsg(),'اتحفظ ✓ · «DEMOPACK BOX» بياخد 1 عبوة: لو مش كده عدّله من «مكونات»');assert.equal(db.bars.length,bars.length+1);
      assert.equal(await save('2'),'اتحفظ ✓ · «DEMOPACK BOX» بياخد 1 عبوة و1 جزء من 2: لو مش كده عدّله من «مكونات»');db.bars=bars;
      assert.equal(it.pack_parts,2);it.onhand_units=had;db.contents=cs;
      await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});}
    await find('democold 500','101');await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    assert.equal(await page.isVisible('[data-c="oldname"]'),true,'زرار «الرجوع للاسم القديم» ظاهر');
    await page.click('[data-c="oldname"]');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/تم تعديل اسم هذا الصنف من قبل، واسمه القديم «DEMOCOLD 500MG 20 TABS»/);
    await page.click('.it-ask [data-ask="yes"]');assert.equal(await page.inputValue('[data-f="name_en"]'),'DEMOCOLD 500MG 20 TABS');
    await page.fill('[data-f="pack_parts"]','4');await page.keyboard.press('F10');
    assert.match(await cardMsg(),/لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف/,'7 وحدات في علبة 2 = علبة مفتوحة');
    await page.fill('[data-f="pack_parts"]','2');
    await page.click('[data-c="oldprice"]');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/متأكد من الرجوع لسعر البيع القديم؟ \(42\.50\)/);
    await page.click('.it-ask [data-ask="yes"]');assert.equal(await page.inputValue('[data-f="public_price"]'),'42.50');
    await page.fill('[data-f="rack"]','3');await page.fill('[data-f="drawer"]','12');
    // «الوزن» (Items.Weight في فارما فلاي): رقم بكسور، والأرقام العربي والفاصلة العربي بتتقري
    await page.fill('[data-f="weight"]','تقيل');await page.keyboard.press('F10');assert.match(await cardMsg(),/الوزن رقم من صفر لـ 100000/);
    await page.fill('[data-f="weight"]','٠٫٢٥');
    if(shots){await page.$eval('[data-f="weight"]',e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(shots,'agza-items-weight-1366.png')});}
    await page.keyboard.press('F3');
    await page.fill('[data-f="max_stock"]','20');await page.fill('[data-f="order_size"]','6');await page.fill('[data-f="expiry_alert_months"]','99');
    await page.keyboard.press('F10');assert.match(await cardMsg(),/عدد شهور من 1 لـ 60/);
    await page.fill('[data-f="expiry_alert_months"]','3');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-fields-1366.png')});
    await page.keyboard.press('F4');await page.check('[data-f="sale_blocked"]');
    const w1=db.writes.length;
    await page.keyboard.press('F10');
    await page.waitForFunction(()=>/اتحفظ/.test(document.getElementById('itCardMsg').textContent));
    assert.equal(await page.$('.it-ask'),null,'الرجوع للسعر القديم اتسأل عنه خلاص: مفيش سؤال تاني');
    assert.deepEqual(db.writes[w1],{op:'PATCH items',id:101,body:{name_en:'DEMOCOLD 500MG 20 TABS',public_price:42.5,rack:3,drawer:12,weight:0.25,max_stock:20,order_size:6,expiry_alert_months:3,sale_blocked:true}});
    assert.equal(await page.isVisible('[data-c="oldname"]'),true,'بعد تغيير الاسم الزرار لسه ظاهر (الاسم اللي قبله)');
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});
    // صنف جديد بنفس الاسم والسعر: «هذا الصنف مسجل بالبرنامج من قبل بنفس الاسم والسعر»، و«لا» = مايتحفظش
    await page.keyboard.press('F3');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.fill('[data-f="name_en"]','democold syrup 120ml');await page.fill('[data-f="public_price"]','31');
    for(const k of ['main','cat','sup']){await page.click('button[data-c="pick-'+k+'"]');await page.waitForSelector('.it-pick tbody tr[data-p]');await page.keyboard.press('Enter');await page.waitForSelector('.it-sub',{state:'detached'})}
    await page.keyboard.press('F10');await page.waitForSelector('.it-ask');
    assert.match(await page.textContent('.it-ask'),/هذا الصنف مسجل بالبرنامج من قبل بنفس الاسم والسعر \(كود 102\)/);
    await page.click('.it-ask [data-ask="no"]');assert.equal(db.items.length,8,'ماتحفظش');
    await page.keyboard.press('Escape');await page.waitForSelector('.it-ask');await page.click('.it-ask [data-ask="yes"]');
    await page.waitForSelector('.it-cardwrap',{state:'detached'});
    // «تغيير كود هذا الصنف» زي فارما فلاي: الكود الجديد، المتسجل «لا يمكن استخدام هذا الكود»، و«هل انت متأكد…» (N = لا)، والكارت بيرجع بالكود الجديد
    await find('samplezinc','103');await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.keyboard.press('F4');await page.click('[data-c="recode"]');await page.waitForSelector('#itNewCode');
    assert.equal(await page.textContent('.it-recode > span'),'ادخل الكود الجديد المراد التغيير له على ان لا يكون مستخدم من قبل صنف اخر');
    await page.fill('#itNewCode','102');await page.keyboard.press('Enter');await cardSays(/^لا يمكن استخدام هذا الكود$/);
    assert.equal(await page.$('#itCardAsk [data-ask]'),null,'كود متسجل: مفيش «متأكد؟»');
    await page.fill('#itNewCode','٧١٠٣');await page.keyboard.press('Enter');await page.waitForSelector('#itCardAsk [data-ask="yes"]');
    assert.equal(await page.textContent('#itCardAsk .it-ask > span'),'هل انت متأكد من تغيير كود هذا الصنف؟');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.getAttribute('data-ask')==='yes');
    await page.keyboard.press('KeyN');await page.waitForSelector('#itCardAsk .it-ask',{state:'detached'});
    assert.equal((db.recodeAsk||[]).length,0,'«لا»: الكود ماتغيرش');
    await page.click('[data-c="recode"]');await page.fill('#itNewCode','7103');await page.keyboard.press('Enter');await page.waitForSelector('#itCardAsk [data-ask="yes"]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-recode-1366.png')});
    await page.click('#itCardAsk [data-ask="yes"]');
    await page.waitForFunction(()=>/^تم تغيير كود الصنف من 103 إلى 7103 ✓$/.test((document.getElementById('itCardMsg')||{}).textContent||''));   // الكارت بيتفتح من جديد
    assert.deepEqual(db.recodeAsk,[{p_item:103,p_new:7103}]);
    assert.equal(await page.inputValue('#itCode'),'7103','الكارت بالكود الجديد');
    assert.equal(await page.isVisible('[data-c="recode"]'),true,'على تاب «خيارات» زي ما كان');
    // Esc في خانة الكود = الغاء، والكارت فاضل
    await page.click('[data-c="recode"]');await page.waitForSelector('#itNewCode');await page.keyboard.press('Escape');
    await page.waitForSelector('#itNewCode',{state:'detached'});assert.equal(await page.isVisible('.it-card [data-f="name_en"]'),true);
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});
    db.items.find(i=>i.id===7103).id=103;db.recodeAsk=[];
    await page.click('[data-act="exit"]');

    // الموبايل (412): القايمة والكارت من غير سحب للجنب
    await page.setViewportSize({width:412,height:915});
    await page.keyboard.press('Control+I');await page.waitForSelector('#itQ');
    await page.fill('#itQ','demo');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.getElementById('itCount').textContent==='3');
    let sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'القايمة: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-list-412.png')});
    await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'الكارت: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-card-412.png')});
    // تاب «خيارات» بأزراره («جرد هذا الصنف» و«محاولة تعديل الأرصدة السالبة») على الموبايل
    await page.keyboard.press('F4');await page.waitForSelector('[data-c="negfix"]');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'خيارات: مفيش سحب للجنب: '+sw);
    if(shots){await page.locator('[data-c="negfix"]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'agza-items-options-412.png')})}
    // سؤال «تصفير الكميات» بالكمية في كل مخزن على الموبايل
    await page.click('[data-c="zeroall"]');await page.waitForSelector('#itCardAsk .it-zeroq li');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'تصفير الكميات: مفيش سحب للجنب: '+sw);
    if(shots){await page.locator('#itCardAsk').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'agza-items-zeroall-412.png')})}
    await page.click('#itCardAsk [data-ask="no"]');assert.equal((db.zeroAsk||[]).length,0);
    // «تكلفة مخزون الصنف» على الموبايل
    await page.click('[data-c="stockcost"]');await page.waitForSelector('.it-stockcost tbody tr');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'تكلفة مخزون الصنف: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-stockcost-412.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.it-sub',{state:'detached'});
    // «المواد الفعالة» و«حركة الصنف» على الموبايل: الشباك جوه الشاشة (الجدول العريض بيتسحب جوه مربعه)
    await page.keyboard.press('F4');await page.click('[data-c="actives"]');await page.waitForSelector('.it-sci tbody tr[data-i]');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'المواد الفعالة: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-actives-412.png')});
    await page.keyboard.press('Escape');await page.keyboard.press('F8');await page.waitForSelector('.it-moves');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'حركة الصنف: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-moves-412.png')});
    await page.keyboard.press('Escape');
    // تاب «مكونات» وشباك «اضافة مكونات» على الموبايل
    await page.keyboard.press('Escape');await page.waitForSelector('.it-cardwrap',{state:'detached'});
    await find('demopack','105');
    await page.keyboard.press('Enter');await page.waitForSelector('.it-card [data-f="name_en"]');
    await page.keyboard.press('F5');await page.waitForSelector('#itParts tr[data-pi]');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'المكونات: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-parts-412.png')});
    await page.click('[data-c="partadd"]');await page.fill('#ipName','democold');await page.waitForSelector('.it-ipres tr[data-ri]');
    sw=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(sw<=412,'اضافة مكونات: مفيش سحب للجنب: '+sw);
    if(shots)await page.screenshot({path:path.join(shots,'agza-items-parts-add-412.png')});
    await page.keyboard.press('Escape');

    assert.deepEqual(errs,[],'no page errors');
    console.log('PASS: agza.html items screen (Ctrl+I): search, card, barcodes, new, copy, moves, purchases, actives, parts (add, delete, load, container box), notes, profit method, serials, pictures, delete');
  }catch(e){console.error('FAIL: agza items\n',e);process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
