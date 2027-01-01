// «أجزا» المرحلة 3 (2026-12-07): شاشة «تسجيل مبيعات» (Ctrl+S) و«تسجيل مرتجعات» (Ctrl+R) في agza.html. الدفتر (/rest/v1) مزيّف في
// الذاكرة بأصناف وعملاء مصنوعين: مفيش PostgreSQL ولا أي طلب بره. بيجرب: الكود + Enter، «اختار الصلاحية»، + الأجزاء، البحث بالاسم،
// «سعر متغيّر»، / غير المكودة، F2 خصم، Shift+F2 «اضافة خصم على صنف»، C نقدي بالباقي (والفاتورة اللي اتبعتت = حساب الدفتر)، R آجل وتعدّي الحد بموافقة، فواتير
// مفتوحة كتير (Ctrl+S / PgUp)، Shift+X، الفاتورة بتفضل بعد ما الصفحة تتقفل وسعرها بيتحدّث، والمرتجع. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const MODERN=process.env.AGZA_DESIGN==='modern';   // نفس الاختبار على التصميم «عصري» (agza-modern-same)
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: أصناف وعملاء مصنوعين (مش من الصيدلية)، وكل فاتورة بتتسجّل
function fakeBooks(){
  const db={items:[
    {id:1,name_en:'MISC ITEMS',name_ar:'أصناف متنوعة',pack_parts:1,price:null,variable_price:false,pass_through:true,track_stock:true,is_controlled:false,active:true,onhand:0,batches:[]},
    {id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:3,price:30,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:16,supplier:'مخزن تجربة',
      batches:[{batch_id:11,expiry:'2027-03-31',qty:6},{batch_id:12,expiry:'2028-01-31',qty:9},{batch_id:13,expiry:'2029-05-31',qty:1}]},
    {id:202,name_en:'DEMOGEL 50G',name_ar:null,pack_parts:1,price:10,variable_price:true,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:0,batches:[]},
    {id:203,name_en:'DEMOSYRUP 100ML',name_ar:'ديمو شراب',pack_parts:1,price:10,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:4,
      batches:[{batch_id:31,expiry:'2027-09-30',qty:4}]},
    {id:204,name_en:'DEMO OLD CREAM',name_ar:null,pack_parts:1,price:5,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:false,onhand:0,batches:[]},
    // «حظر بيع هذا الصنف» في كارته: البيع بيسأل الأول
    {id:205,name_en:'QQ FROZEN SAMPLE',name_ar:null,pack_parts:1,price:8.25,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:5,
      batches:[{batch_id:51,expiry:'2028-06-30',qty:5}],sale_blocked:true},
    // «صنف له رقم متسلسل» و«صنف له ضمان»: أرقام الكارت 1 (مباع) و2 و3
    {id:206,name_en:'ZX SERIAL METER',name_ar:null,pack_parts:1,price:150,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:5,
      batches:[{batch_id:61,expiry:'2029-12-31',qty:5}],has_serial:true,guaranty:'DEMO: ضمان سنة'}],
    sns:[{item_id:206,serial:'ZX-SN-1',sold:true},{item_id:206,serial:'ZX-SN-2',sold:false},{item_id:206,serial:'ZX-SN-3',sold:false}],snSales:[],
    bars:{'6220000000201':201,'6220000000204':201},
    custs:[{id:7,name:'عميل تجربة',phone:'201000000007',credit_limit:100,balance:95,active:true},{id:8,name:'عميلة تانية',phone:'201000000008',credit_limit:0,balance:0,active:true,legacy_id:'55',max_ticket:5,discount_pct:5},
      // «نسبة الخصم الممنوحة للعميل» 15% (أعلى من «أقصى نسبة خصم» 10%): خصم الكارت مش خصم البياع
      {id:9,name:'عميل خصم كارت',phone:'201000000009',credit_limit:0,balance:0,active:true,legacy_id:'66',discount_pct:15},
      {id:10,name:'زبون توصيل بس',phone:'201000000010',credit_limit:0,balance:0,active:true,legacy_id:'88',is_credit:false}],
    sales:[],returns:[],calls:[],held:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const lineC=(price,parts,packs,units)=>{const c=Math.round(price*100);return parts<=1||!units?(packs+units)*c:Math.ceil((packs*c+units*c/parts-0.5)/5-1e-7)*5};   // زي ph.line_value: لفوق لأقرب 5 قروش
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams,m=req.method();
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(m+' '+p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      // كاشير ممنوع من الآجل والخصم والإلغاء والبيع من غير رصيد (برنامج المستخدمين)، والنقدي مسموح
      if(body.username==='demo.cashier'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'كاشير تجربة',role:'cashier',
        perms:{sell_credit:false,sales_discount:false,cancel_sales:false,sell_zero_stock:false,save_sales:false}});
      // صيدلي كل حاجة مسموحاله: «أقصى نسبة خصم» بتتطبق عليه (المالك مستثنى)
      if(body.username==='demo.pharm'&&body.password==='test-pass-3')return json(200,{token:'tok-3',name:'صيدلي تجربة',role:'pharmacist',perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-2','Bearer tok-3'].includes(auth))return json(401,{message:'JWT'});
    // خيارات الطباعة (ph.receipt_info): إيصال النقدي بعد الحفظ بنسختين، والآجل لأ؛ السطر 1 و2 فاضيين = اسم المنشأة والعنوان.
    // وأقصى نسبة خصم 10%
    if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة',name_en:null,address:'شارع تجربة',city:null,tel:null,tel2:null,logo:null});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:true,after_credit:false,copies:2,order:'sale',max_discount:10,
      pay_methods:[{code:'card',name:'فيزا'},{code:'wallet',name:'محفظة'}],coupons:!!db.coupons,pin_in_sales:!!db.pin});
    // «ادخل رقم التعريف الخاص بك» (ph.sale_pin_check): 4321 = موظف تجربة، والباقي غلط
    if(p==='/rpc/sale_pin_check')return body.p_pin==='4321'?json(200,{id:1,name:'موظف تجربة'}):json(400,{message:'رقم التعريف غير صحيح'});
    // «رصيد الكوبون» (ph.gift_card_info): 1001 عليه 5، وOLD-1 صلاحيته خلصت، والباقي مش موجود
    if(p==='/rpc/gift_card_info'){const sn=body.p_serial;
      if(sn==='1001')return json(200,{serial:'1001',holder:'عميل كوبون',balance:5,expires_on:null,expired:false});
      if(sn==='OLD-1')return json(200,{serial:'OLD-1',holder:null,balance:20,expires_on:'2030-01-01',expired:true});
      return json(200,null)}
    // «بدايل الصنف» (ph.pos_subs): للصنف 201 أول بديل عليه رصيد بتركيز مختلف («اتأكد»)، و13 تانيين (14 أطول من القايمة: السهم لازم ينزّلها)
    if(p==='/rpc/pos_subs')return json(200,body.p_item===201?[{id:203,name_en:'DEMOSYRUP 100ML',name_ar:'ديمو شراب',price:10,pack_parts:1,onhand:4,sure:false}]
      .concat(Array.from({length:13},(_,i)=>({id:3001+i,name_en:'DEMO SUB '+(i+2),name_ar:'',price:12+i,pack_parts:1,onhand:2,sure:true}))):[]);
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    // الرف والدرج من كارت الصنف («تحضير الأصناف بالرف»)
    if(p==='/items'&&/select=id,rack,drawer/.test(u.search))return json(200,[{id:201,rack:3,drawer:2},{id:202,rack:1,drawer:null},{id:1,rack:null,drawer:null}]);
    if(p==='/rpc/pos_item'){const q=String(body.q).trim(),id=db.bars[q]||(/^\d+$/.test(q)?Number(q):null),it=id&&item(id);
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:it.price,
        variable_price:it.variable_price,pass_through:it.pass_through,track_stock:it.track_stock,is_controlled:it.is_controlled,needs_rx:false,active:it.active,onhand:it.onhand,batches:it.batches,
        supplier:it.supplier||null,expired_units:0,sale_blocked:!!it.sale_blocked,has_serial:!!it.has_serial,guaranty:it.guaranty||null}:null)}
    if(p==='/item_serials'){const iid=Number((sp.get('item_id')||'eq.0').slice(3));return json(200,db.sns.filter(x=>x.item_id===iid).map(x=>({serial:x.serial,sold:x.sold})))}
    if(p==='/rpc/sale_serials'){db.snSales.push(body.p);return json(200,{saved:body.p.serials.length})}
    // مهام «قائمة المهام» من البيع (ph.sale_expiry_task): بتتسجل هنا عشان الاختبار يشوف إمتى بتتبعت
    if(p==='/rpc/sale_expiry_task'){(db.tasks=db.tasks||[]).push(body.p);return json(200,{written:true})}
    // «ارباح الفاتورة» (ph.bill_costs): الكاشير مابيشوفش التكاليف (null)؛ 201 تكلفة الجزء 7 بالقانون و8 بالمتوسط، 203 مالوش شرا
    // «حقيبة اللواصق» (ph.labels_bag_add / labels_data)
    if(p==='/rpc/labels_bag_add'){(db.bagAdds=db.bagAdds||[]).push(body.p);(db.bag=db.bag||[]).push(...body.p.lines.map((l,i)=>({id:i+1,item_id:l.item_id,name:item(l.item_id).name_en,expiry:l.expiry,packs:l.packs,price:item(l.item_id).price,vendor:'DEMO',src:body.p.src})));return json(200,{added:body.p.lines.length,in_bag:db.bag.length})}
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:[],bag:db.bag||[]});
    // حدود الصنف (ph.sale_limits) وأدنى ربح (ph.discount_ok): الشراب 203 ليه كوتة يوم 1 (اتباع منها 1) وأقل مبيعات 2
    if(p==='/rpc/sale_limits')return json(200,body.p_item===203?{daily_quota:1,monthly_quota:0,min_sale:2,sold_day:1,sold_month:5}:null);
    if(p==='/rpc/discount_ok'){(db.discAsk=db.discAsk||[]).push(body);return json(200,!db.noProfit)}
    if(p==='/rpc/bill_costs'){db.costAsk=body.p;if(auth==='Bearer tok-2')return json(200,null);
      return json(200,[...new Set(body.p.items)].map(id=>id===201?{item_id:201,law:7,avg:8,method:'pct',value:40,parts:10}:{item_id:id,law:null,avg:null,method:null}))}
    // «حفظ للإسترجاع» و«تذاكر مبيعات محفوظة» زي الدفتر (ph.hold_sale / held_list / take_held / drop_held / drop_held_uuid). db.lose = الدفتر نفّذ والرد ضاع
    if(p==='/rpc/hold_sale'){const s=body.p;if(!String(s.name||'').trim())return json(400,{message:'ادخل اسم لتعريف تذكرة البيع'});
      let h=s.client_uuid&&db.held.find(x=>x.uuid===s.client_uuid);if(h&&!h.open)return json(400,{message:'الفاتورة دي كانت اتحفظت واتحمّلت من الاسترجاع: راجعها قبل ما تحفظها تاني'});
      if(!h){h={id:db.held.length+1,open:true,uuid:s.client_uuid};db.held.push(h)}Object.assign(h,{kind:s.kind,name:s.name.trim(),total:s.total,bill:s.bill});
      if(db.lose){db.lose--;return route.abort('connectionreset')}return json(200,{id:h.id,name:h.name})}
    if(p==='/rpc/drop_held_uuid'){const h=db.held.find(x=>x.uuid===body.p_uuid&&x.open);if(h){h.open=false;h.dropped=true}return json(200,!!h)}
    if(p==='/rpc/held_list')return json(200,db.held.filter(h=>h.open&&h.kind===body.p_kind).reverse().map(h=>({id:h.id,name:h.name,total:h.total,lines:h.bill.lines.length,at:'2026-12-09 10:00',by:'م. طاهر'})));
    if(p==='/rpc/take_held'||p==='/rpc/drop_held'){const h=db.held.find(x=>x.id===body.p_id&&(x.open||(body.p_token&&x.token===body.p_token)));if(!h)return json(400,{message:'التذكرة دي اتحمّلت أو اتلغت قبل كده'});
      h.open=false;h.token=body.p_token;if(db.lose){db.lose--;return route.abort('connectionreset')}return json(200,{id:h.id,kind:h.kind,name:h.name,bill:h.bill})}
    if(p==='/v_item_list'){
      const and=sp.get('and')||'',ts=[...and.matchAll(/name_en\.ilike\.(\*?)([^,*]+)\*/g)].map(x=>({mid:!!x[1],t:x[2].toLowerCase()}));
      const im=[...and.matchAll(/name_en\.imatch\."((?:[^"\\]|\\.)*)"/g)].map(x=>new RegExp(x[1].replace(/\\(.)/g,'$1'),'i'));   // «البحث الذكى»
      let rows=db.items.filter(i=>i.active&&(im.length?im.every(re=>[i.name_en,i.name_ar||''].some(n=>re.test(n))):ts.every(({mid,t})=>[i.name_en,i.name_ar||''].some(n=>mid?n.toLowerCase().includes(t):n.toLowerCase().startsWith(t)))));
      // السعر من / الى والفئة والمورد (find.js)، والقايمة بتكمّل بـoffset
      for(const f of sp.getAll('public_price')){const [,op,v]=/^(eq|gte|lte)\.(.+)$/.exec(f);rows=rows.filter(i=>op==='eq'?i.price===Number(v):op==='gte'?i.price>=Number(v):i.price<=Number(v))}
      for(const k of ['category','supplier']){const v=sp.get(k);if(v)rows=rows.filter(i=>'eq.'+i[k]===v)}
      rows.sort((a,b)=>a.name_en.localeCompare(b.name_en));
      rows=rows.slice(Number(sp.get('offset')||0)).slice(0,Number(sp.get('limit')||1000));
      return json(200,rows.map(i=>({id:i.id,name_en:i.name_en,name_ar:i.name_ar,public_price:i.price,pack_parts:i.pack_parts,onhand_units:i.onhand,supplier:i.supplier||null,active:i.active,category:i.category||null})));
    }
    if(p==='/categories')return json(200,db.cats||[]);
    if(p==='/suppliers')return json(200,db.sups||[]);
    if(p==='/v_customer_pick'){
      const or=sp.get('or'),and=sp.get('and')||'';let rows=db.custs;
      if(or){const t=/legacy_id\.eq\.(\d+)/.exec(or)[1];rows=rows.filter(c=>c.legacy_id===t||c.id===Number(t))}
      else{const ts=[...and.matchAll(/name\.ilike\.\*(.*?)\*/g)].map(x=>x[1]);rows=rows.filter(c=>ts.every(t=>c.name.includes(t)||c.phone.includes(t)))}
      return json(200,rows);
    }
    // الحفظ بنفس قواعد الدفتر (ph.post_sale): قيمة السطر، الخصم، المدفوع مايزيدش، الآجل محتاج عميل وحده
    if(p==='/rpc/post_sale'||p==='/rpc/post_sale_pin'){const s=body.p;let sub=0;
      if(p==='/rpc/post_sale_pin'&&s.pin!=='4321')return json(400,{message:'رقم التعريف غير صحيح'});
      for(const l of s.lines){const it=item(l.item_id),price=l.price!=null?l.price:it.price,v=lineC(price,it.pack_parts,l.packs||0,l.units||0);
        // «اضافة خصم على صنف»: نسبة على السطر (زي العرض)
        if(l.disc!=null&&!(l.disc>0&&l.disc<=100))return json(400,{message:'لا يمكن ادخال نسبة خصم اكبر من 100%'});
        sub+=l.disc?Math.round(v*(100-l.disc)/100):v}
      const total=sub-Math.round((s.discount||0)*100),given=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      // «دفع حساب عميل من فاتورة المبيعات» (2026-12-15): مع عميل آجل وبيعة عادية بس، الزيادة عن الفاتورة تحصيل من حسابه (سند RC)
      const payAcct=s.customer_id&&!s.open_kind&&(db.custs.find(x=>x.id===s.customer_id)||{}).is_credit!==false;
      const collected=payAcct?Math.max(0,given-total):0,paid=given-collected,credit=total-paid;
      if(paid>total)return json(400,{message:`المدفوع (${paid/100}) أكتر من الإجمالي (${total/100}): سجّل اللي اتاخد بس`});
      if(credit>0&&!s.customer_id)return json(400,{message:`فاضل ${credit/100} ومفيش عميل: اختار العميل أو كمّل الدفع`});
      const c=s.customer_id&&db.custs.find(x=>x.id===s.customer_id);
      if(credit>0&&c.credit_limit>0&&c.balance*100+credit>c.credit_limit*100&&!s.override_limit)
        return json(400,{message:`العميل ${c.name} هيعدّي حده: الحد ${c.credit_limit} وعليه ${c.balance} والفاتورة دي ${credit/100}`,code:'23514'});
      const cp=(s.payments||[]).find(x=>x.method==='coupon');
      if(cp&&cp.amount>5)return json(400,{message:'رصيد الكوبون 5.00 بس'});
      db.sales.push(s);
      return json(200,{sale_id:db.sales.length,no:'S-'+db.sales.length,total:total/100,paid:paid/100,on_credit:credit/100,coupon_left:cp?5-cp.amount:null,repeat:false,
        collected:collected/100,collect_no:collected?'RC-'+db.sales.length:null,
        employee:p==='/rpc/post_sale_pin'?'موظف تجربة':undefined})}
    // «متابعة المبيعات» و«متابعة المدفوعات» من شباك الآجل
    if(p==='/rpc/sales_follow'){db.follow=body.p;return json(200,{from:body.p.from,to:body.p.to,n:1,rows:[{kind:'sale',id:91,no:'S-2031-000091',legacy_no:null,at:'2031-01-02T10:00:00+02:00',total:40,paid:15,on_credit:25}]})}
    if(p==='/rpc/customer_statement')return json(200,{balance:95,from:'2030-10-04',to:'2031-01-02',rows:[{day:'2031-01-01',type:'sale',no:'S-1',note:null,amount:40,after:110},{day:'2031-01-02',type:'payment',no:'RC-1',note:'نقدي',amount:-15,after:95}]});
    if(p==='/rpc/post_sale_return'){const s=body.p;let tot=0;
      for(const l of s.lines){const it=item(l.item_id),price=l.price!=null?l.price:it.price;tot+=lineC(price,it.pack_parts,l.packs||0,l.units||0)}
      const dc=Math.round((s.discount||0)*100);if(dc<=-5)return json(400,{message:'الخصم على المرتجع مايبقاش بالسالب'});if(dc>tot)return json(400,{message:'الخصم أكبر من قيمة المرتجع'});
      // «المدفوع للعميل» (ph.post_sale_return paid_out): في المرتجع الآجل بس، وبيرجع رقم سند رد الفلوس
      const out=Math.round((s.paid_out||0)*100);if(out<0)return json(400,{message:'المدفوع للعميل مايبقاش بالسالب'});
      if(out>0&&s.refund!=='credit')return json(400,{message:'المدفوع للعميل في «مرتجعات آجلة» بس (على حساب عميل)'});
      db.returns.push(s);return json(200,{return_id:db.returns.length,no:'SR-'+db.returns.length,total:(tot-dc)/100,discount:dc/100,repeat:false,
        paid_out:out/100,pay_no:out?'RF-'+db.returns.length:null})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1536,height:790},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const raw=await ctx.newPage(),page=front(raw);   // raw = الصفحة كلها، باللي ورا
    page.on('pageerror',e=>errs.push(e.message));
    const rows=()=>page.$$eval('.sa-rows tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const tasksN=async n=>{for(let i=0;i<50&&(db.tasks||[]).length<n;i++)await page.waitForTimeout(100);assert.equal((db.tasks||[]).length,n,'عدد المهام');};
    const total=()=>page.textContent('.sa-total strong');
    const totalIs=t=>page.waitForFunction(t=>document.querySelector('.sa-total strong').textContent===t,t);
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const code=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // Ctrl+S يفتح «تسجيل مبيعات» بأعمدة فارما فلاي ومفاتيحه، والمؤشر في خانة الكود
    await page.keyboard.press('Control+KeyS');
    await page.waitForSelector('#saCode');
    assert.match(await page.textContent('.ag-win-bar b'),/تسجيل مبيعات/);
    assert.equal(await page.textContent('.sa-h'),'مبيعات');
    assert.deepEqual(await page.$$eval('.sa-grid thead th',h=>h.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','الصلاحية','Vat','المجموع']);
    const keys=(await page.$$eval('.ag-win [data-key]',b=>b.map(x=>x.textContent))).join(' ');for(const k of ['مبيعات نقدية','مبيعات آجلة','حفظ','مذكرة','خصم','إلغاء العملية'])assert.ok(keys.includes(k),k);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'saCode');
    assert.equal(await total(),'0.00');
    // «مساحة الأصناف قد فارما فلاي» (2026-12-12): جدول الأصناف أكتر من نص الشباك (في فارما فلاي ~58%، وكان هنا ~40%)
    const share=()=>page.evaluate(()=>{const w=document.querySelector('.ag-win').getBoundingClientRect(),g=document.querySelector('.ag-win .sa-grid').getBoundingClientRect();return Math.round(g.height/w.height*100)/100});
    // 2026-12-14 «الشاشة الرئيسية قطعة واحدة»: سطر الحالة بقى جوه الشاشة (كان تحت ومحتاج سحب)، فالشباك أقصر بطوله والجدول بياخد الباقي
    assert.ok(await share()>=0.5,'الجدول صغير: '+await share());
    // الإجمالي: كان أكبر مقاس يدخل في لوحه (2026-12-14)، ومن 2026-12-16 «صغره شويه وخليه باللون الاحمر الغامق»: حوالي 72% منه وأحمر غامق.
    // وراس الجدول وسطر الصنف أعلى (2026-12-14)
    const big=await page.evaluate(()=>{const s=document.querySelector('.ag-win .sa-total strong'),b=s.parentElement.getBoundingClientRect(),r=s.getBoundingClientRect();
      return {fs:parseFloat(getComputedStyle(s).fontSize),color:getComputedStyle(s).color,inW:s.scrollWidth<=s.clientWidth+1,inH:r.bottom<=b.bottom+1,th:document.querySelector('.ag-win .sa-grid thead th').getBoundingClientRect().height}});
    assert.ok(big.fs>=50&&big.fs<=72&&big.inW&&big.inH,'الإجمالي أصغر شوية وجوه لوحه: '+JSON.stringify(big));
    assert.equal(big.color,'rgb(196, 22, 28)','الإجمالي أحمر');
    if(!MODERN)assert.ok(big.th>=40&&big.th<=43,'راس الجدول سطر واحد بارتفاع مرة ونص (2026-12-21 «سم و نص»): '+big.th);

    // كود مش موجود
    // «أصوات البيع»: نغمة رفض للغلط ونغمة حفظ (فارما فلاي مش صامت إلا لو اتقفل)
    await page.evaluate(()=>{window.__beeps=[];const d=window.AgzaDevice,o=d.beep;d.beep=k=>{window.__beeps.push(k);return o(k)}});
    await code('999');await msgHas(/مفيش صنف بالكود 999/);
    assert.deepEqual(await page.evaluate(()=>window.__beeps),['bad']);

    // الكود + Enter: الصنف له صلاحيتين ← «اختار الصلاحية» (الأقرب الأول)، ↓ وEnter ياخد التانية
    await code('201');await pop('exp');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="exp"] tbody tr td:first-child',t=>t.map(x=>x.textContent)),['03/2027','01/2028','05/2029']);
    // الموجود في كل صلاحية: علب، والأقل من علبة بالشريط («1 شريط» مش «0 و1 شريط»)
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="exp"] tbody tr td:last-child',t=>t.map(x=>x.textContent)),['2','3','1 شريط']);
    // صلاحية أبعد وفيه أقرب عليها رصيد: «يوجد تاريخ صلاحية يجب بيعه قبل التاريخ المدخل» بالجدول الأصفر (التاريخ / الكمية / الأجزاء)،
    // و«رجوع للاختيار» عليها المؤشر (Enter يرجّع للقايمة)، وY يكمّل بالتاريخ ده
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await pop('early');
    assert.match(await page.textContent('.sa-pop[data-name="early"] .sa-qtext'),/يوجد تاريخ صلاحية يجب بيعه قبل التاريخ المدخل/);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="early"] tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent).join(' '))),['03/2027 2 0']);
    await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="early"]'));
    assert.ok(await page.$('.sa-pop[data-name="exp"]'),'رجع لـ«اختار الصلاحية»');
    assert.equal((db.tasks||[]).length,0,'«رجوع للاختيار» مابيكتبش مهمة');
    await page.keyboard.press('Enter');await pop('early');await page.keyboard.press('KeyY');await noPop();
    // كمّل بالتاريخ الأبعد: «Expiry logic error» على الصنف والتشغيلة اللي اتختارت
    await tasksN(1);assert.deepEqual([db.tasks[0].item_id,db.tasks[0].kind,typeof db.tasks[0].batch_id],[201,'early','number']);
    let r=await rows();
    assert.deepEqual([r[0][0],r[0][1],r[0][3],r[0][4],r[0][5],r[0][7],r[0][9]],['1','201','1','0','30.000','01/2028','30.000'],'سطر العلبة بالصلاحية اللي اتختارت (السعر والمجموع بتلات أرقام زي فارما فلاي)');
    await page.waitForFunction(()=>document.activeElement.id==='saCode');   // المؤشر رجع لخانة الكود
    // مربع الصنف زي فارما فلاي: سعر البيع، الكمية الموجودة، له تاريخ صلاحية، الاجزاء، Primary Vendor
    const info=await page.textContent('.sa-info');
    for(const re of [/سعر البيع\s*30\.00/,/الكمية الموجودة/,/له تاريخ صلاحية\s*نعم/,/أجزاء\s*3/,/المورد الأساسى\s*مخزن تجربة/])assert.match(info,re);

    // + : «تغيير الكمية ـ الوحدة»، الأجزاء الأول (1 جاهز ومتعلّم). 3 أجزاء = العلبة كلها: بيرفض زي فارما فلاي. 2 شريط = 2 × (30 ÷ 3) = 20
    await page.keyboard.press('NumpadAdd');await pop('parts');
    await page.keyboard.type('3');await page.keyboard.press('Enter');
    assert.match(await page.textContent('.sa-pop[data-name="parts"] .sa-err'),/القيمة المدخلة اكبر من عدد الأجزاء: هذا الصنف يحتوى على 3 جزء بالعبوة/);
    await page.keyboard.type('2');await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[0][3],r[0][4],r[0][9]],['0','2','20.000']);
    await totalIs('20.00');
    // «بالقيمة» بتتكتب (بيع بمبلغ زي فارما فلاي): 45 جنيه = علبة (30) + شريط (10) = 40، و5 جنيه أقل من الشريط
    await page.keyboard.press('NumpadAdd');await pop('parts');
    assert.equal(await page.inputValue('.sa-pop[data-name="parts"] [data-v]'),'10.00');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-v')),true,'↓ لحد «بالقيمة»');
    await page.keyboard.type('5');
    assert.match(await page.textContent('.sa-pop[data-name="parts"] .sa-err'),/المبلغ أقل من سعر الشريط \(10\.00\)/);
    await page.fill('.sa-pop[data-name="parts"] [data-v]','45');
    assert.deepEqual([await page.inputValue('[data-q]'),await page.inputValue('[data-w]')],['1','1']);
    await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[0][3],r[0][4],r[0][9]],['1','1','40.000']);
    await page.keyboard.press('NumpadAdd');await pop('parts');await page.keyboard.type('2');await page.keyboard.press('ArrowDown');await page.keyboard.type('0');await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[0][3],r[0][4],r[0][9]],['0','2','20.000'],'ورجعت شريطين');
    // «كذا شاشة مفتوحة مع بعض» زي فارما فلاي (البند 465): Ctrl+I يفتح الأصناف والبيع بيفضل مفتوح ورا بفاتورته، واسمه فوق
    if(!MODERN)assert.equal(await page.isVisible('#agTabs'),false,'مفيش شاشات مستخبية في الأول');
    await page.keyboard.press('Control+KeyI');await page.waitForSelector('#itQ');
    assert.match(await page.textContent('#agTabs'),/مبيعات/,'البيع في أسماء الشاشات');assert.equal(await page.$('#saCode'),null,'البيع ورا الأصناف');
    assert.equal(await raw.isVisible('#saCode'),!MODERN,'وباين من تحتها («عصري»: شاشة واحدة ظاهرة)');
    await page.fill('#itQ','demo');
    if(shots){await page.screenshot({path:path.join(shots,'agza-multi-1366.png')})}
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: الشريط من غير سكرول بالعرض');
    if(shots){await page.screenshot({path:path.join(shots,'agza-multi-412.png')})}
    await page.setViewportSize({width:1536,height:790});
    // Ctrl+F6 (زي شبابيك فارما فلاي): البيع راجع بسطره والمؤشر في الكود، والأصناف بقت تحت بالبحث اللي اتكتب
    await page.keyboard.press('Control+F6');await page.waitForSelector('#saCode');await nRows(1);
    r=await rows();assert.deepEqual([r[0][1],r[0][9]],['201','20.000'],'الفاتورة زي ما هي');
    await page.waitForFunction(()=>document.activeElement.id==='saCode');
    assert.match(await page.textContent('#agTabs'),/الأصناف/);
    // أسماء الشاشات في الهيدر: مابتاخدش من طول الشباك (سطر الاختصارات كله باين)، والجدول لسه نص الشباك
    if(!MODERN){const cover=await page.evaluate(()=>({keys:document.querySelector('.ag-win .sa-keys').getBoundingClientRect().bottom,win:document.querySelector('.ag-win').getBoundingClientRect().bottom,
      tabs:document.getElementById('agTabs').getBoundingClientRect().bottom,top:document.querySelector('.ag-win').getBoundingClientRect().top,vh:innerHeight}));
    assert.ok(cover.keys<=cover.win&&cover.win<cover.vh&&cover.tabs<=cover.top,'أسماء الشاشات فوق الشباك مش عليه: '+JSON.stringify(cover));}
    assert.ok(await share()>=0.47,'الجدول مع الشاشة المستخبية (وسطر الحالة جوه الشاشة من 12-14): '+await share());
    // دوسة على اسم الأصناف فوق: بتيجي قدام بالبحث اللي كان مكتوب، وEsc يقفلها والبيع يبقى قدام
    await page.click('#agTabs .ag-tab:not(.on)');await page.waitForSelector('#itQ');assert.equal(await page.inputValue('#itQ'),'demo');
    await page.keyboard.press('Escape');await page.waitForSelector('#saCode');await nRows(1);
    if(!MODERN)assert.equal(await page.isVisible('#agTabs'),false,'شاشة واحدة مفتوحة');
    await page.waitForFunction(()=>document.activeElement.id==='saCode');
    // «ارباح الفاتورة» (خيارات ← 5) زي فارما فلاي، على قانون التكلفة: شريطين × تكلفة الجزء 7 = 14.00، الربح 6.00 (30.00%)
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit5');await pop('profit');
    assert.deepEqual(db.costAsk,{items:[201]});
    assert.match(await page.textContent('.sa-pbasis'),/التكلفة على: آخر فاتورة شرا \(قانون التكلفة\)/);
    assert.deepEqual(await page.$$eval('.sa-profit tbody tr td',t=>t.map(x=>x.textContent)),['DEMOFLU 20 TAB','2 شريط','20.00','14.00','6.00','30.00']);
    assert.match(await page.textContent('.sa-ptot'),/ارباح اجمالى المبيعات المسجلة/);
    assert.deepEqual([await page.textContent('[data-pv]'),await page.textContent('[data-pp]')],['6.00','30.00%']);
    if(shots){await page.screenshot({path:path.join(shots,'agza-sales-profit-1366.png')})}
    // B: على «متوسط سعر التكلفة» (8 للجزء = 16.00، الربح 4.00 = 20.00%)، والشباك بيقول الأساس
    await page.keyboard.press('KeyB');
    assert.match(await page.textContent('.sa-pbasis'),/متوسط سعر التكلفة/);
    assert.deepEqual([await page.textContent('[data-pv]'),await page.textContent('[data-pp]')],['4.00','20.00%']);
    // B تاني: «حساب الارباح في كارت الصنف» (الصنف ده نسبة 40% من اللي اتدفع: التكلفة 12.00، الربح 8.00)، وبعده القانون
    assert.match(await page.textContent('[data-basis]'),/على حساب الارباح للصنف \(B\)/);await page.keyboard.press('KeyB');
    assert.match(await page.textContent('.sa-pbasis'),/التكلفة على: حساب الارباح في كارت الصنف \(الصنف اللي مالوش طريقة: على آخر فاتورة شرا\)/);
    assert.deepEqual(await page.$$eval('.sa-profit tbody tr td',t=>t.map(x=>x.textContent)),['DEMOFLU 20 TAB','2 شريط','20.00','12.00','8.00','40.00']);
    assert.deepEqual([await page.textContent('[data-pv]'),await page.textContent('[data-pp]')],['8.00','40.00%']);
    assert.match(await page.textContent('[data-basis]'),/على آخر فاتورة شرا \(B\)/);
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: الشباك من غير سكرول بالعرض');
    if(shots){await page.screenshot({path:path.join(shots,'agza-sales-profit-412.png')})}
    await page.setViewportSize({width:1536,height:790});
    await page.keyboard.press('Enter');await noPop();
    // ويفتح على القانون تاني كل مرة
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit5');await pop('profit');
    assert.match(await page.textContent('.sa-pbasis'),/قانون التكلفة/);await page.keyboard.press('Escape');await noPop();
    // «ارسال الاصناف الي حقيبة اللواصق؟؟» (خيارات ← 6): «لا» مايبعتش، «نعم» = الصنف بصلاحيته (شريطين = علبة) وشباك «طباعة لواصق»
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit6');await page.waitForSelector('.lb-ask');
    assert.match(await page.textContent('.lb-ask .sa-qtext'),/ارسال الاصناف الي حقيبة اللواصق؟؟/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>!document.querySelector('.lb-ask'));assert.equal(db.bagAdds,undefined,'«لا» مابعتش');
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit6');await page.waitForSelector('.lb-ask');await page.keyboard.press('KeyY');
    await page.waitForSelector('.lb-pop');
    assert.deepEqual(db.bagAdds,[{src:'مبيعات',supplier_id:null,lines:[{item_id:201,expiry:'2028-01',packs:1}]}]);
    if(shots){await page.screenshot({path:path.join(shots,'agza-sales-labels-1366.png')})}
    // الخروج زي فارما فلاي: «تفريغ حقيبة الملصقات؟» ← لا = الحقيبة بتفضل
    await page.keyboard.press('Escape');await page.waitForSelector('.lb-ask');assert.match(await page.textContent('.lb-ask .sa-qtext'),/تفريغ حقيبة الملصقات؟/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>!document.querySelector('.lb-pop'));
    await nRows(1);await page.waitForFunction(()=>document.activeElement.id==='saCode');
    await page.waitForFunction(()=>document.activeElement.id==='saCode');

    // اسم + Enter يفتح «بحث عن صنف» بالنتيجة (بداية الاسم، الملغى مش فيها)، ↓ وEnter ينزّل الصنف «سعر متغيّر» ← يسأل عن السعر
    await code('demo');await pop('search');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="search"] tbody tr').length===3);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="search"] tbody tr td:first-child',t=>t.map(x=>x.textContent)),['201','202','203']);
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="search"] thead th',t=>t.map(x=>x.textContent)),['الكود','اسم الصنف','سعر البيع','المورد','الموجود']);
    assert.equal(await page.textContent('.sa-pop[data-name="search"] tbody tr:first-child .sa-sup'),'مخزن تجربة');
    // خانة الاسم ماتتعصرش جنب الزراير (2026-12-22: «ما بقاش يبان فيها اللى بكتبه»، كانت 26px): الزراير تنزل سطر
    const qBox=await page.$eval('.sa-pop[data-name="search"] #saQ',i=>{const l=i.closest('.sa-line');return [Math.round(i.getBoundingClientRect().width),l.scrollWidth-l.clientWidth]});
    assert.ok(qBox[0]>=250&&qBox[1]<=1,'خانة البحث عرضها '+qBox[0]+'px، والسطر طالع بره بـ'+qBox[1]+'px');
    // «البحث الذكى» [F2] زي فارما فلاي: «dymwsyr» مفيش اسم بالحروف دي، وبعد F2 بيلاقي DEMOSYRUP (كل حرف بشبيهه)
    const SQ='.sa-pop[data-name="search"]',codes=()=>page.$$eval(SQ+' tbody tr td:first-child',t=>t.map(x=>x.textContent).join());
    const rowsAre=want=>page.waitForFunction(([q,w])=>[...document.querySelectorAll(q+' tbody tr td:first-child')].map(x=>x.textContent).join()===w,[SQ,want]);
    await page.fill(SQ+' #saQ','dymwsyr');await rowsAre('');
    await page.keyboard.press('F2');await rowsAre('203');
    assert.equal(await page.getAttribute(SQ+' .sa-smart','aria-pressed'),'true');
    await page.keyboard.press('F2');await rowsAre('');assert.equal(await codes(),'');
    await page.fill(SQ+' #saQ','demo');await rowsAre('201,202,203');
    // الصنف مالوش رصيد: «لا يوجد رصيد مسجل لهذا الصنف هل تريد الاستمرار؟» («نعم» عليها المؤشر من 2026-12-14)، و«نعم» ← السعر («سعر متغيّر»)
    // سطر الحالة بالصنف المختار، و«اختيار» ينزّله زي Enter (فارما فلاي «نتيجة البحث عن صنف»)
    // Enter بيدخل على النتيجة، والأسهم بعدها بتختار (قبلها الأسهم بين الخانات زي فارما فلاي، 2026-12-26)
    assert.equal(await page.textContent('.sa-pop[data-name="search"] .sa-stat'),'');assert.equal(await page.$$eval(SQ+' tbody tr.on',t=>t.length),0);
    await page.keyboard.press('Enter');await page.waitForSelector(SQ+' tbody tr.on');
    assert.match(await page.textContent('.sa-pop[data-name="search"] .sa-stat'),/المختار: DEMOFLU 20 TAB · سعر البيع 30\.00/);
    await page.keyboard.press('ArrowDown');
    assert.match(await page.textContent('.sa-pop[data-name="search"] .sa-stat'),/المختار: DEMOGEL 50G/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-search-1366.png')});
    await page.click('.sa-pop[data-name="search"] [data-pick]');
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/لا يوجد رصيد مسجل لهذا الصنف/);
    await page.keyboard.press('KeyY');
    await pop('price');await page.keyboard.type('12.5');await page.keyboard.press('Enter');await noPop();
    assert.match(await page.textContent('.sa-info'),/مفيش رصيد: هيتباع من غير رصيد/);
    await nRows(2);r=await rows();assert.deepEqual([r[1][1],r[1][5],r[1][9]],['202','12.500','12.500']);
    // «المساحات صغيرة برضه» (2026-12-12): سطر الصنف سطر واحد واطي زي فارما فلاي (العربي جنب الإنجليزي)، فالجدول بيشيل ضعف الأصناف
    const tall=await page.$$eval('.sa-rows tr',t=>t.map(x=>Math.round(x.getBoundingClientRect().height)));
    // 2026-12-14 طلبه: «عرض الصنف فى الفاتورتين ممكن يزيد ٣ مل … مع تضخيم الكتابه»: سطر واحد برضه، أعلى 3 مللي
    assert.ok(tall.every(h=>h>=34&&h<=(MODERN?56:44)),'سطر الصنف: '+tall.join(','));
    // «مفيش اسم عربي جنب الاسم الانجليزي اصلا»: السطر بالإنجليزي بس زي فارما فلاي
    assert.equal(await page.$$eval('.sa-rows td.sa-name small:not([class])',s=>s.filter(x=>x.offsetParent).length),0,'اسم عربي ظاهر في السطر');

    // / : مبيعات غير مكودة على «أصناف متنوعة» (الكود 1)
    await page.keyboard.press('NumpadDivide');await pop('uncoded');
    await page.keyboard.type('7.5');await page.keyboard.press('Enter');await noPop();
    await nRows(3);r=await rows();assert.deepEqual([r[2][1],r[2][9]],['1','7.500']);
    await totalIs('40.00');

    // شكل فارما فلاي (طلبه 2026-12-08): الجدول من الشمال لليمين (م على الشمال والمجموع على اليمين)، مربع الصنف على الشمال والإجمالي
    // وضريبة القيمة المضافة على اليمين، «مبيعات» فوق على الشمال، وراس الشباك اللي شغال فيه بلون البرنامج
    const box=s=>page.$eval(s,e=>{const r=e.getBoundingClientRect();return {x:r.x,r:r.right}});
    assert.equal(await page.$eval('.sa-grid table',t=>getComputedStyle(t).direction),'ltr');
    assert.ok((await box('.sa-grid thead th:first-child')).x<(await box('.sa-grid thead th:last-child')).x,'م على الشمال');
    if(!MODERN)assert.ok((await box('.sa-info')).r<(await box('.sa-total')).x,'مربع الصنف على شمال الإجمالي');
    if(!MODERN)assert.ok((await box('.sa-h')).r<(await box('.sa-bill')).x,'«مبيعات» على الشمال');
    assert.equal(await page.textContent('.sa-vat output'),'0.00');
    // 2026-12-20: العنوان شريطة ملوّنة بكتابة كحلي، والراس نفسه شفاف؛ والسطر اللي بيتنقل على الأصناف أخف من راس الجدول
    const bar=await page.$eval('.ag-win > .ag-win-bar',e=>{const t=getComputedStyle(e.querySelector('b'));
      return {bar:getComputedStyle(e).backgroundColor,ribbon:t.backgroundImage.includes('linear-gradient(90deg'),ink:t.color}});
    if(!MODERN)assert.deepEqual(bar,{bar:'rgba(0, 0, 0, 0)',ribbon:true,ink:'rgb(23, 59, 88)'},'عنوان الشباك');
    // الخفة بتتقاس بالإضاءة الفعلية (مش متوسط القنوات): السطر المتعلّم لونه بيلف على عجلة الألوان (2026-12-21) والإضاءة بتفضل
    const tone=await page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const g=cv.getContext('2d',{willReadFrequently:true});
      const lum=c=>{g.clearRect(0,0,1,1);g.fillStyle='#000';g.fillStyle=c;g.fillRect(0,0,1,1);const d=g.getImageData(0,0,1,1).data,l=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*l(d[0])+0.7152*l(d[1])+0.0722*l(d[2])};
      const tr=document.querySelector('.ag-win .sa-grid tbody tr'),had=tr.classList.contains('on');tr.classList.add('on');
      const rowC=getComputedStyle(tr.cells[1]).backgroundColor;if(!had)tr.classList.remove('on');
      const headC=getComputedStyle(document.querySelector('.ag-win .sa-grid thead th')).backgroundColor;
      return {row:lum(rowC),head:lum(headC),rowC,headC}});
    if(!MODERN)assert.ok(tone.row>tone.head+0.08&&tone.row<tone.head+0.25,'السطر المتعلّم أخف من راس الجدول '+JSON.stringify(tone));
    assert.notEqual(tone.rowC.replace(/\s/g,''),tone.headC.replace(/\s/g,''),'لون السطر المتعلّم غير لون راس الجدول');
    if(!MODERN){const k0=await box('.sa-keys [data-key="C"]'),k1=await box('.sa-keys [data-key="X"]');assert.ok(k0.x<k1.x,'سطر المفاتيح من الشمال: C الأول');}
    // «خيارات» = «خيارات المبيعات» بتاع فارما فلاي (تسليم الخزينة، التذاكر المحفوظة، الرجوع) وبنودها التانية، وEsc يقفل
    await page.click('[data-opts]');await pop('opts');
    assert.equal(await page.textContent('.sa-pop[data-name="opts"] .sa-popbar b'),'خيارات المبيعات');
    assert.match(await page.textContent('.sa-pop[data-name="opts"]'),/تسليم خزينة النقدية[\s\S]*تذاكر مبيعات محفوظة[\s\S]*الرجوع للمبيعات[\s\S]*تطبيق الضريبة المضافة على الصنف/);
    // 12-15: مفاتيح الشاشة (F2، Shift+X، Ctrl+R …) مش متكررة في «خيارات» («انت اهتميت بتكرار الازرار فى كل حته»)
    assert.doesNotMatch(await page.textContent('.sa-pop[data-name="opts"]'),/إلغاء العملية|Shift\+X|F2|تسجيل مرتجعات|استخدام الأدوية/);
    // تسليم الخزينة والفاتورة مفتوحة: «يجب انهاء عملية البيع الحالية اولا»
    await page.keyboard.press('Digit1');await noPop();await msgHas(/يجب انهاء عملية البيع الحالية اولا/);
    await page.click('[data-opts]');await pop('opts');
    if(!MODERN)assert.ok(await page.$eval('.sa-pop[data-name="opts"] .sa-popbar b',e=>getComputedStyle(e).backgroundImage.includes('linear-gradient(90deg')),'الشباك الصغير اللي فوق ليه نفس شريطة العنوان');
    await page.keyboard.press('Escape');await noPop();
    // الأزرار السريعة في F2 (طلبه: «خصم نص وخصم جنيه وخصم 2 … وإضافة نص …»): الزرار بيتطبّق والشباك بيتقفل على طول
    await page.keyboard.press('F2');await pop('disc');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="disc"] [data-quick]',b=>b.map(x=>x.textContent.replace(/\s+/g,''))),['خصم½Q','خصم1W','خصم2E','خصم3R','زوّد½A','زوّد1S','زوّد2D','زوّد3F']);
    await page.keyboard.press('KeyE');await noPop();await totalIs('38.00');
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.press('KeyA');await noPop();
    await totalIs('40.50');assert.match(await page.textContent('.sa-sub'),/زيادة\s*0\.50\s*على\s*40\.00/);
    // Z = «تقريب لـ5» لتحت: 40.50 ← 40.00 (الزيادة اتشالت)
    await page.keyboard.press('F2');await pop('disc');
    assert.match(await page.textContent('.sa-pop[data-name="disc"] .sa-round'),/تقريب لـ\s*40\.00[\s\S]*تقريب لـ\s*45\.00/);
    await page.keyboard.press('KeyZ');await noPop();await totalIs('40.00');assert.equal(await page.textContent('.sa-sub'),'');
    // دبل كليك على زرار: دوسة واحدة، والتانية ماتنزلش على الفاتورة (مايفتحش «تغيير الكمية»)
    await page.keyboard.press('F2');await pop('disc');await page.dblclick('.sa-pop[data-name="disc"] [data-quick="50"]');
    await totalIs('39.50');await page.waitForTimeout(300);assert.equal(await page.$('.sa-pop'),null,'مفيش شباك اتفتح من الدوسة التانية');
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.press('KeyZ');await noPop();await totalIs('35.00');   // 39.50 ← 35.00 (خصم 4.50 كمان)
    await page.keyboard.press('F2');await pop('disc');await page.fill('.sa-pop[data-name="disc"] [data-am]','0');await page.keyboard.press('Enter');await noPop();await totalIs('40.00');
    // C بيفتح «مبيعات نقدية»: نفس الحرف لو اتداس تاني على طول مابيعملش حاجة جوه
    await page.keyboard.press('KeyC');await pop('cash');await page.keyboard.press('KeyC');
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'40.00');
    assert.ok(await page.$('.sa-pop[data-name="cash"] [data-extra]'),'«[F2] Extra» زي فارما فلاي');
    await page.keyboard.press('Escape');await noPop();

    // «اضافة خصم على صنف» (فارما فلاي frmPosDiscount): العمود «خصم» باين، ودوسة على خانته أو Shift+F2 بتفتح الشباك (نسبة / قيمة)،
    // والسطر بيتحسب بالنسبة، و«شيل الخصم» يرجّعه
    assert.equal(await page.isVisible('.sa-grid thead th:nth-child(7)'),true,'عمود «خصم» باين زي جدول فارما فلاي');
    assert.equal(await page.textContent('.sa-grid thead th:nth-child(7)'),'خصم');
    await page.click('.sa-rows tr[data-i="0"] td[data-c="d"]');await pop('ldisc');
    assert.equal(await page.textContent('.sa-pop[data-name="ldisc"] .sa-popbar b'),'اضافة خصم على صنف');
    assert.equal(await page.textContent('.sa-pop[data-name="ldisc"] [data-b]'),'20.00');
    await page.keyboard.type('25');assert.equal(await page.textContent('.sa-pop[data-name="ldisc"] [data-v]'),'15.00');
    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'agza-sales-itemdisc-1366.png')})}
    await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[0][6],r[0][9]],['25%','15.000']);await totalIs('35.00');
    assert.match(await page.textContent('.sa-info'),/خصم على الصنف\s*25%\s*=\s*5\.00/);
    // بالقيمة: Shift+F2 على السطر المختار، ↓ للقيمة، 2 جنيه من 20 = 10%
    await page.keyboard.press('Shift+F2');await pop('ldisc');
    assert.equal(await page.inputValue('.sa-pop[data-name="ldisc"] [data-pc]'),'25');
    await page.keyboard.press('ArrowDown');await page.keyboard.type('2');
    assert.equal(await page.inputValue('.sa-pop[data-name="ldisc"] [data-pc]'),'');
    assert.equal(await page.textContent('.sa-pop[data-name="ldisc"] [data-v]'),'18.00');
    await page.keyboard.press('Enter');await noPop();
    r=await rows();assert.deepEqual([r[0][6],r[0][9]],['10%','18.000']);await totalIs('38.00');
    // القيمة أكبر من الصنف
    await page.click('.ag-win [data-key="SF2"]');await pop('ldisc');
    await page.fill('.sa-pop[data-name="ldisc"] [data-am]','25');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/الخصم أكبر من قيمة الصنف/.test(document.querySelector('.sa-pop[data-name="ldisc"] .sa-err').textContent));
    // «شيل الخصم»
    await page.click('.sa-pop[data-name="ldisc"] [data-off]');await noPop();
    r=await rows();assert.deepEqual([r[0][6],r[0][9]],['0','20.000']);await totalIs('40.00');await msgHas(/الخصم على DEMOFLU 20 TAB اتشال/);
    // «تحضير الأصناف بالرف» (P في «خيارات»، فارما فلاي Order [Prepare]): بالرف وبعده الدرج من كارت الصنف، واللي مالوش رف في الآخر، وبتتطبع
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('KeyP');await pop('prep');
    const prep=await page.$$eval('.sa-pop[data-name="prep"] tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim()).join('|')));
    assert.deepEqual(prep.slice(0,2),['1|—|DEMOGEL 50G|1 علبة','3|2|DEMOFLU 20 TAB|2 شريط']);assert.match(prep[2],/^—\|—\|/,'اللي مالوش رف في الآخر');
    assert.match(await page.textContent('.sa-pop[data-name="prep"] .sa-foot'),/صنف واحد مالوش رف/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-prepare-1366.png')});
    await page.keyboard.press('Enter');await noPop();
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');const t=f&&f.contentDocument.body.innerText.replace(/\s+/g,' ');return t&&/تحضير الأصناف بالرف/.test(t)&&t.indexOf('DEMOGEL 50G')<t.indexOf('DEMOFLU 20 TAB')});
    await page.waitForTimeout(200);   // الطباعة بتخلص بعد 60 مللي وبترجّع المؤشر للكود: من غير الاستنا ده «خيارات» اللي بعدها بتتقفل لوحدها
    // «فتح خزينة النقدية» (O في «خيارات»): الدرج مقفول على الجهاز ده = بيقول يتفتح منين
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('KeyO');await noPop();await msgHas(/درج النقدية مقفول على الجهاز ده/);

    // الكاشير سبق الجهاز (2026-12-24): الصنف لسه بينزل واتداس «+» والكمية، أو كود تاني ردّه سبق. المفاتيح بتستنى وبتشتغل على الصنف الأخير
    const linesNow=()=>page.$$eval('.sa-rows tr',r=>r.map(x=>[...x.cells].slice(1,5).map(c=>c.textContent.trim())).map(c=>[c[0],c[2],c[3]].join('/')));
    const before=(await linesNow()).length,wait=[700,200];
    await page.route('**/rest/v1/rpc/pos_item',async r=>{await new Promise(s=>setTimeout(s,wait.shift()||0));r.fallback()});
    await code('203');await code('203');await page.keyboard.press('NumpadAdd');await page.keyboard.type('2');await page.keyboard.press('Enter');
    await nRows(before+2);await noPop();await page.waitForFunction(n=>/2/.test(document.querySelectorAll('.sa-rows tr')[n].cells[3].textContent),before+1);
    assert.deepEqual((await linesNow()).slice(before),['203/1/0','203/2/0'],'الكمية راحت للصنف اللي كان لسه بينزل');
    await page.unroute('**/rest/v1/rpc/pos_item');
    for(const n of [before+2,before+1]){await page.keyboard.press('NumpadSubtract');await pop('remove');await page.keyboard.type(String(n));await page.keyboard.press('Enter');await noPop();await nRows(n-1)}
    await totalIs('40.00');

    // F2 خصم: Enter من النسبة الفاضية يروح للقيمة، 1 جنيه
    await page.keyboard.press('F2');await pop('disc');await page.keyboard.press('Enter');
    await page.keyboard.type('1');await page.keyboard.press('Enter');await noPop();
    await totalIs('39.00');assert.match(await page.textContent('.sa-sub'),/خصم\s*1\.00\s*من\s*40\.00/);

    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'agza-sales-1366.png')})}

    // «فتح درج النقدية» (اعدادات فلاى، للجهاز ده) زي فارما فلاي بعد الحفظ: النقدي بيفتح الدرج، والآجل من غير مقدم لأ
    const drawerOpens=[];let drawerDown=false;
    await page.route('http://127.0.0.1:8092/drawer/**',r=>{if(drawerDown)return r.abort();drawerOpens.push(JSON.parse(r.request().postData()||'null'));
      r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"ok":true}'});});
    await page.evaluate(()=>localStorage.setItem('agza.device.drawer',JSON.stringify({on:true,port:'printer',printer:'POS-80'})));
    // C نقدي: المدفوع جاهز بالإجمالي ومتعلّم، 50 ← الباقي 11؛ Enter يحفظ، والفاتورة اللي اتبعتت = حساب الدفتر
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.inputValue('[data-paid]'),'39.00');
    // جوه النقدي الزرار بيتعلّم ودوسته التانية بترجّعه، والمدفوع بيمشي مع القيمة لحد ما يتكتب فيه. اللي الزرار اختاره بيبدّل الخصم اللي
    // كان (زي كاشير السيستم): «زوّد ½» = 40.00 + 0.50
    await page.keyboard.press('KeyA');
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'40.50');assert.equal(await page.inputValue('[data-paid]'),'40.50');
    await page.keyboard.press('KeyA');
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'39.00');assert.equal(await page.inputValue('[data-paid]'),'39.00');
    await page.keyboard.type('50');
    assert.equal(await page.textContent('[data-rest]'),'11.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-cash-1366.png')});
    await page.keyboard.press('Enter');await noPop();
    await msgHas(/اتحفظت: فاتورة رقم S-1/);assert.equal(await page.evaluate(()=>window.__beeps.includes('ok')),true,'نغمة الحفظ');assert.match(await page.textContent('.sa-msg'),/الباقي للعميل 11\.00/);
    for(let i=0;i<50&&!drawerOpens.length;i++)await page.waitForTimeout(100);
    assert.deepEqual(drawerOpens,[{port:'printer',printer:'POS-80'}],'الدرج اتفتح بعد البيعة النقدية');
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('KeyO');await noPop();await msgHas(/^اتفتح درج النقدية$/);
    assert.equal(drawerOpens.length,2,'«فتح خزينة النقدية» من «خيارات» فتح الدرج');
    await nRows(0);assert.equal(await total(),'0.00');
    const s1=db.sales[0];
    assert.deepEqual(s1.lines,[{item_id:201,packs:0,units:2,batch_id:12,vat:0,pp:30},{item_id:202,packs:1,units:0,price:12.5,vat:0},{item_id:1,packs:1,units:0,price:7.5,no_stock:true,vat:0}]);
    assert.equal(s1.discount,1);assert.deepEqual(s1.payments,[{method:'cash',amount:39}]);
    assert.ok(s1.client_uuid&&/^[0-9a-f-]{36}$/.test(s1.client_uuid));
    // إيصال النقدي اتطبع لوحده (خيارات الطباعة) بترتيب قالب فارما فلاي، ونسختين: التانية مكتوب عليها «نسخة»
    const receipt=()=>page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    await page.waitForSelector('iframe.ag-receipt',{state:'attached'});
    let rt=await receipt();
    for(const re of [/^صيدلية تجربة شارع تجربة مبيعات نقدية/,/Ticket ID: S-1/,/Item Name Price Qnt Total/,/DEMOFLU 20 TAB Exp 01\/2028 30\.00 2 شريط 20\.00/,
      /عدد الاصناف 3/,/البائع م\. طاهر/,/الكاشيير POS/,/1\.00 الخصم 39\.00 المجموع 50\.00 المدفوع 11\.00 الباقى/,/شكرا لزيارتكم/,/نسخة/])assert.match(rt,re);
    assert.equal(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.querySelectorAll('.rc').length),2,'نسختين');
    assert.equal(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.querySelectorAll('.rc > svg:last-child').length),2,'باركود رقم الفاتورة تحت كل نسخة');

    // R آجل: العميل بكوده، الحد 100 وعليه 95 والفاتورة 10 ← بيقول «هيعدّي الحد»، والدفتر بيرفض، وبعد «نعم» بتتحفظ بموافقة
    await code('203');await nRows(1);
    // كارت عليه «أقصى حد لكل عملية بيع» (5): بكود فارما فلاي (55)، بيسأل، و«لا» مابتحفظش
    await page.keyboard.press('KeyR');await pop('credit');
    // عميل كارته مش آجل (توصيل بس): مابيتختارش، لا بالكود ولا بالاسم، زي فارما فلاي (2026-12-24)
    await page.keyboard.type('88');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/«زبون توصيل بس» مش من العملاء الآجلين/.test(document.querySelector('.sa-pop[data-name="credit"] .sa-err').textContent));
    await page.fill('input[data-name]','زبون');await page.press('input[data-name]','Enter');
    await page.waitForFunction(()=>/مفيش عميل آجل بالاسم ده/.test(document.querySelector('.sa-pop[data-name="credit"] .sa-err').textContent));
    await page.fill('input[data-name]','');await page.fill('.sa-pop[data-name="credit"] [data-code]','');await page.focus('.sa-pop[data-name="credit"] [data-code]');
    await page.keyboard.type('55');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميلة تانية');
    // خصم الكارت (5%) اتحط لوحده: 10.00 − 0.50
    assert.equal(await page.inputValue('.sa-pop[data-name="credit"] [data-pc]'),'5');assert.equal(await page.textContent('[data-v]'),'9.50');
    assert.equal(await page.textContent('[data-cdisc]'),'5%');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sale-credit-carddisc-1366.png')});
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/تعدى حد المبيعات المخصص له \(5\.00\)/);
    await page.keyboard.press('KeyN');
    // عميل تاني من غير نسبة في نفس الشباك: الخصم بيرجع زي ما كان
    await page.fill('.sa-pop[data-name="credit"] [data-code]','7');await page.focus('.sa-pop[data-name="credit"] [data-code]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميل تجربة');
    assert.equal(await page.inputValue('.sa-pop[data-name="credit"] [data-pc]'),'');assert.equal(await page.textContent('[data-v]'),'10.00');
    assert.equal(await page.textContent('[data-cdisc]'),'مفيش');
    await page.keyboard.press('Escape');await noPop();
    assert.equal(db.sales.length,1,'«لا» مابتحفظش');
    await page.keyboard.press('KeyR');await pop('credit');
    await page.keyboard.type('7');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميل تجربة');
    assert.match(await page.textContent('.sa-pop[data-name="credit"] .sa-err'),/هيعدّي الحد/);
    assert.equal(await page.textContent('[data-before]'),'95.00');assert.equal(await page.textContent('[data-after]'),'105.00');
    // زي شباك فارما فلاي: «قيمة المبيعات» و«اقصى قيمة لكل عملية بيع»، وزرارين متابعة العميل بيفتحوا فوقه والفاتورة زي ما هي
    assert.equal(await page.textContent('[data-gross]'),'10.00');assert.equal(await page.textContent('[data-max]'),'مفيش حد');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sale-credit-1366.png')});
    await page.click('[data-cfollow]');await pop('cfollow');
    await page.waitForSelector('.sa-pop[data-name="cfollow"] .cd-rtable');
    assert.equal(await page.$eval('.sa-pop[data-name="cfollow"] tbody tr',r=>[...r.cells].map(c=>c.textContent.trim()).join(' | ')),'آجل | S-2031-000091 | 2031-01-02 10:00 | 40.00 | 15.00 | 25.00');
    assert.equal(db.follow.customer_id,7);assert.equal(db.follow.kind,'all');
    await page.keyboard.press('Escape');
    await page.click('[data-cpays]');await pop('cpays');
    await page.waitForSelector('.sa-pop[data-name="cpays"] .cd-rtable');
    assert.equal(await page.$$eval('.sa-pop[data-name="cpays"] tbody tr',r=>r.length),1,'المدفوعات بس');
    assert.equal(await page.$eval('.sa-pop[data-name="cpays"] tbody tr',r=>[...r.cells].map(c=>c.textContent.trim()).join(' | ')),'2031-01-02 | RC-1 | تحصيل · نقدي | 15.00 | 95.00');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-pop').length===1&&document.querySelector('.sa-pop[data-name="credit"]'));
    await page.focus('[data-paid]');
    await page.evaluate(()=>window.AgzaReceipt.saveBig({credit:true}));   // «طباعة فاتورة كبيرة لمبيعات الآجل بعد الحفظ» على الجهاز ده
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');   // من المدفوع لـ«حفظ»، وبعدين حفظ
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/هيعدّي حده/);
    await page.keyboard.press('KeyY');await noPop();
    await msgHas(/اتحفظت: فاتورة رقم S-2.*آجل 10\.00/);
    assert.equal(db.sales.length,2);assert.equal(db.sales[1].customer_id,7);assert.equal(db.sales[1].override_limit,true);assert.deepEqual(db.sales[1].payments,[]);
    await page.waitForTimeout(400);assert.equal(drawerOpens.length,2,'الآجل من غير مقدم مابيفتحش الدرج');
    // الآجل مش متعلّم «اطبع بعد الحفظ»: الإيصال اللي موجود لسه بتاع S-1. «خيارات ← طباعة آخر عملية بيع» بتسأل وبتطبع S-2 بالمديونية
    // ومعاه الفاتورة الكبيرة للآجل (من غير إيصال)، بالمديونية القديمة والجديدة
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),b=f&&f.contentDocument&&f.contentDocument.body;return b&&/ايصال مبيعات آجلة/.test(b.innerText)&&/S-2/.test(b.innerText)});
    assert.equal(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.querySelectorAll('.rc').length),0,'الإيصال الآجل مش متعلّم');
    assert.match(await receipt(),/رصيد سابق 95\.00 الرصيد الجديد 105\.00/);
    await page.evaluate(()=>window.AgzaReceipt.saveBig({credit:false}));
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit4');
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/متأكد من طباعة آخر عملية بيع؟/);
    // «عدم اظهار هذه الرسالة مرة اخرى» (فارما فلاي ChkConfirm): الإجابة بتتحفظ للمستخدم على الجهاز ده
    assert.equal((await page.textContent('.sa-pop[data-name="ask"] .sa-once')).trim(),'عدم اظهار هذه الرسالة مرة اخرى');
    await page.check('.sa-pop[data-name="ask"] [data-once]');
    await page.keyboard.press('KeyY');await noPop();
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^agza\.noask\..+\.sale\.print-last$/.test(k)).map(k=>localStorage.getItem(k))),['y']);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),d=f&&f.contentDocument;return d&&d.body&&d.querySelector('.rc')&&/S-2/.test(d.body.innerText)});
    rt=await receipt();
    for(const re of [/مبيعات آجلة عميل تجربة/,/10\.00 المجموع 0\.00 المدفوع 10\.00 الباقى/,/95\.00 المديونية السابقة 105\.00 المديونية الجديدة/])assert.match(rt,re);
    if(shots)await page.$eval('iframe.ag-receipt',f=>f.contentDocument.documentElement.outerHTML).then(h=>fs.writeFileSync(path.join(shots,'agza-receipt.html'),h));
    // المرة الجاية: بيطبع على طول من غير السؤال
    await page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');if(f)f.remove()});
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit4');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),d=f&&f.contentDocument;return d&&d.body&&d.querySelector('.rc')&&/S-2/.test(d.body.innerText)});
    assert.equal(await page.$('.sa-pop[data-name="ask"]'),null,'من غير سؤال');
    await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^agza\.noask\./.test(k)).forEach(k=>localStorage.removeItem(k)));

    // «دفع حساب عميل من فاتورة المبيعات» (طلبه 2026-12-15) زي فارما فلاي: «/» بسعر صفر بيتقبل، وR والعميل والمدفوع أكتر من الفاتورة
    // بيتحفظ، والزيادة بتنزل من حسابه («المديونية الجديدة» قبل الحفظ، و«تحصيل من حسابه» بعده)
    {const n0=db.sales.length,d0=drawerOpens.length;
    await page.keyboard.press('NumpadDivide');await pop('uncoded');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.matches('.sa-pop[data-name="uncoded"] [data-p]'));
    await page.keyboard.type('0');await page.keyboard.press('Enter');await noPop();await nRows(1);await totalIs('0.00');
    await page.keyboard.press('KeyR');await pop('credit');
    await page.keyboard.type('7');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميل تجربة');
    await page.fill('[data-paid]','60');
    assert.equal(await page.textContent('[data-before]'),'95.00');assert.equal(await page.textContent('[data-after]'),'35.00');
    await page.focus('[data-paid]');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await noPop();
    await msgHas(/تحصيل من حسابه 60\.00 \(RC-/);
    assert.equal(db.sales.length,n0+1);const s=db.sales[n0];
    assert.deepEqual([s.customer_id,s.lines.map(l=>[l.item_id,l.price]),s.payments],[7,[[1,0]],[{method:'cash',amount:60}]]);
    for(let i=0;i<30&&drawerOpens.length===d0;i++)await page.waitForTimeout(100);
    assert.equal(drawerOpens.length,d0+1,'الفلوس داخلة: الدرج بيتفتح');}

    // «صنف له رقم متسلسل» (2026-12-11): البيع بيسأل عن الرقم، و«اختيار رقم متسلسل» فيه أرقام الكارت اللي لسه مااتباعتش، المباع مرفوض،
    // الرقم مايتكررش في الفاتورة، Esc = من غير رقم وN بتحطه، والأرقام بتتسجل بعد الحفظ (sale_serials) وبتطلع على الإيصال مع الضمان
    {const sp='.sa-pop[data-name="serial"]',picks=()=>page.$$eval(sp+' [data-snpick]',b=>b.map(x=>x.textContent));
    await code('206');await pop('serial');await page.waitForSelector(sp+' [data-snpick]');
    assert.deepEqual(await picks(),['ZX-SN-2','ZX-SN-3'],'الفاضي بس');
    await page.keyboard.type('zx-sn-1');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>/اتباع قبل كده/.test(document.querySelector(s+' .sa-err').textContent),sp);
    if(shots){await page.screenshot({path:path.join(shots,'agza-sales-serial-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-sales-serial-412.png')});await page.setViewportSize({width:1536,height:790});}
    await page.click(sp+' [data-snpick="ZX-SN-2"]');await noPop();await nRows(1);
    assert.equal(await page.textContent('.sa-rows tr:nth-child(1) .sa-sn'),'S/N ZX-SN-2');
    await code('206');await pop('serial');await page.waitForSelector(sp+' [data-snpick]');
    assert.deepEqual(await picks(),['ZX-SN-3'],'رقم السطر الأول مش في القايمة');
    await page.keyboard.type('ZX-SN-2');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>/على سطر تاني/.test(document.querySelector(s+' .sa-err').textContent),sp);
    await page.keyboard.press('Escape');await noPop();await nRows(2);
    assert.match(await page.textContent('.sa-rows tr:nth-child(2) .sa-sn'),/من غير رقم متسلسل \(N\)/);
    await page.keyboard.press('KeyN');await pop('serial');await page.keyboard.type('ZX-NEW-9');await page.keyboard.press('Enter');await noPop();
    assert.equal(await page.textContent('.sa-rows tr:nth-child(2) .sa-sn'),'S/N ZX-NEW-9');
    const ns=db.sales.length;drawerDown=true;   // برنامج الدرج مش شغال: البيعة محفوظة، والشاشة بتقول رسالة فارما فلاي
    await page.keyboard.press('KeyC');await pop('cash');await page.keyboard.press('Enter');await noPop();
    await msgHas(/اتحفظت: فاتورة رقم S-/);
    await msgHas(/اتحفظت: فاتورة رقم S-\d+.* · يوجد مشكلة فى فتح درج النقدية: برنامج الدرج مش شغال على الجهاز ده/);drawerDown=false;
    for(let i=0;i<50&&!db.snSales.length;i++)await page.waitForTimeout(100);
    assert.deepEqual(db.snSales,[{sale_id:ns+1,serials:[{item_id:206,serial:'ZX-SN-2'},{item_id:206,serial:'ZX-NEW-9'}]}],'الأرقام اتسجلت بعد الحفظ');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');const t=f&&f.contentDocument.body.innerText.replace(/\s+/g,' ');return t&&/S\/N ZX-SN-2/.test(t)&&/S\/N ZX-NEW-9/.test(t)&&/الضمان: DEMO: ضمان سنة/.test(t)});
    await page.waitForFunction(()=>document.activeElement.id==='saCode');}

    // فواتير مفتوحة كتير: Ctrl+S على فاتورة فيها حاجة = فاتورة جديدة، وعلى الأخيرة الفاضية = ترجع للأولى (والفاضية بتتشال)
    await code('203');await nRows(1);
    await page.keyboard.press('Control+KeyS');
    await page.waitForFunction(()=>/فاتورة 2 من 2/.test(document.querySelector('.sa-bill').textContent));await nRows(0);
    await page.keyboard.press('Control+KeyS');
    await page.waitForFunction(()=>/فاتورة 1 من 1/.test(document.querySelector('.sa-bill').textContent));await nRows(1);

    // «انهاء» = شباك فارما فلاي: نقــدية، آجـلة، توصيل طلبات، حفظ للإسترجاع، إلغاء العملية، رجوع للبيع. «حفظ للإسترجاع» بالاسم بيشيل الفاتورة من الشاشة
    // وبتتحفظ في الدفتر، وترجع من «خيارات ← تذاكر مبيعات محفوظة» (تحميل)
    await page.click('[data-end]');await pop('end');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="end"] [data-o] span',s=>s.map(x=>x.textContent)),['نقــدية','آجـلة','توصيل طلبات','حفظ للإسترجاع','إلغاء العملية','حفظ مع استلام جزء من الثمن','تبادل اصناف','رجوع للبيع']);
    await page.keyboard.press('Digit3');await pop('hold');
    assert.match(await page.textContent('.sa-pop[data-name="hold"]'),/ادخل اسم لتعريف تذكرة البيع/);
    await page.keyboard.press('Enter');assert.match(await page.textContent('.sa-pop[data-name="hold"] .sa-err'),/ادخل اسم/);
    await page.keyboard.type('زبون الشباك');await page.keyboard.press('Enter');await noPop();
    await nRows(0);await msgHas(/اتحفظت للإسترجاع باسم «زبون الشباك»/);
    assert.equal(db.held.length,1);assert.equal(db.held[0].bill.lines[0].id,203);assert.equal(db.held[0].total,10);
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');
    assert.match(await page.textContent('.sa-pop[data-name="held"] tbody'),/زبون الشباك\s*1\s*10\.00/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-held-1366.png')});
    await page.keyboard.press('Enter');await noPop();
    await nRows(1);await msgHas(/اترجعت التذكرة «زبون الشباك»/);await totalIs('10.00');
    assert.equal(db.held[0].open,false,'التذكرة اتاخدت');
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');
    assert.match(await page.textContent('.sa-pop[data-name="held"]'),/لا توجد اى مبيعات محفوظة/);
    await page.keyboard.press('Escape');await noPop();

    // S = «حفظ للإسترجاع» (المالك 2026-12-24: كان بيفتح النقدي زي C بالظبط): بالاسم، من غير قبض ولا بيعة، وترجع بخصمها ومذكرتها، وC بعدها بيبيعها مرة واحدة
    {const h0=db.held.length,s0=db.sales.length;
      await page.keyboard.press('F2');await pop('disc');await page.fill('.sa-pop[data-name="disc"] [data-am]','1');await page.keyboard.press('Enter');await noPop();await totalIs('9.00');
      await page.keyboard.press('KeyM');await pop('memo');await page.keyboard.type('هيعدّي ياخدها');await page.keyboard.press('Enter');await noPop();
      await page.keyboard.press('KeyS');await pop('hold');assert.equal(await page.locator('.sa-pop[data-name="cash"]').count(),0,'S مابيفتحش النقدي');
      await page.waitForTimeout(60);await page.keyboard.type('زبون الحفظ',{delay:20});await page.keyboard.press('Enter');await noPop();
      await nRows(0);await msgHas(/اتحفظت للإسترجاع باسم «زبون الحفظ».*تذاكر مبيعات محفوظة/);
      assert.equal(db.held.length,h0+1);assert.equal(db.sales.length,s0,'S ماسجّلش بيعة');
      await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');await page.keyboard.press('Enter');await noPop();
      await nRows(1);await totalIs('9.00');
      // اتحفظت تاني: بنفس الاسم من غير كتابة، وS مرتين ورا بعض = مرة، وEnter على طول
      await page.keyboard.press('KeyS');await page.keyboard.press('KeyS');await pop('hold');assert.equal(await page.inputValue('.sa-pop[data-name="hold"] [data-n]'),'زبون الحفظ');
      await page.keyboard.press('Enter');await noPop();await nRows(0);assert.equal(db.held.length,h0+2);assert.equal(db.held[h0+1].bill.note,'هيعدّي ياخدها');
      await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');await page.keyboard.press('Enter');await noPop();await nRows(1);await totalIs('9.00');
      // «خروج» وEsc مابيحفظوش، وF4 = «جزء من الثمن» بنفس الاسم
      await page.keyboard.press('KeyS');await pop('hold');await page.keyboard.press('Escape');await noPop();await nRows(1);assert.equal(db.held.length,h0+2);
      await page.keyboard.press('KeyS');await pop('hold');await page.keyboard.press('F4');await pop('partial');assert.equal(await page.inputValue('.sa-pop[data-name="partial"] [data-n]'),'زبون الحفظ');
      await page.keyboard.press('Escape');await noPop();
      // اسم صنف أوله S اتكتب على مهله: الشباك فتح بأول حرف وباقي الاسم نزل في خانة الاسم: بيسأل، و«نعم» بيدوّر على الصنف والفاتورة مكانها
      db.items.push({...db.items.find(i=>i.id===203),id:290,name_en:'SEFOTAK DEMO VIAL',name_ar:'سيفوتاك تجربة'},{...db.items.find(i=>i.id===203),id:291,name_en:'SEFOTAK DEMO SYP',name_ar:'سيفوتاك شراب'});
      await page.keyboard.press('KeyS');await pop('hold');await page.keyboard.type('efotak',{delay:20});await page.keyboard.press('Enter');await pop('ask');
      await page.keyboard.press('Enter');await pop('search');assert.equal((await page.inputValue('#saQ')).toLowerCase(),'sefotak');await page.keyboard.press('Escape');await noPop();
      await nRows(1);assert.equal(db.held.length,h0+2,'اسم صنف مايبقاش اسم تذكرة');
      await page.keyboard.press('KeyS');await pop('hold');await page.keyboard.type('efotak',{delay:20});await page.keyboard.press('Enter');await pop('ask');
      await page.keyboard.press('KeyN');await noPop();await nRows(0);assert.equal(db.held.length,h0+3);assert.equal(db.held[h0+2].name,'efotak');
      db.items=db.items.filter(i=>i.id<290||i.id>291);
      await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');await page.keyboard.press('Enter');await noPop();await nRows(1);
      assert.equal(db.sales.length,s0,'مفيش بيعة اتسجلت من الحفظ');
      // اسم من حرفين (S + حرف) كمان بيسأل
      db.items.push({...db.items.find(i=>i.id===203),id:290,name_en:'SQ DEMO TAB',name_ar:'اس كيو تجربة'},{...db.items.find(i=>i.id===203),id:291,name_en:'SQ DEMO SYP',name_ar:'اس كيو شراب'});
      await page.keyboard.press('KeyS');await pop('hold');await page.waitForTimeout(300);await page.keyboard.type('q');await page.keyboard.press('Enter');await pop('ask');await page.keyboard.press('Enter');await pop('search');
      assert.equal((await page.inputValue('#saQ')).toLowerCase(),'sq');await page.keyboard.press('Escape');await noPop();await nRows(1);db.items=db.items.filter(i=>i.id<290||i.id>291);
      // علبة اتمررت على الاسكانر وشباك مفتوح: مابتبقاش اسم التذكرة ولا مبلغ مدفوع ولا «نعم»، والمكتوب قبلها يرجع زي ما كان
      const scan=code=>page.evaluate(async c=>{for(const ch of c){const el=document.activeElement,o={key:ch,code:'Digit'+ch,bubbles:true,cancelable:true};
        if(el.dispatchEvent(new KeyboardEvent('keydown',o))&&'value' in el&&el.type!=='button'){el.value+=ch;el.dispatchEvent(new Event('input',{bubbles:true}))}await new Promise(r=>setTimeout(r,4))}
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}))},code);
      const h1=db.held.length;
      await page.keyboard.press('KeyS');await pop('hold');await page.fill('.sa-pop[data-name="hold"] [data-n]','زبون');await scan('6221234567890');
      assert.match(await page.textContent('.sa-pop[data-name="hold"] .sa-err'),/ده باركود/);assert.equal(await page.inputValue('.sa-pop[data-name="hold"] [data-n]'),'زبون');assert.equal(db.held.length,h1);
      await page.keyboard.press('Escape');await noPop();
      await page.keyboard.press('KeyC');await pop('cash');const was=await page.inputValue('.sa-pop[data-name="cash"] [data-paid]');await page.focus('.sa-pop[data-name="cash"] [data-paid]');await scan('6221234567890');
      assert.equal(await page.locator('.sa-pop[data-name="cash"]').count(),1);assert.equal(await page.inputValue('.sa-pop[data-name="cash"] [data-paid]'),was);assert.equal(db.sales.length,s0,'الاسكانر ماسجّلش بيعة');
      await page.keyboard.press('Escape');await noPop();await nRows(1);
      // الرد ضاع والتذكرة اتحفظت: المحاولة التانية نفس التذكرة، ولو خرج وباعها نقدي التذكرة بتتشال، والتحميل كذلك بيرجّعها
      await page.keyboard.press('KeyS');await pop('hold');await page.fill('.sa-pop[data-name="hold"] [data-n]','رد ضايع');db.lose=1;await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="hold"] .sa-err').textContent);assert.equal(db.held.length,h1+1);
      await page.keyboard.press('Enter');await noPop();await nRows(0);assert.equal(db.held.length,h1+1,'مرة واحدة');
      await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');db.lose=1;await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="held"] .sa-err').textContent);await page.keyboard.press('Enter');await noPop();await nRows(1);
      await page.keyboard.press('KeyS');await pop('hold');db.lose=1;await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="hold"] .sa-err').textContent);
      assert.equal(db.held.filter(h=>h.open).length,1);await page.keyboard.press('Escape');await noPop();await nRows(1);
      await page.keyboard.press('KeyC');await pop('cash');await page.keyboard.press('Enter');await noPop();await nRows(0);assert.equal(db.sales.length,s0+1);
      for(let i=0;i<40&&db.held.some(h=>h.open);i++)await page.waitForTimeout(50);assert.equal(db.held.filter(h=>h.open).length,0,'اتباعت: مابتفضلش في المحفوظة');
      // نرجّعها زي ما كانت لباقي الاختبار
      db.sales.length=s0;db.held.at(-1).open=true;await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit2');await pop('held');await page.keyboard.press('Enter');await noPop();await nRows(1);
      await page.keyboard.press('F2');await pop('disc');await page.fill('.sa-pop[data-name="disc"] [data-am]','0');await page.keyboard.press('Enter');await noPop();await totalIs('10.00')}

    // كل فاتورة شباك (طلبه 2026-12-08: «شاشات البيع اخرهم 3 والمرتجع اخرها 2»): اللي مش شغالة شباك للعرض بس جنبها، ودوسة عليه تخليه هو الشغال
    const bills=()=>page.textContent('.sa-bill');
    const billIs=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-bill').textContent),re.source);
    const others=()=>MODERN?page.locator('.md-bill:not(.add):not(.on)').count():page.locator('.sa-g').count();   // «عصري»: الفواتير التانية زراير فوق بدل شبابيك ورا
    const ghosts=()=>MODERN?page.$$eval('.md-bill:not(.add):not(.on)',b=>b.map(x=>{const n=Number(x.dataset.bill)+1;return 'sale'+n+':تسجيل مبيعات · فاتورة '+n})):page.$$eval('.sa-g',g=>g.map(x=>x.dataset.k+(Number(x.dataset.b)+1)+':'+x.querySelector('.ag-win-bar b').textContent));
    const dragBar=async(sel,dx,dy,mid)=>{const b=await page.locator(sel).first().boundingBox();const x=mid?b.x+b.width/2:b.x+12,y=b.y+b.height/2;   // الشمال = الجزء الباين من الشباك اللي ورا
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y+dy/2);await page.mouse.move(x+dx,y+dy);await page.mouse.up()};
    await page.keyboard.press('Control+KeyS');await billIs(/فاتورة 2 من 2/);
    assert.equal(await others(),1,'الفاتورة 1 فيها صنف: بقت شباك لوحدها');
    // رسالة الغلط بتتشال أول ما الصنف الصح ينزل
    await code('99999');await msgHas(/مفيش صنف بالكود 99999/);
    await code('203');await nRows(1);await page.waitForFunction(()=>!/مفيش صنف/.test(document.querySelector('.sa-msg').textContent));
    if(!MODERN)assert.equal(await page.textContent('.ag-win-bar b'),'تسجيل مبيعات · فاتورة 2');
    await page.keyboard.press('Control+KeyS');await billIs(/فاتورة 3 من 3/);
    await code('203');await nRows(1);
    assert.deepEqual(await ghosts(),['sale1:تسجيل مبيعات · فاتورة 1','sale2:تسجيل مبيعات · فاتورة 2']);
    if(!MODERN)assert.match(await page.textContent('.sa-g[data-b="0"] .sa-total strong'),/^10\.00$/);
    // التلاتة مليانين: Ctrl+S بيلف عليهم (طلبه 2026-12-23، كان بيقف على التالتة)، وكل فاتورة بأصنافها؛ «أقصى عدد» لما يطلب فاتورة جديدة بس (Alt+N)
    for(const n of [1,2,3,1,2,3]){await page.keyboard.press('Control+KeyS');await billIs(new RegExp('فاتورة '+n+' من 3'));await nRows(1);
      assert.deepEqual((await ghosts()).map(x=>x.split(':')[0]).sort(),['sale1','sale2','sale3'].filter(x=>x!=='sale'+n))}
    // والدوسة بالماوس على فاتورة تانية بترجّعلها (2026-12-24: كانت بطلت واختبار الشكل ده ماكانش بيشوفها)
    await page.evaluate(m=>document.querySelector(m?'.md-bill[data-bill="0"]':'.sa-g[data-b="0"]').click(),MODERN);await billIs(/فاتورة 1 من 3/);await nRows(1);
    for(const n of [2,3]){await page.keyboard.press('Control+KeyS');await billIs(new RegExp('فاتورة '+n+' من 3'))}
    // حرف أمر ولا أول اسم صنف (طلبه 2026-12-23): وفي الفاتورة أصناف، الاسم اللي أوله C R H S M K بيتكتب ومابيفتحش شباك، ولا بيحفظ حاجة
    {const n0=db.sales.length;
      for(const [w,d] of [['cefax',0],['cefax',280],['cat',280],['sera',0],['rivo',0],['hibio',0],['mobic',0],['ketofan',0]]){
        await page.keyboard.type(w,{delay:d});await page.waitForFunction(w=>!document.querySelector('.sa-pop')&&document.querySelector('#saCode').value===w,w);
        await page.keyboard.press('Enter');await pop('search');assert.equal(await page.inputValue('#saQ'),w);
        await page.keyboard.press('Escape');await noPop();await nRows(1)}
      // حرف X كبير = Shift+X «إلغاء العملية»: لوحده بيسأل، وبعده حروف = اسم صنف (Xithrone)
      await page.keyboard.press('Shift+KeyX');await page.keyboard.type('ithrone');await page.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.querySelector('#saCode').value==='Xithrone');
      await page.keyboard.press('Enter');await pop('search');await page.keyboard.press('Escape');await noPop();await nRows(1);
      await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyN');await noPop();await nRows(1);
      assert.equal(db.sales.length,n0,'كتابة اسم صنف ماسجّلتش بيعة');
      // والحرف لوحده بيفتح شباكه، ومرتين ورا بعض، ومعاه المبلغ على طول
      for(const [k,name] of [['KeyC','cash'],['KeyR','credit'],['KeyM','memo']]){await page.keyboard.press(k);await pop(name);await page.keyboard.press('Escape');await noPop()}
      await page.keyboard.press('KeyC');await page.keyboard.press('KeyC');await pop('cash');await page.keyboard.press('Escape');await noPop();
      // جوه النقدي S = «زوّد 1»
      const v=()=>page.textContent('.sa-pop[data-name="cash"] [data-v]');
      await page.keyboard.press('KeyC');await pop('cash');assert.equal(await v(),'10.00');
      await page.waitForTimeout(800);await page.keyboard.press('KeyS');assert.equal(await v(),'11.00');await page.keyboard.press('Escape');await noPop();
      // حروف متأخرة بعد C مش اسم صنف: الشباك بيفضل مفتوح
      await page.keyboard.press('KeyC');await pop('cash');await page.waitForTimeout(1600);await page.keyboard.type('hij');await page.waitForTimeout(60);await pop('cash');await page.keyboard.press('Escape');await noPop();
      await page.keyboard.press('KeyC');await page.waitForTimeout(80);await page.keyboard.type('50');await pop('cash');
      await page.waitForFunction(()=>document.querySelector('.sa-pop [data-paid]').value==='50');await page.keyboard.press('Escape');await noPop();
      await page.keyboard.press('KeyC');await page.keyboard.press('Escape');await page.waitForTimeout(350);assert.equal(await page.locator('.sa-pop').count(),0,'Esc قبل ما الشباك يفتح بيلغيه');
      // الآجل: الاسم اتكتب في خانة الكود، وEnter قبل ما البحث يرد: العميل الوحيد بالاسم ده بيتختار
      await page.keyboard.press('KeyR');await pop('credit');await page.keyboard.type('عميلة');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-code]').value==='55');
      assert.equal(await page.inputValue('.sa-pop[data-name="credit"] [data-name]'),'عميلة تانية');await page.keyboard.press('Escape');await noPop();await nRows(1)}
    await page.keyboard.press('Alt+KeyN');await msgHas(/أقصى عدد فواتير مبيعات مفتوحة 3/);
    assert.match(await bills(),/فاتورة 3 من 3/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-wins-1366.png')});
    // كل الشبابيك بنفس حجم الشاشة الأساسية ومكانها (طلبه 2026-12-15: «حجمها بيصغر. لا، انا عايزها حجمها تبقى نفس الحجم»)، والتانيين وراها
    const rect=s=>page.$eval(s,x=>{const r=x.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]});
    if(!MODERN)assert.deepEqual(await rect('.sa-g[data-b="0"]'),await rect('.ag-win'),'نفس الحجم والمكان');
    // PgDn: الفاتورة اللي بعدها (بعد 3 = 1) بقت هي الشغالة، و3 بقت ورا
    await page.keyboard.press('PageDown');await billIs(/فاتورة 1 من 3/);
    assert.deepEqual((await ghosts()).map(x=>x.split(':')[0]).sort(),['sale2','sale3']);
    // سحب الشباك الشغال من عنوانه: بيتحرك ومكانه بيتفتكر، والسحب مش دوسة؛ اللي وراه بيبان ودوسة عليه تخليه هو الشغال
    if(!MODERN){await dragBar('.ag-win > .ag-win-bar',-200,150,true);
    assert.match(await bills(),/فاتورة 1 من 3/,'السحب ماغيّرش الفاتورة الشغالة');
    assert.equal(await page.$eval('.ag-win',g=>g.style.getPropertyValue('--dx')),'-200px');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('agza.winpos'))['bill-sale0']),[-200,150]);}
    // المرتجع: 2 بالكتير، وشباك المبيعات بفواتيره التلاتة بيفضل مفتوح وراه (2026-12-21: كل نوع شباكه لوحده)
    await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h').textContent==='مرتجعات');
    assert.equal(await others(),0,'المرتجع لوحده');if(!MODERN){assert.equal(await raw.locator('.ag-slot:not(.on) .sa-g[data-k="sale"]').count(),2,'والبيع وراه بفواتيره');
    assert.equal(await raw.$eval('.ag-win[data-kind="sales"]',g=>g.style.getPropertyValue('--dx')),'-200px','ومكان فاتورة 1 زي ما سابه');}
    await code('201');await pop('retx');await page.keyboard.press('Enter');await noPop();await nRows(1);
    await page.keyboard.press('Control+KeyR');await billIs(/مرتجع 2 من 2/);
    // صلاحية المرتجع من غير شرطة، زي المشتريات
    await code('201');await pop('retx');await page.keyboard.type('0927');await page.keyboard.press('Enter');await noPop();await nRows(1);
    assert.ok((await rows())[0].includes('09/2027'),'0927 = 09/2027');
    for(const n of [1,2]){await page.keyboard.press('Control+KeyR');await billIs(new RegExp('مرتجع '+n+' من 2'));await nRows(1)}   // والمرتجع زيه: بيلف على الاتنين
    await page.keyboard.press('Alt+KeyR');await msgHas(/أقصى عدد مرتجعات مفتوحة 2/);
    assert.equal(await others(),1);
    if(!MODERN)assert.equal(await page.textContent('.ag-win-bar b'),'تسجيل مرتجعات · مرتجع 2');
    if(shots)await page.screenshot({path:path.join(shots,'agza-returns-wins-1366.png')});
    // Shift+X وفيه مرتجع تاني: شباك ده بيتقفل والتاني بيبقى الشغال
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();
    await billIs(/مرتجع 1 من 1/);await nRows(1);
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    // نرجع للبيع ونلغي فاتورتين: تفضل واحدة (والشبابيك بتختفي)
    await page.keyboard.press('Control+KeyS');await page.waitForFunction(()=>document.querySelector('.sa-h').textContent==='مبيعات');
    await billIs(/فاتورة 1 من 3/);
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await billIs(/فاتورة 1 من 2/);
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await billIs(/فاتورة 1 من 1/);
    await nRows(1);assert.equal(await others(),0);
    assert.equal(await page.locator('.ag-slot.on.ag-multi').count(),0);
    // «مبيعات جديدة» Alt+N و«مرتجعات» Alt+R (زي زراير فارما فلاي): فاتورة فاضية، وفاتورة فاضية مفتوحة بيروح لها بدل ما يفتح زيادة
    if(!MODERN)assert.match(await page.textContent('.sa-btns'),/^انهاء\s*خيارات\s*استخدام الأدوية\s*Ctrl\+L$/,'من غير «مبيعات جديدة» و«مرتجعات» (الاختصار Alt+N / Alt+R كفاية)');
    await page.keyboard.press('Alt+KeyN');await billIs(/فاتورة 2 من 2/);await nRows(0);
    await page.keyboard.press('Alt+KeyN');await billIs(/فاتورة 2 من 2/);
    assert.equal(await page.$('.ag-win [data-new]'),null,'زراير «مبيعات جديدة» و«مرتجعات» اتشالت من الفاتورة: الاختصار كفاية');
    await page.keyboard.press('Alt+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h').textContent==='مرتجعات');
    await billIs(/مرتجع 1 من 1/);await nRows(0);
    await page.keyboard.press('Alt+KeyN');await page.waitForFunction(()=>document.querySelector('.sa-h').textContent==='مبيعات');
    await billIs(/فاتورة 2 من 2/);await nRows(0);
    await page.keyboard.press('Control+KeyS');await billIs(/فاتورة 1 من 1/);await nRows(1);
    // الشباك نفسه بيتسحب من عنوانه، ومكانه بيتفتكر لما يتقفل ويتفتح، ودبل كليك على العنوان بيرجّعه
    if(!MODERN){await dragBar('.ag-win > .ag-win-bar',-150,40,true);   // من النص: الـ × على الشمال
    assert.equal(await page.$eval('.ag-win',w=>w.style.getPropertyValue('--dx')),'-150px');
    await page.keyboard.press('Escape');await raw.waitForSelector('.ag-win[data-kind="sales"]',{state:'detached'});
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    assert.equal(await page.$eval('.ag-win',w=>w.style.getPropertyValue('--dx')),'-150px','نفس المكان');
    await page.dblclick('.ag-win > .ag-win-bar b');
    assert.equal(await page.$eval('.ag-win',w=>w.style.getPropertyValue('--dx')),'0px');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('agza.winpos')).sales),undefined);}
    // الفاتورة المفتوحة بتفضل بعد ما الصفحة تتقفل، وسعرها بيتحدّث من الدفتر لو اتغيّر
    db.items.find(i=>i.id===203).price=11;
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await nRows(1);await totalIs('11.00');await msgHas(/اتحدّثت من الدفتر/);

    // Shift+X يلغي العملية بعد «نعم»، وEsc يفضّي خانة الكود
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    // الباركود المربع GS1 اللي على العلبة (01 + GTIN-14 + 17 + الصلاحية + 10 التشغيلة): الصنف بالباركود الدولي والصلاحية من الملصق نفسه
    const gs1=(yymmdd)=>'0106220000000204'+'17'+yymmdd+'10LOT7';
    await code(gs1('270331'));await msgHas(/هيتباع بالصلاحية المطبوعة على الملصق: 03\/2027/);await nRows(1);
    assert.equal(await page.$('.sa-pop[data-name="exp"]'),null,'من غير «اختار الصلاحية»');
    r=await rows();assert.deepEqual([r[0][1],r[0][7]],['201','03/2027']);
    // صلاحية الملصق أبعد وفيه أقرب عليها رصيد: الجدول الأصفر، وY يكمّل بتاريخ الملصق
    await code(gs1('280131'));await pop('early');await page.keyboard.press('KeyY');await noPop();await nRows(2);
    await tasksN(2);assert.equal(db.tasks[1].kind,'early','صلاحية الملصق الأبعد: «Expiry logic error»');
    r=await rows();assert.equal(r[1][7],'01/2028');
    // صلاحية مش في الدفتر: «تاريخ الصلاحية المدخل غير مسجل بالنظام»، و«لا» = السطر بيطلع
    await code(gs1('300600'));await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/تاريخ الصلاحية المدخل \(06\/2030\) غير مسجل بالنظام/);
    await page.keyboard.press('KeyN');await noPop();await nRows(2);
    await tasksN(2);   // «لا» مابيكتبش
    // «نعم»: «Non registered ExpiryDate» بالشهر اللي على الملصق، وبعدها الاختيار من الموجود
    await code(gs1('300600'));await pop('ask');await page.keyboard.press('KeyY');await pop('exp');await page.keyboard.press('Escape');await noPop();await nRows(3);
    await tasksN(3);assert.deepEqual([db.tasks[2].item_id,db.tasks[2].kind,db.tasks[2].month],[201,'unreg','2030-06']);
    // ملصق العلبة (2027-01-01): 1 + كود الصنف (5) + شهر الصلاحية وسنتها. الصنف بصلاحيته، بالرقم المتسجل (100202) أو بالكود نفسه
    await code('1002010327');await msgHas(/هيتباع بالصلاحية المطبوعة على الملصق: 03\/2027/);await noPop();await nRows(4);
    r=await rows();assert.deepEqual([r[3][1],r[3][7]],['201','03/2027'],'ملصق العلبة');
    await page.keyboard.press('Minus');await pop('remove');await page.keyboard.type('4');await page.keyboard.press('Enter');await noPop();await nRows(3);
    // رقم من 10 شكله ملصق بس متسجل باركود لصنف تاني: الصنف ده، ومن غير صلاحية الملصق
    db.bars['1002010327']=203;await code('1002010327');await noPop();await nRows(4);r=await rows();assert.deepEqual([r[3][1],r[3][7]==='03/2027'],['203',false],'الباركود المتسجل قبل الملصق');delete db.bars['1002010327'];
    await page.keyboard.press('Minus');await pop('remove');await page.keyboard.type('4');await page.keyboard.press('Enter');await noPop();await nRows(3);
    {const n=db.bars['100202'];db.bars['100202']=203;await code('1002020000');await nRows(4);r=await rows();assert.equal(r[3][1],'203','الرقم المتسجل للصنف قبل الكود (صنف كوده اتغيّر)');db.bars['100202']=n;
      await page.keyboard.press('Minus');await pop('remove');await page.keyboard.type('4');await page.keyboard.press('Enter');await noPop();await nRows(3);}
    // «ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm/yyyy» في «اختار الصلاحية»: الرقم بيروح للخانة، والمكتوب بيمشي زي صلاحية الملصق
    await code('201');await pop('exp');
    assert.match(await page.textContent('.sa-pop[data-name="exp"] .sa-xtype'),/ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm\/yyyy/);
    await page.keyboard.type('13/27');assert.equal(await page.inputValue('.sa-pop[data-name="exp"] [data-xt]'),'13/27','الأرقام راحت للخانة');
    await page.keyboard.press('Enter');assert.equal(await page.textContent('.sa-pop[data-name="exp"] .sa-err'),'اكتب الصلاحية زي 03/2028');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-typed-expiry-1366.png')});
    await page.fill('.sa-pop[data-name="exp"] [data-xt]','0327');await page.keyboard.press('Enter');
    await msgHas(/هيتباع بالصلاحية المطبوعة على الملصق: 03\/2027/);await noPop();await nRows(4);
    r=await rows();assert.equal(r[3][7],'03/2027','الصلاحية المكتوبة اتاخدت');
    // مش مسجلة (أرقام عربي): «غير مسجل بالنظام»، و«لا» بترجع للاختيار والسطر فاضل
    await code('201');await pop('exp');await page.fill('.sa-pop[data-name="exp"] [data-xt]','٠٦/٢٠٣٠');await page.keyboard.press('Enter');
    await pop('ask');assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/تاريخ الصلاحية المدخل \(06\/2030\) غير مسجل بالنظام/);
    await page.keyboard.press('KeyN');await pop('exp');await page.keyboard.press('Escape');await noPop();await nRows(5);
    await tasksN(3);   // «لا» مابيكتبش مهمة
    // «حذف صنف» (−): رقم الصف و1 جاهز، وEnter = «موافق» من غير الماوس (طلبه 2026-12-14)
    await page.keyboard.press('Minus');await pop('remove');
    assert.equal(await page.inputValue('.sa-pop[data-name="remove"] [data-n]'),'1');assert.equal(await page.textContent('.sa-pop[data-name="remove"] [data-ok]'),'موافق (Enter)');
    await page.keyboard.type('5');await page.keyboard.press('Enter');await noPop();await nRows(4);
    // «إلغاء العملية» (Shift+X): «نعم» عليها المؤشر، وEnter = نعم (طلبه 2026-12-14: «يجي متحفز اوتوماتيك على نعم»)
    await page.keyboard.press('Shift+KeyX');await pop('ask');assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'«نعم» عليها المؤشر');
    await page.keyboard.press('Enter');await noPop();await nRows(0);    await page.keyboard.type('20');await page.keyboard.press('Escape');
    assert.equal(await page.inputValue('#saCode'),'');assert.ok(await page.$('#saCode'),'الشاشة لسه مفتوحة');

    // البحث بالاسم: النقطة بتفضل («2.5» مش «25»)، والقوس بيفصل الكلام مش بيلزقه
    await code('demo(2.5)');await pop('search');
    await page.waitForFunction(()=>/مفيش صنف بالاسم ده/.test(document.querySelector('.sa-count').textContent));
    assert.ok(db.calls.map(decodeURIComponent).some(c=>c.includes('name_en.ilike.demo*')&&c.includes('name_en.ilike.*2.5*')),'كلمتين، والنقطة زي ما هي');
    await page.keyboard.press('Escape');await noPop();await page.fill('#saCode','');

    // Ctrl+R: «تسجيل مرتجعات»: بيسأل عن الصلاحية المطبوعة على العلبة mm/yyyy زي فارما فلاي، ومرتجع نقدي بسعر الصنف
    await page.keyboard.press('Control+KeyR');
    await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مرتجعات');
    assert.match(await page.textContent('.ag-win-bar b'),/تسجيل مرتجعات/);
    await code('201');await pop('retx');
    assert.match(await page.textContent('.sa-pop[data-name="retx"]'),/ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm\/yyyy/);
    assert.equal(await page.inputValue('[data-rx]'),'03/2027','جاهز فيه الأقرب اللي عليه رصيد');
    assert.equal(await page.evaluate(()=>document.activeElement.selectionEnd-document.activeElement.selectionStart),7,'ومتعلّم: الكتابة بتبدّله');
    assert.deepEqual(await page.$$eval('.sa-chips [data-m]',b=>b.map(x=>x.textContent)),['05/2029','01/2028','03/2027'],'الصلاحيات المعروفة للصنف بدوسة');
    await page.keyboard.type('13/2028');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اكتب الصلاحية زي 03\/2028/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await page.fill('[data-rx]','7/28');await page.keyboard.press('Enter');await noPop();await nRows(1);
    assert.equal(await page.textContent('.sa-rows tr td [data-x]'),'07/2028','الصلاحية المطبوعة في عمودها');
    // Esc على صنف جديد = السطر بيطلع (المرتجع محتاج الصلاحية)
    await code('201');await pop('retx');await page.keyboard.press('Escape');await noPop();await nRows(1);
    await msgHas(/المرتجع محتاج تاريخ الصلاحية المطبوع على العلبة/);
    // دوسة على الصلاحية = تغييرها (الصلاحية اللي اتكتبت جاهزة)
    await page.click('.sa-rows tr td [data-x]');await pop('retx');assert.equal(await page.inputValue('[data-rx]'),'07/2028');
    await page.click('.sa-chips [data-m="2028-01"]');await noPop();
    assert.equal(await page.textContent('.sa-rows tr td [data-x]'),'01/2028','اتغيّرت بدوسة على صلاحية معروفة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-return-expiry-1366.png')});
    // «مذكرة» (M) على المرتجع زي البيع: بتتبعت مع الحفظ
    await page.keyboard.press('KeyM');await pop('memo');await page.keyboard.type('مرتجع تجربة');await page.keyboard.press('Enter');await noPop();
    // F2 على المرتجع زي فارما فلاي: خانتين الخصم من غير أزرار «زوّد»، والسالب لأ
    await page.keyboard.press('F2');await pop('disc');assert.equal(await page.$('.sa-pop[data-name="disc"] .sa-quick'),null,'مفيش أزرار سريعة على المرتجع');
    await page.fill('.sa-pop[data-name="disc"] [data-am]','-1');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/الخصم على المرتجع مايبقاش بالسالب/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await page.fill('.sa-pop[data-name="disc"] [data-am]','2.5');assert.equal(await page.textContent('.sa-pop[data-name="disc"] [data-v]'),'27.50');
    await page.keyboard.press('Enter');await noPop();
    assert.equal(await page.textContent('.sa-total strong'),'27.50','إجمالي المرتجع بعد الخصم');
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'27.50');assert.equal(await page.$('[data-paid]'),null);
    assert.ok(await page.$('.sa-pop[data-name="cash"] [data-extra]'),'«[F2] Extra» في المرتجع النقدي');
    await page.keyboard.press('Enter');await noPop();
    await msgHas(/اتحفظ: مرتجع رقم SR-1 · الإجمالي 27\.50/);
    assert.equal(db.returns[0].discount,2.5,'الخصم اتبعت مع المرتجع');
    assert.deepEqual(db.returns[0].lines,[{item_id:201,packs:1,units:0,expiry:'2028-01',vat:0}],'الصلاحية المطبوعة بتتبعت مع السطر');assert.equal(db.returns[0].refund,'cash');
    assert.equal(db.returns[0].note,'مرتجع تجربة','مذكرة المرتجع اتبعتت');
    await code('203');await pop('retx');await page.keyboard.press('Enter');await noPop();await nRows(1);
    await page.keyboard.press('KeyR');await pop('credit');
    assert.ok(await page.$('.sa-pop[data-name="credit"] [data-pc]'),'خانتين الخصم في المرتجع الآجل');assert.equal(await page.$('.sa-pop[data-name="credit"] [data-note]'),null);
    await page.keyboard.type('55');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميلة تانية');
    assert.equal(await page.inputValue('.sa-pop[data-name="credit"] [data-pc]'),'5');assert.equal(await page.textContent('.sa-pop[data-name="credit"] [data-v]'),'10.45');
    assert.equal(await page.textContent('.sa-pop[data-name="credit"] [data-cdisc]'),'5%');
    if(shots)await page.screenshot({path:path.join(shots,'agza-return-credit-disc-1366.png')});
    await page.keyboard.press('Enter');await noPop();
    await msgHas(/اتحفظ: مرتجع رقم SR-2 · الإجمالي 10\.45/);
    assert.deepEqual([db.returns[1].refund,db.returns[1].customer_id,db.returns[1].discount],['credit',8,0.55],'المرتجع الآجل بخصم الكارت');
    assert.equal(db.returns[1].paid_out,undefined,'من غير «المدفوع للعميل» مفيش سند');
    // «المدفوع للعميل» في «مرتجع آجل» (طلبه 2026-12-15، زي فارما فلاي): المرتجع على حسابه، واللي اتدفع له بيطلع من الدرج بسند RF
    {const d0=drawerOpens.length;
    await code('203');await pop('retx');await page.keyboard.press('Enter');await noPop();await nRows(1);
    await page.keyboard.press('KeyR');await pop('credit');
    assert.equal(await page.$eval('.sa-pop[data-name="credit"] [data-paid]',e=>e.closest('label').querySelector('span').textContent),'المدفوع للعميل');
    await page.keyboard.type('55');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميلة تانية');
    await page.fill('.sa-pop[data-name="credit"] [data-paid]','5');
    // حسابها 0، والمرتجع 10.45 على حسابها، ودفعنالها 5 = ليها 5.45
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-after]').textContent==='5.45');
    assert.equal(await page.textContent('.sa-pop[data-name="credit"] [data-aw]'),'ليه');
    assert.equal(await page.textContent('.sa-pop[data-name="credit"] [data-given]'),'5.00');
    if(shots)await page.screenshot({path:path.join(shots,'agza-return-credit-payout-1366.png')});
    await page.click('.sa-pop[data-name="credit"] [data-ok]');await noPop();
    await msgHas(/اتحفظ: مرتجع رقم SR-3 · الإجمالي 10\.45.* · المدفوع للعميل 5\.00 \(RF-3\)/);
    assert.deepEqual([db.returns[2].refund,db.returns[2].customer_id,db.returns[2].paid_out],['credit',8,5],'المدفوع للعميل اتبعت مع المرتجع');
    for(let i=0;i<30&&drawerOpens.length===d0;i++)await page.waitForTimeout(100);
    assert.equal(drawerOpens.length,d0+1,'المدفوع للعميل بيفتح الدرج');}

    // الموبايل (412): نفس الشاشة، مفيش حاجة طالعة برا العرض
    // والعرض اتغيّر في نص كتابة الكود: اللي اتكتب بيفضل، والكود كله هو اللي بينزل
    await page.keyboard.type('20');await page.setViewportSize({width:412,height:860});await page.waitForTimeout(150);assert.equal(await page.inputValue('#saCode'),'20','الكود فضل بعد ما العرض اتغيّر');
    // شباك الصلاحية المطبوعة على الموبايل: جوه العرض
    await code('1');await pop('retx');
    assert.ok(await page.$eval('.sa-pop[data-name="retx"]',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=412}),'شباك الصلاحية جوه 412');
    if(shots)await page.screenshot({path:path.join(shots,'agza-return-expiry-412.png')});
    await page.keyboard.press('Escape');await noPop();await nRows(0);
    await code('203');await pop('retx');await page.keyboard.press('Enter');await noPop();await nRows(1);
    await page.keyboard.press('KeyR');await pop('credit');await page.keyboard.type('55');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-cdisc]').textContent==='5%');
    assert.ok(await page.$eval('.sa-pop[data-name="credit"]',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=412}),'شباك المرتجع الآجل جوه 412');
    if(shots)await page.screenshot({path:path.join(shots,'agza-return-credit-disc-412.png')});
    await page.keyboard.press('Escape');await noPop();
    await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0);
    await page.keyboard.press('Control+KeyS');
    await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مبيعات');
    await code('203');await nRows(1);
    await dragBar('.ag-win > .ag-win-bar',-100,60,true);
    assert.equal(await page.$eval('.ag-win',w=>w.style.getPropertyValue('--dx')),'','الموبايل: الشباك ثابت')
    const wide=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(wide<=1,'مفيش سكرول بالعرض: '+wide);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-412.png'),fullPage:true});
    // شباك الآجل بخصم الكارت على الموبايل: جوه العرض
    await page.keyboard.press('KeyR');await pop('credit');
    await page.keyboard.type('55');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-cdisc]').textContent==='5%');
    assert.ok(await page.$eval('.sa-pop[data-name="credit"]',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=412}),'شباك الآجل جوه 412');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sale-credit-carddisc-412.png')});
    await page.keyboard.press('Escape');await noPop();
    // كارت / محفظة على الموبايل (فارما فلاي «كروت ائتمان» بالقيمة والرقم): F3 بيفتحها، والنقدي = الباقي من القيمة، والرقم بيتبعت للدفتر
    {const t=Number(await total());
    await page.keyboard.press('KeyC');await pop('cash');
    assert.equal(await page.isHidden('.sa-split'),true);
    await page.keyboard.press('F3');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-pm')),'card');
    assert.equal(await page.textContent('.sa-paidf span'),'المدفوع نقدا');
    await page.keyboard.type('6');
    assert.equal(await page.inputValue('[data-paid]'),(t-6).toFixed(2),'النقدي = الباقي');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-pref')),'card');
    await page.keyboard.type('4321');
    await page.fill('[data-pm="wallet"]','50');
    await page.click('.sa-pop[data-name="cash"] [data-ok]');
    assert.match(await page.textContent('.sa-pop[data-name="cash"] .sa-err'),/الكارت \/ المحفظة أكتر من قيمة المبيعات/);
    await page.fill('[data-pm="wallet"]','');
    assert.equal(await page.inputValue('[data-paid]'),(t-6).toFixed(2));
    assert.ok(await page.$eval('.sa-pop[data-name="cash"]',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=412}),'شباك النقدي بالكارت جوه 412');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sales-card-412.png')});
    await page.focus('[data-paid]');await page.keyboard.type(String(t-5));
    assert.equal(await page.textContent('[data-rest]'),'1.00');
    await page.keyboard.press('Enter');await noPop();
    await msgHas(/فيزا 6\.00 · الباقي للعميل 1\.00/);
    assert.deepEqual(db.sales.at(-1).payments,[{method:'cash',amount:t-6},{method:'card',amount:6,ref:'4321'}]);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/فيزا\s*6\.00|6\.00\s*فيزا/.test(f.contentDocument.body.innerText)});}

    // كاشير بصلاحيات برنامج المستخدمين (جهاز تاني): رسايل فارما فلاي، و«Select / Cancel» في شباك الصلاحية، والبدايل بـ Alt+B
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx2.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const pg2=front(await ctx2.newPage());pg2.on('pageerror',e=>errs.push(e.message));
    const pop2=name=>pg2.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop2=()=>pg2.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const msg2=re=>pg2.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const code2=async c=>{await pg2.keyboard.type(c);await pg2.keyboard.press('Enter')};
    const rows2=()=>pg2.$$eval('.sa-rows tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    await pg2.goto(base+'agza.html');await pg2.waitForSelector('#login:not(.hidden)');
    await pg2.fill('#loginUser','demo.cashier');await pg2.fill('#loginPass','test-pass-2');await pg2.click('#loginForm button[type=submit]');
    await pg2.waitForSelector('#app:not(.hidden)');
    await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    // صنف مالوش رصيد واللي بيبيع مش مسموحله: السطر مابينزلش
    await code2('202');await msg2(/غير مسموح لك ببيع صنف بكمية اكثر من المسجلة/);
    assert.equal((await rows2()).length,0);assert.equal(await pg2.$('.sa-pop'),null);
    // «اختيار تاريخ الصلاحية» فيه «Select» و«Cancel»: Cancel = الأقرب (الدفتر بيختار)
    await code2('201');await pop2('exp');
    assert.deepEqual(await pg2.$$eval('.sa-pop[data-name="exp"] .sa-acts button',b=>b.map(x=>x.textContent)),['اختيار (Enter)','الأقرب (Esc)']);
    await pg2.click('.sa-pop[data-name="exp"] [data-nearest]');await noPop2();
    assert.equal((await rows2())[0][7],'الأقرب');
    // البدايل: «بدايل (1)» في مربع الصنف، وAlt+B يفتح الشباك («اتأكد من التركيز»، «القرار للصيدلي»)، وEnter ينزّل البديل مكان السطر بكميته
    await pg2.waitForSelector('.sa-info [data-subs]');assert.match(await pg2.textContent('.sa-info [data-subs]'),/بدايل \(14\)/);
    await pg2.keyboard.press('Alt+KeyB');await pop2('subs');
    assert.match(await pg2.textContent('.sa-pop[data-name="subs"]'),/اتأكد من التركيز/);
    assert.equal((await pg2.textContent('.sa-pop[data-name="subs"] .sa-foot')).trim(),'خروج','من غير جمل شرح');
    // 2026-12-14 طلبه: «باجي انزل بالسهم في الاصناف البدائل … ما بينزلش ويبين لي الحاجات اللي تحت»: السطر المختار بيفضل باين جوه القايمة
    const subSeen=()=>pg2.$eval('.sa-pop[data-name="subs"]',w=>{const l=w.querySelector('.sa-subs'),on=w.querySelector('tbody tr.on'),h=w.querySelector('thead').getBoundingClientRect(),a=l.getBoundingClientRect(),r=on.getBoundingClientRect();
      return {i:Number(on.getAttribute('data-k')),seen:r.top>=h.bottom-1&&r.bottom<=a.bottom+1,scroll:l.scrollHeight>l.clientHeight};});
    assert.equal((await subSeen()).scroll,true,'14 بديل أطول من القايمة');
    for(let i=0;i<13;i++)await pg2.keyboard.press('ArrowDown');
    let ss=await subSeen();assert.deepEqual([ss.i,ss.seen],[13,true],'آخر بديل باين بالسهم');
    if(shots)await pg2.screenshot({path:path.join(shots,'agza-sales-subs-1366.png')});
    await pg2.keyboard.press('Home');ss=await subSeen();assert.deepEqual([ss.i,ss.seen],[0,true],'Home = أول بديل وباين تحت الراس');
    await pg2.keyboard.press('Enter');await noPop2();
    await pg2.waitForFunction(()=>{const r=document.querySelector('.sa-rows tr');return r&&r.children[1].textContent==='203'});
    // السعر من الدفتر وقت التبديل (11.00: اتغيّر فوق في الكارت)، مش من قايمة البدايل
    let r2=await rows2();assert.deepEqual([r2.length,r2[0][3],r2[0][9]],[1,'1','11.000']);
    await msg2(/اتبدّل «DEMOFLU 20 TAB» بـ «DEMOSYRUP 100ML»/);
    // الصلاحيات: الخصم، الآجل، الإلغاء، حذف صنف، و«حفظ للإسترجاع»؛ والنقدي مسموح
    await pg2.keyboard.press('F2');await msg2(/غير مصرح لك بعمل خصم/);assert.equal(await pg2.$('.sa-pop'),null);
    await pg2.keyboard.press('Shift+F2');await msg2(/غير مصرح لك بعمل خصم/);assert.equal(await pg2.$('.sa-pop'),null,'ولا خصم على صنف');
    await pg2.click('[data-opts]');await pop2('opts');await pg2.keyboard.press('Digit5');await msg2(/غير مسموح لك الاطلاع على تكاليف الاصناف/);assert.equal(await pg2.$('.sa-pop'),null);
    await pg2.keyboard.press('KeyR');await msg2(/غير مسموح لك اجراء مبيعات آجلة/);assert.equal(await pg2.$('.sa-pop'),null);
    await pg2.keyboard.press('Shift+KeyX');await msg2(/غير مسموح لك الغاء او حذف المبيعات/);assert.equal(await pg2.$('.sa-pop'),null);
    await pg2.keyboard.press('NumpadSubtract');await msg2(/غير مسموح لك الغاء او حذف المبيعات/);assert.equal(await pg2.$('.sa-pop'),null);
    await pg2.click('[data-end]');await pop2('end');await pg2.keyboard.press('Digit3');await msg2(/غير مسموح لك حفظ المبيعات/);
    assert.equal((await rows2()).length,1,'السطر لسه موجود');
    await pg2.keyboard.press('KeyC');await pop2('cash');
    // أزرار الخصم السريعة جوه النقدي برضه ممنوعة: «خصم 1» (W) وEnter ← الرسالة والشباك مفتوح
    await pg2.keyboard.press('KeyW');await pg2.keyboard.press('Enter');await pg2.waitForFunction(()=>/غير مصرح لك بعمل خصم/.test(document.querySelector('.sa-pop[data-name="cash"] .sa-err').textContent));
    await pg2.keyboard.press('Escape');await noPop2();
    await ctx2.close();

    // صيدلي مسموحله الخصم و«أقصى نسبة خصم» 10% (اعدادات فلاى ← خيارات التشغيل): F2 وشباك النقدي بيرفضوا الأعلى، وفوق 100% جملتها
    const ctx3=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx3.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const pg3=front(await ctx3.newPage());pg3.on('pageerror',e=>errs.push(e.message));
    const err3=(name,re)=>pg3.waitForFunction(([n,s])=>new RegExp(s).test(document.querySelector(`.sa-pop[data-name="${n}"] .sa-err`).textContent),[name,re.source]);
    await pg3.goto(base+'agza.html');await pg3.waitForSelector('#login:not(.hidden)');
    await pg3.fill('#loginUser','demo.pharm');await pg3.fill('#loginPass','test-pass-3');await pg3.click('#loginForm button[type=submit]');
    await pg3.waitForSelector('#app:not(.hidden)');
    await pg3.keyboard.press('Control+KeyS');await pg3.waitForSelector('#saCode');
    await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    // زي فارما فلاي: صنف له صلاحية وجزء واحد في العبوة، «تغيير الكمية» (+) للمشرفين بس
    await pg3.keyboard.press('NumpadAdd');
    await pg3.waitForFunction(()=>/هذا الصنف له تاريخ للصلاحية وموجود بالعبوة جزء واحد فلا يجوذ تغيير كميته لغير المشرفين/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await pg3.$('.sa-pop'),null,'شباك الكمية مافتحش');
    await pg3.keyboard.press('F2');await pg3.waitForSelector('.sa-pop[data-name="disc"]');
    await pg3.keyboard.type('20');await pg3.keyboard.press('Enter');
    await err3('disc',/نسبة الخصم اعلى من الخصم المسموح \(10%\): يجب تقليل نسبة الخصم/);
    await pg3.fill('.sa-pop[data-name="disc"] [data-pc]','150');await pg3.keyboard.press('Enter');
    await err3('disc',/لا يمكن ادخال نسبة خصم اكبر من 100%/);
    await pg3.fill('.sa-pop[data-name="disc"] [data-pc]','5');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'));
    // النقدي: «خصم 2» (E) على 11.00 = 18% ← مرفوض بجملة النقدي، و«خصم 1» (W) = 9% ← بيتحفظ
    await pg3.keyboard.press('KeyC');await pg3.waitForSelector('.sa-pop[data-name="cash"]');
    await pg3.keyboard.press('KeyE');await pg3.keyboard.press('Enter');
    await err3('cash',/اعلى من الخصم المسموح على المبيعات النقدية \(10%\)/);
    if(shots)await pg3.screenshot({path:path.join(shots,'agza-sales-maxdisc-1366.png')});
    const nSales=db.sales.length;
    await pg3.keyboard.press('KeyW');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'));
    await pg3.waitForFunction(n=>/اتحفظت: فاتورة رقم S-/.test(document.querySelector('.sa-msg').textContent),nSales);
    assert.equal(db.sales.length,nSales+1);assert.equal(db.sales[nSales].discount,1,'«خصم 1» اتحفظ');
    // «اضافة خصم على صنف» بـ«أقصى نسبة خصم» 10%: 20% مرفوضة، و10% على 11.00 = 9.90 بتتحفظ على السطر (disc)
    await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    await pg3.keyboard.press('Shift+F2');await pg3.waitForSelector('.sa-pop[data-name="ldisc"]');
    await pg3.keyboard.type('20');await pg3.keyboard.press('Enter');
    await err3('ldisc',/نسبة الخصم اعلى من الخصم المسموح \(10%\)/);
    // «أدنى ربح»: الخصم جوه المسموح بس مايسيبش الربح المتسجل
    db.noProfit=true;
    await pg3.fill('.sa-pop[data-name="ldisc"] [data-pc]','8');await pg3.keyboard.press('Enter');
    await err3('ldisc',/نسبة الخصم تعدت النسبة المتاحة/);
    assert.deepEqual(db.discAsk.pop(),{p_item:203,p_pct:8,p_price:11});
    db.noProfit=false;
    // «كوتة المبيعات» و«اقل مبيعات من الصنف»: تنبيه تحت السطر من غير منع
    await pg3.waitForFunction(()=>{const t=document.querySelector('.sa-info').textContent;return /بيعدّي كوتة اليوم \(1 علبة\): اتباع منها 1/.test(t)&&/أقل مبيعات من الصنف ده 2 علبة/.test(t)});
    if(shots){fs.mkdirSync(shots,{recursive:true});await pg3.screenshot({path:path.join(shots,'agza-sales-quota-1366.png')})}
    await pg3.fill('.sa-pop[data-name="ldisc"] [data-pc]','10');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'));
    {const n=db.sales.length;
    await pg3.keyboard.press('KeyC');await pg3.waitForSelector('.sa-pop[data-name="cash"]');
    assert.equal(await pg3.textContent('.sa-pop[data-name="cash"] [data-v]'),'9.90');
    await pg3.keyboard.press('Enter');await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'));
    for(let i=0;i<50&&db.sales.length===n;i++)await pg3.waitForTimeout(100);
    assert.equal(db.sales.length,n+1);assert.deepEqual(db.sales[n].lines.map(l=>[l.item_id,l.disc]),[[203,10]],'الخصم على الصنف اتبعت للدفتر');
    assert.deepEqual(db.sales[n].payments,[{method:'cash',amount:9.9}]);}
    // كود الصنف اللي بعد الفاتورة اتكتب وهي لسه بتتحفظ (2026-12-24): Enter كان بيضيع. دلوقتي بيستنى وينزل في الفاتورة الجديدة هو واللي وراه،
    // ولو الدفتر رفض الحفظ الكود بيفضل مكتوب ومابينزلش في الفاتورة القديمة
    {const n=db.sales.length,rows3=n=>pg3.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n&&!document.querySelector('.sa-pop'),n);let no=false;
    await pg3.route('**/rest/v1/rpc/post_sale',async r=>{await new Promise(s=>setTimeout(s,700));if(no)return r.fulfill({status:400,contentType:'application/json',body:JSON.stringify({message:'رفض تجربة'})});return r.fallback()});
    const pay=async()=>{await pg3.keyboard.press('KeyC');await pg3.waitForSelector('.sa-pop[data-name="cash"]');await pg3.keyboard.press('Enter');await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'))};
    await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');await rows3(1);await pay();
    await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');
    await rows3(2);
    assert.equal(db.sales.length,n+1);assert.deepEqual(db.sales[n].lines.map(l=>l.item_id),[203],'الفاتورة اللي اتحفظت فيها صنفها بس');
    no=true;await pay();await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>/رفض تجربة/.test(document.querySelector('.sa-msg').textContent));await pg3.waitForTimeout(300);
    assert.deepEqual([await pg3.inputValue('#saCode'),await pg3.$$eval('.sa-rows tr',r=>r.length),db.sales.length],['203',2,n+1],'الحفظ اترفض: الكود مستني والفاتورة زي ما هي');
    await pg3.unroute('**/rest/v1/rpc/post_sale');await pg3.fill('#saCode','');
    for(const i of [2,1]){await pg3.keyboard.press('NumpadSubtract');await pg3.waitForSelector('.sa-pop[data-name="remove"]');await pg3.keyboard.type(String(i));await pg3.keyboard.press('Enter');await rows3(i-1)}
    // جهازين حفظوا نفس الأصناف في نفس اللحظة: الدفتر بيلغي واحد منهم (40P01) والبرنامج بيبعته تاني لوحده، مرة واحدة بنفس الرقم (2026-12-25)
    const ids=[];await pg3.route('**/rest/v1/rpc/post_sale',r=>{ids.push(r.request().postDataJSON().p.client_uuid);return ids.length===1?r.fulfill({status:500,contentType:'application/json',body:JSON.stringify({code:'40P01',message:'deadlock detected'})}):r.fallback()});
    await pg3.keyboard.type('203');await pg3.keyboard.press('Enter');await rows3(1);await pay();await rows3(0);
    assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);assert.equal(db.sales.length,n+2,'اتحفظت مرة واحدة');await pg3.unroute('**/rest/v1/rpc/post_sale')}
    // صنف عليه «حظر بيع هذا الصنف»: «تم حظر بيع هذا الصنف. هل انت متأكد من بيعه؟»، «لا» = السطر بيطلع، «نعم» = بيتباع
    await pg3.keyboard.type('205');await pg3.keyboard.press('Enter');
    await pg3.waitForSelector('.sa-pop[data-name="ask"]');assert.match(await pg3.textContent('.sa-qtext'),/تم حظر بيع هذا الصنف\. هل انت متأكد من بيعه؟/);
    await pg3.keyboard.press('KeyN');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.querySelectorAll('.sa-rows tr').length===0);
    await pg3.keyboard.type('205');await pg3.keyboard.press('Enter');
    await pg3.waitForSelector('.sa-pop[data-name="ask"]');await pg3.keyboard.press('KeyY');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.querySelectorAll('.sa-rows tr').length===1);
    // آجل لعميل على كارته 15% (أعلى من الـ10% بتاعة البياع): بيتحفظ بخصم الكارت (8.25 × 15% = 1.24)
    {const n=db.sales.length;
    await pg3.keyboard.press('KeyR');await pg3.waitForSelector('.sa-pop[data-name="credit"]');
    await pg3.keyboard.type('66');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>document.querySelector('input[data-name]').value==='عميل خصم كارت');
    assert.equal(await pg3.inputValue('.sa-pop[data-name="credit"] [data-pc]'),'15');assert.equal(await pg3.textContent('[data-v]'),'7.01');
    await pg3.keyboard.press('Enter');await pg3.keyboard.press('Enter');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop'));
    for(let i=0;i<50&&db.sales.length===n;i++)await pg3.waitForTimeout(100);
    assert.equal(db.sales.length,n+1);assert.equal(db.sales[n].customer_id,9);assert.equal(db.sales[n].discount,1.24,'خصم الكارت اتحفظ');}
    await pg3.keyboard.type('205');await pg3.keyboard.press('Enter');
    await pg3.waitForSelector('.sa-pop[data-name="ask"]');await pg3.keyboard.press('KeyY');
    await pg3.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.querySelectorAll('.sa-rows tr').length===1);
    // المرتجع غير المكود (/) للمشرف بس زي فارما فلاي: الصيدلي بياخد رسالته ومفيش شباك
    await pg3.keyboard.press('Control+KeyR');await pg3.waitForFunction(()=>document.querySelector('.sa-h').textContent==='مرتجعات');
    await pg3.keyboard.press('Slash');
    await pg3.waitForFunction(()=>/لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await pg3.$('.sa-pop'),null,'مفيش شباك «مبيعات غير مكودة» للصيدلي في المرتجع');
    await ctx3.close();

    // كوبون الهدية (فارما فلاي: رقم الكوبون ← «رصيد الكوبون: … باسم: …» والقيمة): F3، الرقم الغلط والمنتهي، القيمة لوحدها على قد الرصيد، الزيادة مرفوضة،
    // والنقدي = الباقي؛ واللي اتبعت للدفتر، و«رصيد الكوبون» في الرسالة والإيصال
    db.coupons=true;
    const ctx4=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx4.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const pg4=front(await ctx4.newPage());pg4.on('pageerror',e=>errs.push(e.message));
    await pg4.goto(base+'agza.html');await pg4.waitForSelector('#login:not(.hidden)');
    await pg4.fill('#loginUser','taher');await pg4.fill('#loginPass','test-pass-1');await pg4.click('#loginForm button[type=submit]');
    await pg4.waitForSelector('#app:not(.hidden)');
    await pg4.keyboard.press('Control+KeyS');await pg4.waitForSelector('#saCode');
    await pg4.keyboard.type('203');await pg4.keyboard.press('Enter');
    await pg4.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    {const n=db.sales.length,cps='.sa-pop[data-name="cash"]',st4=()=>pg4.textContent(cps+' [data-cpst]');
    await pg4.keyboard.press('KeyC');await pg4.waitForSelector(cps);
    assert.match(await pg4.textContent(cps+' [data-split]'),/كارت \/ محفظة \/ كوبون/);
    await pg4.keyboard.press('F3');await pg4.waitForSelector(cps+' .sa-split:not(.hidden)');
    await pg4.click(cps+' [data-pref="coupon"]');await pg4.keyboard.type('NOPE');await pg4.keyboard.press('Enter');
    await pg4.waitForFunction(s=>document.querySelector(s).textContent==='مفيش كوبون بالرقم ده',cps+' [data-cpst]');
    await pg4.fill(cps+' [data-pref="coupon"]','OLD-1');await pg4.keyboard.press('Enter');
    await pg4.waitForFunction(s=>document.querySelector(s).textContent==='الكوبون ده صلاحيته خلصت',cps+' [data-cpst]');
    await pg4.fill(cps+' [data-pref="coupon"]','1001');await pg4.keyboard.press('Enter');
    await pg4.waitForFunction(s=>/^رصيد الكوبون: 5\.00 +باسم: عميل كوبون$/.test(document.querySelector(s).textContent),cps+' [data-cpst]');
    assert.equal(await pg4.inputValue(cps+' [data-pm="coupon"]'),'5.00','القيمة لوحدها على قد الرصيد');
    assert.equal(await pg4.evaluate(()=>document.activeElement.getAttribute('data-pm')),'coupon','Enter في الرقم بيروح للقيمة');
    const t4=Number(await pg4.textContent(cps+' [data-v]'));assert.ok(t4>5,'الفاتورة أكبر من رصيد الكوبون');
    assert.equal(await pg4.inputValue(cps+' [data-paid]'),(t4-5).toFixed(2),'النقدي = الباقي');
    if(shots){await pg4.screenshot({path:path.join(shots,'agza-sales-coupon-1366.png')});await pg4.setViewportSize({width:412,height:900});
      await pg4.screenshot({path:path.join(shots,'agza-sales-coupon-412.png')});await pg4.setViewportSize({width:1366,height:768});}
    await pg4.fill(cps+' [data-pm="coupon"]','9');await pg4.click(cps+' [data-ok]');
    await pg4.waitForFunction(s=>/رصيد الكوبون 5\.00 بس/.test(document.querySelector(s).textContent),cps+' .sa-err');
    assert.equal(db.sales.length,n,'ماتحفظش');
    await pg4.fill(cps+' [data-pm="coupon"]','5');await pg4.fill(cps+' [data-paid]',t4.toFixed(2));await pg4.click(cps+' [data-ok]');
    await pg4.waitForFunction(()=>!document.querySelector('.sa-pop'));
    for(let i=0;i<50&&db.sales.length===n;i++)await pg4.waitForTimeout(100);
    assert.deepEqual(db.sales.at(-1).payments,[{method:'cash',amount:Math.round((t4-5)*100)/100},{method:'coupon',amount:5,ref:'1001'}],'الكوبون برقمه والنقدي الباقي');
    await pg4.waitForFunction(()=>/كوبون 5\.00 · الباقي للعميل 5\.00 · رصيد الكوبون 0\.00/.test(document.querySelector('.sa-msg').textContent));
    await pg4.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/5\.00كوبون/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))&&/0\.00رصيدالكوبون/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});}
    await ctx4.close();

    // «استخدام رقم التعريف فى المبيعات» (2026-12-11، فارما فلاي PosPIN): قبل الحفظ «ادخل رقم التعريف الخاص بك» (مستخبي)، الحروف والرقم الغلط
    // مابيحفظوش، والصح (بالأرقام العربي كمان) بيحفظ بـ post_sale_pin، والرسالة والإيصال باسم الموظف
    db.pin=true;
    const ctx5=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx5.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const pg5=front(await ctx5.newPage());pg5.on('pageerror',e=>errs.push(e.message));
    await pg5.goto(base+'agza.html');await pg5.waitForSelector('#login:not(.hidden)');
    await pg5.fill('#loginUser','taher');await pg5.fill('#loginPass','test-pass-1');await pg5.click('#loginForm button[type=submit]');
    await pg5.waitForSelector('#app:not(.hidden)');
    await pg5.keyboard.press('Control+KeyS');await pg5.waitForSelector('#saCode');
    await pg5.keyboard.type('203');await pg5.keyboard.press('Enter');
    await pg5.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    {const n=db.sales.length,pp='.sa-pop[data-name="pin"]',errIs=re=>pg5.waitForFunction(([s,r])=>new RegExp(r).test(document.querySelector(s+' .sa-err').textContent),[pp,re.source]);
    await pg5.keyboard.press('KeyC');await pg5.waitForSelector('.sa-pop[data-name="cash"]');await pg5.keyboard.press('Enter');
    await pg5.waitForSelector(pp);
    assert.match(await pg5.textContent(pp),/ادخل رقم التعريف الخاص بك/);
    assert.equal(await pg5.getAttribute(pp+' [data-pin]','type'),'password','الرقم مستخبي');
    assert.equal(await pg5.evaluate(()=>document.activeElement.hasAttribute('data-pin')),true,'المؤشر في الخانة');
    await pg5.keyboard.type('12a');await pg5.keyboard.press('Enter');await errIs(/أرقام بس/);
    await pg5.fill(pp+' [data-pin]','1111');await pg5.keyboard.press('Enter');await errIs(/رقم التعريف غير صحيح/);
    assert.equal(db.sales.length,n,'الرقم الغلط: ماتحفظش');
    if(shots){await pg5.screenshot({path:path.join(shots,'agza-sales-pin-1366.png')});await pg5.setViewportSize({width:412,height:860});
      await pg5.screenshot({path:path.join(shots,'agza-sales-pin-412.png')});await pg5.setViewportSize({width:1366,height:768});}
    await pg5.fill(pp+' [data-pin]','٤٣٢١');await pg5.keyboard.press('Enter');
    for(let i=0;i<50&&db.sales.length===n;i++)await pg5.waitForTimeout(100);
    assert.equal(db.sales.length,n+1,'اتحفظت');assert.equal(db.sales.at(-1).pin,'4321','بالرقم الإنجليزي');
    await pg5.waitForFunction(()=>/اتحفظت: فاتورة رقم S-\d+.* · باسم موظف تجربة/.test(document.querySelector('.sa-msg').textContent));
    await pg5.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/البائع\s*موظف تجربة/.test(f.contentDocument.body.innerText)});}
    await ctx5.close();

    // «شاشة الأصناف [F6]» من «بحث عن صنف» (فارما فلاي Items cmdSelect): الأصناف بتتفتح للاختيار والبيع مستخبي بحالته، سطر الحالة
    // تحت الجدول بالصنف المعلّم، و«اختيار» (أو Enter) بيقفل الأصناف ويرجّع الصنف لسطر البيع
    db.pin=false;
    const ctx6=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx6.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const pg6=front(await ctx6.newPage());pg6.on('pageerror',e=>errs.push(e.message));
    await pg6.goto(base+'agza.html');await pg6.waitForSelector('#login:not(.hidden)');
    await pg6.fill('#loginUser','taher');await pg6.fill('#loginPass','test-pass-1');await pg6.click('#loginForm button[type=submit]');
    await pg6.waitForSelector('#app:not(.hidden)');
    await pg6.keyboard.press('Control+KeyS');await pg6.waitForSelector('#saCode');
    await pg6.keyboard.type('203');await pg6.keyboard.press('Enter');
    await pg6.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    await pg6.keyboard.type('demo');await pg6.keyboard.press('Enter');
    await pg6.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="search"] tbody tr').length===3);
    await pg6.keyboard.press('F6');
    await pg6.waitForSelector('.ag-win[data-kind="items"] [data-act="pick"]');
    assert.match(await pg6.textContent('.ag-win[data-kind="items"] .ag-win-bar b'),/الأصناف: اختيار صنف للبيع/);
    assert.equal(await pg6.inputValue('#itQ'),'demo','اللي اتكتب في البحث راح معاه');
    await pg6.waitForFunction(()=>document.querySelectorAll('#itRows tr').length===3);
    assert.match(await pg6.textContent('#itStat'),/الصنف: DEMOFLU 20 TAB · كود 201 · سعر البيع 30\.00/);
    await pg6.keyboard.press('ArrowDown');await pg6.keyboard.press('ArrowDown');
    assert.match(await pg6.textContent('#itStat'),/الصنف: DEMOSYRUP 100ML · كود 203 · سعر البيع \d+\.\d\d · الموجود \d/);   // سعره بيتغير في جزء قبله لما الملف يشتغل كله
    await pg6.keyboard.press('ArrowUp');await pg6.keyboard.press('ArrowUp');
    if(shots){await pg6.screenshot({path:path.join(shots,'agza-items-pick-1366.png')});await pg6.setViewportSize({width:412,height:860});
      await pg6.screenshot({path:path.join(shots,'agza-items-pick-412.png')});await pg6.setViewportSize({width:1366,height:768});}
    assert.match(await pg6.textContent('.ag-win[data-kind="items"] .it-hint'),/Enter يختار الصنف ويرجّعه للبيع/);
    await pg6.click('.ag-win[data-kind="items"] [data-act="pick"]');
    // الأصناف اتقفلت والبيع رجع بسطره، والصنف المختار نازل: ليه أكتر من صلاحية فبيسأل «اختار الصلاحية» زي الكود بالظبط
    await pg6.waitForSelector('.sa-pop[data-name="exp"]');
    assert.equal(await pg6.$('.ag-win[data-kind="items"]'),null,'الأصناف اتقفلت');
    await pg6.keyboard.press('Enter');
    await pg6.waitForFunction(()=>!document.querySelector('.sa-pop')&&document.querySelectorAll('.sa-rows tr').length===2);
    assert.deepEqual(await pg6.$$eval('.sa-rows tr td:nth-child(2)',t=>t.map(x=>x.textContent.trim())),['203','201'],'البيع رجع بسطره القديم والصنف المختار نزل');
    await ctx6.close();

    // ---- «بحث عن صنف» زي فارما فلاي (طلبه 2026-12-26): السعر من / الى، الفئة، المورد، والمشي بالكيبورد (find.js)
    db.cats=[{id:1,no:3,name_ar:'TABLETS + CAPSULES'},{id:2,no:84,name_ar:'DROPS'},{id:3,no:101,name_ar:'herbs drink'}];
    db.sups=[{id:1,legacy_id:77,name:'مخزن تجربة'},{id:2,legacy_id:78,name:'شركة تجربة'}];
    for(let i=0;i<230;i++)db.items.push({id:9000+i,name_en:'SAMPLE '+String(i).padStart(3,'0')+(i%2?' DROPS':' TAB'),name_ar:'',pack_parts:1,price:40+(i%20),variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:5,
      supplier:i%5?'مخزن تجربة':'شركة تجربة',category:i%2?'DROPS':'TABLETS + CAPSULES',batches:[{batch_id:90000+i,expiry:'2029-06-30',qty:5}]});
    for(const [id,name_en,price] of [[9300,'123 COLD SAMPLE',3],[9301,'123 FLU SAMPLE',3],[9302,'SAMPLE HALF',12.5]])db.items.push({id,name_en,name_ar:'',pack_parts:1,price,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,active:true,onhand:5,supplier:'مخزن تجربة',category:'herbs drink',batches:[{batch_id:id*10,expiry:'2029-06-30',qty:5}]});
    let slow7=0;
    const ctx7=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx7.route(/^https?:\/\//,async route=>{const u=new URL(route.request().url());
      if(slow7&&u.pathname.endsWith('/v_item_list'))await new Promise(r=>setTimeout(r,slow7));
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const p7=front(await ctx7.newPage());p7.on('pageerror',e=>errs.push(e.message));
    await p7.goto(base+'agza.html');await p7.waitForSelector('#login:not(.hidden)');
    await p7.fill('#loginUser','taher');await p7.fill('#loginPass','test-pass-1');await p7.click('#loginForm button[type=submit]');
    await p7.waitForSelector('#app:not(.hidden)');
    const S7='.sa-pop[data-name="search"]',on7=()=>p7.evaluate(()=>{const a=document.activeElement;return a.id||a.getAttribute('data-open')||(a.hasAttribute('data-p1')?'p1':a.hasAttribute('data-p2')?'p2':a.hasAttribute('data-q')?'q':a.tagName)});
    const k7=async(...k)=>{for(const x of k)await p7.keyboard.press(x)},at7=async(...w)=>{for(const [k,f] of w){await k7(k);assert.equal(await on7(),f,k+' ← '+f)}};
    const got7=n=>p7.waitForFunction(n=>{const w=document.querySelector('.sa-pop[data-name="search"]');return w&&w.querySelector('.sa-count').textContent==='عدد أصناف نتيجة البحث: '+n},n);
    const list7=()=>p7.$$eval(S7+' .sa-list tbody tr[data-k]',t=>t.map(r=>[r.children[0].textContent,Number(r.children[2].textContent),r.classList.contains('on')]));
    const lines7=()=>p7.$$eval('.sa-rows tr td:nth-child(2)',t=>t.map(x=>x.textContent.trim()));
    const open7=async()=>{await p7.focus('#saCode');await k7('Enter');await p7.waitForSelector(S7);assert.equal(await on7(),'saQ')};
    const cdp7=await ctx7.newCDPSession(ctx7.pages()[0]);   // دوسات ورا بعض من غير ما تستنى الصفحة
    // [النص، الوقفة قبله، الوقفة بين حروفه]: وقت كل دوسة مكتوب معاها، عشان زحمة الجهاز ماتغيّرش الاختبار
    const keys7=async parts=>{let at=0;const q=[];for(const [text,gap,step] of parts)(text==='Enter'?[text]:[...text]).forEach((k,i)=>{at+=i?step:gap;q.push([k,at])});await p7.waitForTimeout(at+100);const t0=Date.now()-at;
      await Promise.all(q.map(([k,ms])=>cdp7.send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:k==='Enter'?k:'Digit'+k,text:k==='Enter'?'\r':k,windowsVirtualKeyCode:k==='Enter'?13:k.charCodeAt(0),timestamp:(t0+ms)/1000})))};
    // ملصق كود قصير من الاسكانر: كل الأرقام ورا بعض وبعدها Enter
    const scan7=code=>p7.evaluate(c=>{const ev=[...c].map(ch=>new KeyboardEvent('keydown',{key:ch,code:'Digit'+ch,bubbles:true,cancelable:true})),end=new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true});   // وقتهم وقت الاسكانر، مش وقت ما الصفحة تلحق
      for(const x of ev){const el=document.activeElement,ch=x.key;if(el.dispatchEvent(x)){el.value=el.value.slice(0,el.selectionStart)+ch+el.value.slice(el.selectionEnd);el.dispatchEvent(new Event('input',{bubbles:true}))}}
      document.activeElement.dispatchEvent(end)},code);
    for(const [key,name] of [['Control+KeyS','البيع'],['Control+KeyR','المرتجع']]){
      await k7(key);await p7.waitForSelector('#saCode');await open7();
      // ↓ و↑ بيمشوا على الخانات بترتيب فارما فلاي، وTab كمان
      await at7(['ArrowDown','p1'],['ArrowDown','p2'],['ArrowDown','cat'],['ArrowDown','sup'],['ArrowUp','cat'],['ArrowUp','p2'],['ArrowUp','p1'],['ArrowUp','saQ'],['ArrowUp','saQ'],['F4','p1'],['F4','saQ'],['F4','p1'],['Tab','p2'],['Tab','cat'],['Tab','sup']);
      // «السعر» لوحده = السعر ده بالظبط
      await k7('F4');await p7.keyboard.type('45');await got7(name&&'12');
      assert.deepEqual([...new Set((await list7()).map(r=>r[1]))],[45],name+': السعر لوحده بالظبط');
      // ومع «الى» = من كذا لكذا بالطرفين، من غير ما يدوس على حاجة
      await at7(['ArrowDown','p2']);await p7.keyboard.type('50');await got7('71');
      assert.deepEqual([...new Set((await list7()).map(r=>r[1]))].sort(),[45,46,47,48,49,50],name+': من 45 لـ50');
      assert.equal((await list7()).filter(r=>r[2]).length,0,'مفيش صنف متعلّم والمؤشر في الخانات');
      // الفئة: حرف على «..» بيفتح القايمة بيه، والكتابة بتصفّي بأي جزء، واللي بيبدأ بيه الأول
      await at7(['ArrowDown','cat']);await p7.keyboard.type('dr');await p7.waitForSelector('.sa-pop[data-name="fpick"]');
      await p7.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===2);
      assert.equal(await p7.inputValue('.sa-pop[data-name="fpick"] [data-q]'),'dr');
      assert.deepEqual(await p7.$$eval('.sa-pop[data-name="fpick"] tbody tr',t=>t.map(r=>r.querySelector('span').textContent+(r.classList.contains('on')?'*':''))),['DROPS*','herbs drink']);
      await k7('Enter');assert.equal(await on7(),'sup','بعد الفئة: المؤشر على المورد زي فارما فلاي');await got7('36');
      assert.equal(await p7.textContent(S7+' [data-out="cat"]'),'DROPS');
      // المورد من القايمة بالأسهم، وبعده جوه النتيجة على طول
      await k7('Enter');await p7.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===3);
      assert.deepEqual(await p7.$$eval('.sa-pop[data-name="fpick"] tbody tr td:first-child',t=>t.map(x=>x.textContent)),['','77','78'],'رقم المورد اللي بيتعامل بيه');await k7('ArrowDown','ArrowDown','Enter');
      await got7('12');await p7.waitForSelector(S7+' tbody tr.on');
      let l=await list7();assert.equal(l.findIndex(r=>r[2]),0,'أول صنف متعلّم');assert.ok(l.every(r=>r[1]>=45&&r[1]<=50));
      await k7('ArrowDown','ArrowDown');l=await list7();assert.equal(l.findIndex(r=>r[2]),2);
      // ↑ من أول صنف بيرجع للخانات، وEnter يدخل تاني وياخد الصنف
      await k7('ArrowUp','ArrowUp','ArrowUp');assert.equal((await list7()).filter(r=>r[2]).length,0);assert.equal(await on7(),'saQ');
      await k7('Enter','ArrowDown');l=await list7();const want=l[1][0];assert.ok(l[1][2]);
      const n0=(await lines7()).length;await k7('Enter');await p7.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="search"]'));
      for(let i=0;i<20&&(await lines7()).length===n0;i++)await p7.waitForTimeout(100);
      assert.ok((await lines7()).includes(want),name+': الصنف المختار نزل');
      await p7.waitForTimeout(200);for(let i=0;i<4&&await p7.$('.sa-pop');i++){await k7('Enter');await p7.waitForTimeout(150)}   // المرتجع بيسأل عن الصلاحية
      // القايمة بتتفتح تاني فاضية (زي فارما فلاي)، والاسم مع السعر مع بعض، وإشارة السعر الغلط
      await open7();assert.deepEqual([await p7.inputValue(S7+' [data-p1]'),await p7.inputValue(S7+' [data-p2]'),await p7.textContent(S7+' [data-out="cat"]')],['','','الكل']);
      await p7.keyboard.type('sample 00');await k7('F4');await p7.keyboard.type('45');await got7('1');assert.equal((await list7())[0][0],'9005');
      assert.ok(await p7.$(S7),'نتيجة واحدة بالسعر مابتنزلش لوحدها');
      await k7('ArrowDown');await p7.keyboard.type('40');await p7.waitForFunction(()=>document.querySelector('.sa-pop[data-name="search"] .sa-count').textContent==='«السعر» أكبر من «السعر الى»');
      await k7('Enter');assert.equal((await list7()).length,0);assert.ok(await p7.$(S7));
      // نقط بالعربي بتلاقي DROPS، وDelete على «..» يرجّع الكل، والقايمة الطويلة بتكمّل وهو نازل
      await p7.fill(S7+' [data-p1]','');await p7.fill(S7+' [data-p2]','');await p7.fill('#saQ','');await p7.focus(S7+' button[data-open="cat"]');await k7('Enter');
      await p7.fill('.sa-pop[data-name="fpick"] [data-q]','نقط');await p7.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===1);await k7('Enter');await got7('100+');
      await at7(['ArrowUp','cat']);await k7('Enter');await p7.waitForSelector('.sa-pop[data-name="fpick"]');await k7('Escape');assert.equal(await on7(),'cat','Esc بيقفل القايمة بس');assert.ok(await p7.$(S7));
      await k7('Enter');await p7.waitForFunction(()=>document.querySelector('.sa-pop[data-name="fpick"] tbody tr.on span').textContent==='DROPS');await k7('Enter');
      // PageDown قرب آخر المية وEnter وراها على طول والباقي لسه بينزل: الصنف اللي بعد العشرة، مش اللي كان واقف عليه
      const gone7=()=>p7.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="search"]')),took7=async(id,why)=>{await gone7();for(let i=0;i<40&&!(await lines7()).includes(id);i++)await p7.waitForTimeout(100);assert.ok((await lines7()).includes(id),name+': '+why);await p7.waitForTimeout(200);for(let i=0;i<4&&await p7.$('.sa-pop');i++){await k7('Enter');await p7.waitForTimeout(150)}};
      await got7('100+');await k7('PageDown');for(let i=0;i<9;i++)await k7('PageDown');for(let i=0;i<4;i++)await k7('ArrowDown');slow7=500;await k7('PageDown','Enter','Enter');await took7('9209','PageDown وEnter ورا بعض');slow7=0;
      assert.equal(await p7.$$eval('.sa-rows tr',t=>t.filter(r=>r.children[1]&&r.children[1].textContent.trim()==='9209').map(r=>r.children[3].textContent.trim()).join()),'1',name+': Enter مرتين مانزّلش الصنف مرتين');
      const drops7=async()=>{await open7();await k7('ArrowDown','ArrowDown','ArrowDown','Enter');await p7.fill('.sa-pop[data-name="fpick"] [data-q]','drops');await p7.waitForFunction(()=>document.querySelectorAll('.sa-pop[data-name="fpick"] tbody tr').length===1);await k7('Enter');await got7('100+')};
      await drops7();await k7('PageDown');for(let i=0;i<14;i++){await k7('PageDown');await p7.waitForTimeout(40)}await got7('115');
      l=await list7();assert.equal(l.length,115);assert.ok(l[114][2],'وصل لآخر صنف');
      // بحث جديد: القايمة بترجع لأولها
      await k7('F3');await got7('100+');assert.equal(await p7.$eval(S7+' .sa-list',b=>b.scrollTop),0,'القايمة الجديدة من أولها');await k7('F3');await got7('100+');
      await k7('F4','ArrowDown','ArrowDown','Delete');await p7.waitForFunction(()=>document.querySelector('.sa-pop[data-name="search"] .sa-count').textContent==='');
      // 12,5 = 12.5، ورقمين بمسافة مش سعر
      await k7('F4');if(await on7()!=='p1')await k7('F4');await p7.keyboard.type('12,5');await got7('1');assert.equal((await list7())[0][0],'9302');
      await p7.fill(S7+' [data-p1]','45 50');await p7.waitForFunction(()=>document.querySelector('.sa-pop[data-name="search"] .sa-count').textContent==='اكتب السعر أرقام');await p7.fill(S7+' [data-p1]','');await p7.focus('#saQ');
      // Enter على اسم، وقبل ما النتيجة توصل راح لخانة السعر: المؤشر يفضل معاه والصنف ماينزلش من وراه
      slow7=500;await p7.keyboard.type('sample 005');await k7('Enter','F4');await p7.keyboard.type('4');await p7.waitForTimeout(900);await p7.keyboard.type('5');slow7=0;await got7('1');
      assert.deepEqual([await on7(),await p7.inputValue('#saQ'),await p7.inputValue(S7+' [data-p1]')],['p1','sample 005','45'],name+': المؤشر فضل في السعر');
      // اسم كله أرقام والمؤشر على صنف: الصنف، مش كود 123. وملصق كود الصنف اتمرّر على السعر = الصنف
      await p7.fill(S7+' [data-p1]','');await p7.fill('#saQ','123');await got7('2');await k7('PageDown','ArrowDown','Enter');await took7('9301','الصنف المتعلّم قبل الأرقام');
      await open7();await k7('F4');await p7.keyboard.type('1250');await p7.waitForTimeout(400);await scan7('9007');await took7('9007','ملصق اتمرّر فوق سعر مكتوب');
      await open7();await k7('F4','ArrowDown','ArrowDown','Enter');await p7.waitForSelector('.sa-pop[data-name="fpick"]');await scan7('9009');await took7('9009','ملصق اتمرّر والقايمة مفتوحة');
      // PageDown على نتيجة واحدة لسه بتوصل: بيقف عليها، وEnter هو اللي ياخد
      await open7();slow7=300;await p7.keyboard.type('sample 011');await k7('PageDown');await p7.waitForSelector(S7+' tbody tr.on');slow7=0;await p7.waitForTimeout(150);assert.ok(await p7.$(S7),name+': السهم مابينزّلش صنف');await k7('Enter');await took7('9011','Enter بعد PageDown');
      // الاسكانر وقف في نص الباركود: الباركود كله، مش آخر 4 أرقام (كود صنف تاني). والصفحة وقفت وهو بيكتب فوق سعر: نفس الباركود
      db.bars['6229000009015']=9013;await open7();await k7('F4');await keys7([['45',0,150],['622900000',400,5],['9015',110,5],['Enter',5]]);await took7('9013','باركود اتقطع');assert.ok(!(await lines7()).includes('9015'));
      db.bars['6229000009022']=9017;await open7();await k7('F4');await p7.keyboard.type('45');await p7.waitForTimeout(400);await p7.evaluate(()=>{setTimeout(()=>{const t=Date.now();while(Date.now()-t<300);},100)});await keys7([['6229000009022',0,5],['Enter',5]]);await took7('9017','الصفحة وقفت والباركود بينزل');assert.ok(!(await lines7()).includes('9022'));
      // PageDown مستني باقي القايمة، والماوس اختار صنف: الماوس هو اللي يكسب
      await drops7();slow7=900;await p7.$eval(S7+' tr[data-k="95"]',r=>r.click());await k7('PageDown','Enter');await p7.$eval(S7+' tr[data-k="90"]',r=>r.click());slow7=0;await got7('115');await p7.waitForTimeout(150);
      assert.equal(await p7.$$eval(S7+' tr.on',t=>t.map(x=>x.dataset.k).join()),'90',name+': اختيار الماوس فضل');await k7('Escape');
      // الماوس: القايمة بتكمّل من غير ما ترجع لأول صنف
      await drops7();await p7.focus('#saQ');await k7('PageDown');await p7.waitForTimeout(80);await p7.$eval(S7+' .sa-list',b=>{b.scrollTop=b.scrollHeight});await got7('115');{const t7=await p7.$eval(S7+' .sa-list',b=>[b.scrollTop,b.scrollHeight,b.clientHeight,b.querySelectorAll('tr').length]);assert.ok(t7[0]>800,name+': القايمة فضلت مكانها '+t7)};await k7('Escape');
      await open7();await p7.keyboard.type('samp');await p7.waitForTimeout(400);await scan7('6220000000201');await took7('201','باركود اتمرّر على اسم مكتوب');await open7();
      // باركود اتمرّر والمؤشر في خانة السعر (أو على «..» الفئة في المرتجع): صنف، مش سعر
      await k7('F4');if(name==='المرتجع')await k7('ArrowDown','ArrowDown');await p7.keyboard.type('6220000000201');await k7('Enter');await took7('201','الباركود نزل');
    }
    await ctx7.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html sales screen (Ctrl+S) and returns (Ctrl+R): code, expiry, parts, search, price, uncoded, discount, cash, credit limit, bills, cancel, return, seller permissions, substitutes, PIN');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
