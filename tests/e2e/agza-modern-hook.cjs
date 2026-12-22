// node -r ./tests/e2e/agza-modern-hook.cjs <spec>: نفس الاختبار، بس كل صفحة بتفتح بالتصميم «عصري» (إلا لو الاختبار نفسه اختار شكل).
// agza-modern-same.spec.cjs بيشغّل بيه اختبارات البيع كلها على «عصري». الاختبار بيعرف من process.env.AGZA_DESIGN==='modern'
process.env.AGZA_DESIGN='modern';
const pw=require('playwright'),KEY='agza.device.look';
const orig=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async o=>{const b=await orig(o),nc=b.newContext.bind(b);
  b.newContext=async x=>{const c=await nc(x);await c.addInitScript(([k,mode])=>{try{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({v:2,skin:'blue',opacity:0,multi:true,tips:true,design:'modern',mode,color:'calmsky',own:'#217bab',touch:'gold'}))}catch(e){}},[KEY,process.env.MD_MODE||'light']);return c};
  b.newPage=async x=>(await b.newContext(x)).newPage();return b};
