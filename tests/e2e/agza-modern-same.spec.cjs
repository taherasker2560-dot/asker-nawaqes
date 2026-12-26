// «أجزا» (2026-12-22): اختبارات البيع والمشتريات نفسها، بس على التصميم «عصري» (agza-modern-hook.cjs). الشاشات دي ترتيبها في «عصري»
// مختلف عن «كلاسيك»، فكل مفتاح وكل خطوة بيتجربوا في التصميمين. الاختبار اللي بيقيس شكل «كلاسيك» نفسه (برواز، سحب الشباك) بيتخطى السطر ده بـ MODERN.
// باقي الشاشات نفس الترتيب في التصميمين، وagza-modern-parity بيقارن اللي باين فيها كلها.
const {spawn}=require('node:child_process'),path=require('node:path');
const LIST=['sales','purchases','books','voice','quotes','offers','sale-vat','hdsale','usage','finddoc','find'];   // الطويل الأول
const one=s=>new Promise(ok=>{const t=Date.now(),p=spawn(process.execPath,['-r',path.join(__dirname,'agza-modern-hook.cjs'),path.join(__dirname,`agza-${s}.spec.cjs`)],{env:process.env});let out='';
  p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',c=>{console.log(`${c?'FAIL':'ok'} ${s} (modern) ${Math.round((Date.now()-t)/1000)}s`+(c?'\n'+out.slice(0,2500):''));ok(c)})});
(async()=>{let i=0,bad=0;const lane=async()=>{while(i<LIST.length)if(await one(LIST[i++]))bad++};await Promise.all([lane(),lane(),lane()]);
  if(bad){console.error('FAIL: '+bad+' of '+LIST.length+' in the modern design');process.exitCode=1}else console.log('PASS: agza sale and purchase tests in the modern design')})();
