// «أجزا» (2026-12-25): كل رد من الدفتر المقلّد بيتأخر 180 ملّي ثانية، والكتابة والضغط بسرعة الاختبار. بيطلّع الشاشة اللي رد متأخر فيها بيمسح
// اللي اتكتب، أو بيشيل المؤشر، أو بيقول «مفيش» قبل ما القايمة توصل. بيتحمّل بـ node -r (agza-slow.spec.cjs).
const pw=require('playwright'),orig=pw.chromium.launch.bind(pw.chromium);
const wrap=o=>{const r=o.route.bind(o);o.route=(u,h,x)=>r(u,async rt=>{if(/\/rest\/v1\//.test(rt.request().url()))await new Promise(k=>setTimeout(k,180));return h(rt)},x);return o};
pw.chromium.launch=async o=>{const b=await orig(o),nc=b.newContext.bind(b),np=b.newPage.bind(b);
  b.newContext=async x=>{const c=wrap(await nc(x)),p=c.newPage.bind(c);c.newPage=async()=>wrap(await p());return c};b.newPage=async x=>wrap(await np(x));return b};
