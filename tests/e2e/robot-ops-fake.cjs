// The server's part of the robot's operations (ar_item_ops: ar_item_op_request / ar_item_op_act), as it answers; the limit of a customer as migration 202701012000 does. For the tests only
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
});
