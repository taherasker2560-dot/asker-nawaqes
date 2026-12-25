// «أجزا» (2026-12-25): نفس اختبارات الشاشات والدفتر بيرد متأخر (agza-slow-hook.cjs). الشاشات دي طلع فيها رد متأخر بيغيّر اللي على الشاشة.
const {spawn}=require('node:child_process'),path=require('node:path');
const LIST=['stock-screens','files','unpaid','hdsale','cash-customers','pf-options'];
const one=s=>new Promise(ok=>{const t=Date.now(),p=spawn(process.execPath,['-r',path.join(__dirname,'agza-slow-hook.cjs'),path.join(__dirname,`agza-${s}.spec.cjs`)],{env:process.env});let out='';
  p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',c=>{console.log(`${c?'FAIL':'ok'} ${s} (slow book) ${Math.round((Date.now()-t)/1000)}s`+(c?'\n'+out.slice(0,2500):''));ok(c)})});
(async()=>{let i=0,bad=0;const lane=async()=>{while(i<LIST.length)if(await one(LIST[i++]))bad++};await Promise.all([lane(),lane()]);
  if(bad){console.error('FAIL: '+bad+' of '+LIST.length+' with a slow book');process.exitCode=1}else console.log('PASS: agza screens with a slow book')})();
