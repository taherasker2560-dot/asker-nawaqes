// TEMPORARY (stress branch only): logs, around each key press and click, what has the focus, which popups are open, what is under
// the click point before and after, and every layout shift / scroll / font load since the last action. Not part of the real tests.
const pw=require('playwright');
const INIT=()=>{window.__dg=[];const t0=performance.now(),push=s=>window.__dg.push(Math.round(performance.now()-t0)+' '+s);
  try{new PerformanceObserver(l=>l.getEntries().forEach(e=>push('shift '+e.value.toFixed(3)+' '+(e.sources||[]).map(s=>{const n=s.node;return (n&&n.nodeType===1?(n.tagName+(n.id?'#'+n.id:'')+'.'+String(n.className).split(' ')[0]):'?')+' '+JSON.stringify([s.previousRect.y,s.currentRect.y])}).join(' | ')))).observe({type:'layout-shift',buffered:true})}catch(e){}
  document.addEventListener('scroll',e=>{const n=e.target;push('scroll '+(n===document?'document':(n.tagName+'.'+String(n.className).split(' ')[0]))+' '+(n.scrollTop!=null?n.scrollTop:''))},true);
  if(document.fonts){document.fonts.addEventListener('loading',()=>push('font loading'));document.fonts.addEventListener('loadingdone',e=>push('font done '+e.fontfaces.map(f=>f.family+' '+f.unicodeRange.slice(0,12)).join(',')))}
  document.addEventListener('focusin',e=>{const n=e.target;push('focus '+n.tagName+(n.id?'#'+n.id:'')+'.'+String(n.className).split(' ')[0])},true);};
const desc=()=>{const a=document.activeElement;const d=e=>e?(e.tagName+(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.split(' ').slice(0,2).join('.'):'')):'none';
  const out={active:d(a),pops:[...document.querySelectorAll('.sa-shade .sa-pop,.ph-view,.it-ask,.ag-upd')].map(e=>(e.getAttribute('data-name')||e.className)).join(','),
    msg:((document.querySelector('[role="status"]:not(:empty)')||{}).textContent||'').slice(0,60),ev:(window.__dg||[]).splice(0)};return out};
const at=(sel)=>{const e=document.querySelector(sel);if(!e)return 'missing';const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);
  return {rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],hit:h?(h.tagName+(h.id?'#'+h.id:'')+'.'+String(h.className).split(' ')[0]+(e.contains(h)?' (inside)':' (OUTSIDE)')):'none'}};
const log=(...a)=>process.stderr.write('[diag] '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')+'\n');
const origLaunch=pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch=async(...args)=>{const b=await origLaunch(...args);const nc=b.newContext.bind(b);
  b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(INIT);const np=c.newPage.bind(c);
    c.newPage=async(...x)=>{const p=await np(...x);
      p.on('pageerror',e=>log('pageerror',e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|ERR_FAILED/.test(m.text()))log('console',m.text().slice(0,200))});
      const kb=p.keyboard,press=kb.press.bind(kb);kb.press=async(k,o)=>{try{log('press',k,await p.evaluate(desc))}catch(e){}return press(k,o)};
      const click=p.click.bind(p);p.click=async(s,o)=>{try{log('click',s,await p.evaluate(desc),'before',await p.evaluate(at,s))}catch(e){}
        const r=await click(s,o);try{log('after click',s,await p.evaluate(at,s),await p.evaluate(desc))}catch(e){}return r};
      return p};
    return c};
  return b};
