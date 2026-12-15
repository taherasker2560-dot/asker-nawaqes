// TEMPORARY (stress branch only): logs, before each key press and click, what has the focus and which popups are open,
// plus page errors and console errors, so a flaky failure in CI shows what the page looked like. Not part of the real tests.
const pw=require('playwright');
const desc=()=>{const a=document.activeElement;const d=e=>e?(e.tagName+(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.split(' ').slice(0,2).join('.'):'')):'none';
  return {active:d(a),pops:[...document.querySelectorAll('.sa-shade .sa-pop,.ph-view,.it-ask,.ag-upd')].map(e=>(e.getAttribute('data-name')||e.className)).join(','),
    msg:((document.querySelector('[role="status"]:not(:empty)')||{}).textContent||'').slice(0,80)}};
const log=(...a)=>process.stderr.write('[diag] '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')+'\n');
const origLaunch=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async(...args)=>{const b=await origLaunch(...args);const nc=b.newContext.bind(b);
  b.newContext=async(...a)=>{const c=await nc(...a);const np=c.newPage.bind(c);
    c.newPage=async(...x)=>{const p=await np(...x);
      p.on('pageerror',e=>log('pageerror',e.message));p.on('console',m=>{if(m.type()==='error')log('console',m.text().slice(0,200))});
      const kb=p.keyboard,press=kb.press.bind(kb);kb.press=async(k,o)=>{try{log('press',k,await p.evaluate(desc))}catch(e){}return press(k,o)};
      const click=p.click.bind(p);p.click=async(s,o)=>{try{log('click',s,await p.evaluate(desc))}catch(e){}return click(s,o)};
      return p};
    return c};
  return b};
