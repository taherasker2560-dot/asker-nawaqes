// TEMPORARY (stress branch only): runs every agza browser test once with diag.cjs and prints the last lines of each failure.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..','..'),diag=path.join(__dirname,'diag.cjs');
const files=fs.readdirSync(path.join(root,'tests/e2e')).filter(f=>/^agza-.*\.spec\.cjs$/.test(f)&&(!process.env.ONLY||new RegExp(process.env.ONLY).test(f))).sort();
let failed=0,total=0;const rep=Number(process.env.REPEAT||1);
for(let k=0;k<rep;k++)for(const f of files){total++;const t0=Date.now(),r=spawnSync(process.execPath,['-r',diag,path.join('tests/e2e',f)],{cwd:root,encoding:'utf8',timeout:180000});
  const ok=r.status===0;if(!ok)failed++;console.log(`${ok?'ok  ':'FAIL'} ${f} (${Date.now()-t0} ms)`);
  if(!ok){const all=((r.stdout||'')+(r.stderr||'')).split('\n');const diagL=all.filter(l=>l.startsWith('[diag]'));const rest=all.filter(l=>!l.startsWith('[diag]'));
    console.log(diagL.slice(-30).join('\n'));console.log(rest.slice(-30).join('\n'))}}
console.log(`\n${total-failed} passed, ${failed} failed`);process.exit(failed?1:0);
