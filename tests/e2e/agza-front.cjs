// أجزا بقت بتفتح كذا شاشة مع بعض (2026-12-21)، فالصفحة فيها كذا شباك في نفس الوقت. اختبارات الشاشات بتشتغل زي اللي قاعد على الجهاز:
// على الشباك اللي قدام. front(page) = نفس الصفحة، بس أي بحث عن عنصر (page.click، page.textContent، document.querySelector جوه evaluate…)
// بيتخطى اللي في الشبابيك اللي ورا (.ag-slot:not(.on)). الاختبار اللي عن الشبابيك نفسها (agza-windows) بيستعمل الصفحة زي ما هي.
const OFF=':not(.ag-slot:not(.on) *)';
const BY_SEL=['click','dblclick','fill','type','press','focus','hover','check','uncheck','tap','textContent','innerText','innerHTML','inputValue','getAttribute','isVisible','isHidden','isEnabled','isDisabled',
  'isChecked','isEditable','selectOption','setInputFiles','waitForSelector','$','$$','$eval','$$eval','locator','dispatchEvent'];
const BY_FN=['evaluate','waitForFunction','evaluateHandle'];
function parts(s){const out=[];let d=0,q='',b='';
  for(const c of s){if(q){if(c===q)q='';b+=c;continue}if(c==='"'||c==="'"){q=c;b+=c;continue}
    if('([' .includes(c))d++;else if(')]'.includes(c))d--;if(c===','&&!d){out.push(b);b=''}else b+=c}
  out.push(b);return out}
function sel(s){if(typeof s!=='string'||/^(text|xpath|id|role)=|^\/\/|>>/.test(s))return s;return parts(s).map(x=>x.replace(/\s+$/,'')+OFF).join(',')}
const HEAD=`const __d=window.document,__in=e=>!e.closest('.ag-slot:not(.on)'),document=new Proxy(__d,{set(t,k,v){t[k]=v;return true},get(t,k){
  if(k==='querySelector')return s=>Array.from(t.querySelectorAll(s)).find(__in)||null;
  if(k==='querySelectorAll')return s=>Array.from(t.querySelectorAll(s)).filter(__in);
  if(k==='getElementById')return i=>Array.from(t.querySelectorAll('#'+CSS.escape(i))).find(__in)||null;
  const v=t[k];return typeof v==='function'?v.bind(t):v}});`;
function fn(f){return typeof f==='function'?new Function('return (__a)=>{'+HEAD+'return ('+f.toString()+')(__a)}')():f}
// window.print() الحقيقية بتضيّع أي دوسة تيجي وهي شغالة (اتقاست: 1 من 360)، فالاختبار كان بيقع بالصدفة والجهاز مزحوم. هنا مابتطبعش حاجة؛ والاختبار اللي عنده بديل خاص بيه بيفضل بديله
const noPrint=()=>{if(/\[native code\]/.test(Function.prototype.toString.call(window.print)))window.print=()=>{}};
module.exports=page=>{page.addInitScript(noPrint).catch(()=>{});return new Proxy(page,{get(t,k){const v=t[k];if(typeof v!=='function')return v;
  if(BY_SEL.includes(k))return (s,...a)=>v.call(t,sel(s),...a);
  if(BY_FN.includes(k))return (f,...a)=>v.call(t,fn(f),...a);
  return v.bind(t)}})};
