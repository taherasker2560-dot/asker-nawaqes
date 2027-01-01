// The server's part of the robot's operations (ar_item_ops: ar_item_op_request / ar_item_op_act), as it answers; the limit of a customer as migration 202701012000 does, and a card as 202701012300 does (its own test: tests/card-edit-migration.cjs). For the tests only
module.exports=(page)=>page.evaluate(()=>{
 const T=window.__tables,R=window.__fakeRpcs=window.__fakeRpcs||{};T.ar_item_ops=[];
 R.ar_item_op_request=(a)=>{
  const had=T.ar_item_ops.find((x)=>x.client_id===a.p_client);if(had)return {ok:true,id:had.id,dup:true};
  if(a.p_kind==='climit'){
   const mine=T.ar_item_ops.filter((x)=>x.kind==='climit'&&x.item_id===a.p_item),c=(T.ar_customers||[]).find((x)=>x.id===a.p_item),d=mine.filter((x)=>x.status==='done').pop();   // (the sync's clock: ops.js limitState, tests/ops.cjs)
   if(!c)return {ok:false,error:'customer'};const now=d?d.args.to:Number(c.credit_limit)||0;
   if(a.p_args.from!==now)return {ok:false,error:'limit_changed'};if(a.p_args.to===now)return {ok:false,error:'limit_same'};if(mine.some((x)=>x.status==='running'))return {ok:false,error:'limit_running'};
   const same=mine.find((x)=>x.status==='pending'&&x.args.to===a.p_args.to);if(same)return {ok:true,id:same.id,dup:true};
   for(const x of mine)if(['pending','failed'].includes(x.status))x.status='cancelled';
  }
  const id=T.ar_item_ops.length+1;T.ar_item_ops.push({id,client_id:a.p_client,kind:a.p_kind,item_id:a.p_item,item_name:a.p_name,qty:a.p_qty,args:a.p_args,status:'pending',why:null});return {ok:true,id}};
 R.ar_item_op_act=(a)=>{const r=T.ar_item_ops.find((x)=>x.id===a.p_id);if(r.status==='running')return {ok:false,error:'running'};r.status=a.p_action==='cancel'?'cancelled':'pending';r.why=null;return {ok:true,status:r.status}};
 const card=(who,id)=>(T.ar_card_fields||[]).find((x)=>x.who===who&&x.id===id),mine=(who,id)=>T.ar_item_ops.filter((x)=>x.kind==='card'&&x.item_id===id&&x.args.who===who);
 const stock=(id)=>(T.ar_stock||[]).some((x)=>x.item_id===id&&(x.packs>0||x.units>0));
 const waits=(who,id)=>Object.fromEntries(mine(who,id).filter((x)=>['pending','running'].includes(x.status)&&x.args.mode!=='copy').flatMap((x)=>Object.entries(x.args.set).map(([f,p])=>[f,p[1]])));
 R.ar_card_get=(a)=>{const c=card(a.p_who,a.p_id);if(!c)return {ok:false,error:'card'};return {ok:true,f:{...c.f},w:waits(a.p_who,a.p_id),at:null,stock:a.p_who==='item'&&stock(a.p_id),ops:mine(a.p_who,a.p_id).filter((x)=>x.status!=='cancelled').reverse().map((x)=>({id:x.id,status:x.status,set:x.args.set,mode:x.args.mode||null,why:x.why,done_at:x.done_at||null}))}};
 R.ar_card_request=(a)=>{
  (window.__cardAsks=window.__cardAsks||[]).push(JSON.parse(JSON.stringify(a)));const had=T.ar_item_ops.find((x)=>x.client_id===a.p_client);if(had)return {ok:true,id:had.id,dup:true};
  const c=card(a.p_who,a.p_id);if(!c)return {ok:false,error:'card'};const w=waits(a.p_who,a.p_id),now=(f)=>String(f in w?w[f]:c.f[f]||'');let set={};
  if(a.p_set.price&&mine(a.p_who,a.p_id).some((x)=>x.status==='failed'&&x.args.mode==='copy'))return {ok:false,error:'copy_waits'};
  for(const [f,[from,to]] of Object.entries(a.p_set)){if(from!==now(f)&&!(from===String(c.f[f]||'')&&!['tel','refs','gen','comp'].includes(f)))return {ok:false,error:'changed',field:f,now:now(f)};set[f]=[String(c.f[f]||''),to];if(f==='name'&&T.ar_card_fields.some((x)=>x.who===a.p_who&&x.id!==a.p_id&&x.f.name===to))return {ok:false,error:'taken',field:f}}
  if(a.p_who==='item'&&stock(a.p_id)){if(set.units)return {ok:false,error:'units_stock'};if(set.price&&!a.p_mode)return {ok:false,error:'price_way'}}
  const m=mine(a.p_who,a.p_id);if(m.some((x)=>x.status==='running'))return {ok:false,error:'running'};for(const x of m)if(x.status==='pending'){if(x.args.mode!=='copy')set={...x.args.set,...set};x.status='cancelled';x.result={in:T.ar_item_ops.length+1}}
  for(const [f,[from,to]] of Object.entries(set))if(from===to)delete set[f];if(!Object.keys(set).length)return {ok:true,id:m[m.length-1].id,status:'cancelled',set};
  const id=T.ar_item_ops.length+1;T.ar_item_ops.push({id,client_id:a.p_client,kind:'card',item_id:a.p_id,item_name:c.f.name,qty:1,args:{who:a.p_who,set,...(a.p_mode==='copy'?{mode:'copy'}:{})},status:'pending',why:null});return {ok:true,id,status:'pending',set}};
});
