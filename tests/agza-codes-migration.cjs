// «أكواد أجزا» (owner 2026-12-30): migration 202612302230_ar_agza_codes on an in-memory Postgres. The message a pharmacy sends is read, the 10 digits are the ones the
// device expects (checked against node's own secp160r1), only the owner gets them, and a device that comes back after a removal is known. Made-up names only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-0000000000f1',B='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex'),b32=(v,n)=>{let r='';for(let i=0;i<n;i++){r=B[Number(v%32n)]+r;v/=32n;}return r;};
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA public, auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;`);
 const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','202612302230_ar_agza_codes.sql'),'utf8');
 await db.exec(sql);const pub=(await db.query('select pub from public.ar_agza_key')).rows[0].pub;
 await db.exec(sql);assert.equal((await db.query('select pub from public.ar_agza_key')).rows[0].pub,pub,'applied twice: the same key');assert.match(pub,/^[0-9a-f]{80}$/);
 const as=async(who,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='device'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const code=async(p,who='owner')=>(await as(who,'select public.ar_agza_code($1) r',[p]))[0].r;
 // a device: a key for one request, the code it shows, and the reply it will accept
 const ask=(device,kind)=>{const e=crypto.createECDH('secp160r1');e.generateKeys();const x=BigInt('0x'+e.getPublicKey('hex').slice(2,42)),c=b32(x,32)+device+B[kind],k=c+b32(BigInt(parseInt(sha(c).slice(0,3),16)>>2),2);
  const s=e.computeSecret(Buffer.from('04'+pub,'hex')).toString('hex').padStart(40,'0').slice(-40),reply=(t)=>(BigInt('0x'+sha(s+'|'+k+'|'+t).slice(0,15))%10000000000n).toString().padStart(10,'0');return {code:k,reply,shown:k.match(/.{4}/g).slice(0,5).join('-')+'\n'+k.match(/.{4}/g).slice(5).join('-')};};
 // the message itself is the one the program writes (agza/app/lock.js), whole and as it goes in the square for the camera
 const box={AGZA_EDITION:{product:true,wa:''},addEventListener(){}};require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'..','agza','app','lock.js'),'utf8'),{window:box,document:{addEventListener(){}},setInterval(){},setTimeout(){}});
 const msg=(a,o,short)=>box.AgzaLock.message(Object.assign({code:a.code,why:[],device:a.code.slice(32,37)},o),short);

 // ---------- the message ----------
 const a=ask('7KD2M',9),full={pharmacy:'صيدلية التجربة',phone:'01000000123',why:['trial','maint'],who:'مندوب التجربة',at:new Date(2026,11,30,20,10).toISOString(),what:'نسخة احتياطية، فحص الدفتر'},t=msg(a,full);
 let r=await code({do:'look',text:t});
 assert.deepEqual([r.code,r.device,r.kind,r.reasons,r.pharmacy,r.phone,r.who,r.asked,r.what],[a.code,'7KD2M','open',['trial','maint'],'صيدلية التجربة','01000000123','مندوب التجربة','2026-12-30 20:10','نسخة احتياطية، فحص الدفتر']);assert.equal(r.reply,undefined);
 {const q=await code({do:'look',text:msg(a,full,true)});assert.deepEqual([q.code,q.pharmacy,q.phone,q.who,q.asked,q.what],[a.code,r.pharmacy,r.phone,r.who,r.asked,r.what],'the short one');}
 assert.equal((await code({do:'look',text:decodeURIComponent(encodeURIComponent('السلام عليكم\n'+t.replace(/\n/g,'\r\n')+'\r\nشكرا'))})).who,'مندوب التجربة','with a greeting around it, and Windows line ends');
 assert.equal((await code({do:'look',text:a.code.toLowerCase().replace(/0/g,'o').replace(/1/g,'l')})).code,a.code,'typed by hand: small letters, o and l');
 assert.equal((await code({do:'look',text:'\u2066'+a.shown.replace(/-/g,' ')+'\u2069'})).code,a.code);
 for(let i=0;i<40;i+=7){const w=a.code.slice(0,i)+(a.code[i]==='7'?'8':'7')+a.code.slice(i+1),e=(await code({do:'look',text:w})).error;assert.ok(e,'one wrong letter at '+i);}
 assert.match((await code({do:'look',text:'صباح الخير'})).error,/مفيش كود/);assert.match((await code({do:'look',text:t.slice(0,-6)})).error,/مفيش كود|ناقص/);
 assert.match((await code({do:'look',text:ask('7KD2M',18).code})).error,/أحدث/);assert.match((await code({do:'look',text:ask('7KD2M',0).code})).error,/أحدث/);
 // ---------- the reply ----------
 assert.match((await code({do:'reply',text:t})).error,/اختار النسخة/);
 r=await code({do:'reply',text:t,edition:'standalone'});assert.equal(r.reply,a.reply('S'));assert.match(r.reply,/^\d{10}$/);
 assert.equal((await code({do:'reply',text:t,edition:'standalone'})).reply,r.reply);assert.equal((await code({do:'look',text:t})).reply,r.reply,'opened again: the reply he gave');
 r=await code({do:'reply',text:t,edition:'cloud'});assert.equal(r.reply,a.reply('C'));assert.notEqual(r.reply,a.reply('S'));
 assert.equal((await db.query('select count(*)::int n from public.ar_agza_codes')).rows[0].n,1);
 for(let i=0;i<10;i++){const x=ask('AB12Z',(i%15)+1);assert.equal((await code({do:'reply',text:x.shown,edition:'standalone'})).reply,x.reply('S'));}
 // a password: no version to pick, its own reply, and the phone this device had before
 const w=ask('7KD2M',16);r=await code({do:'reply',text:msg(w,{pharmacy:'صيدلية التجربة',phone:'01099999999',why:['owner']})});
 assert.deepEqual([r.kind,r.reply,r.phone,r.phone_known,r.edition],['owner',w.reply('P'),'01099999999','01000000123',null]);assert.equal(r.before.length,1);
 assert.equal((await code({do:'look',text:ask('7KD2M',17).shown})).kind,'maint');
 const l=await code({do:'list'});assert.equal(l.length,12);assert.equal(l[0].kind,'owner');
 // ---------- who may ----------
 for(const who of ['staff','device']) for(const q of ['list','look','reply']) await assert.rejects(()=>code({do:q,text:t,edition:'standalone'},who),/owner only|permission denied/);
 for(const tb of ['ar_agza_key','ar_agza_codes','ar_agza_devices']) for(const who of ['owner','staff','device']) await assert.rejects(()=>as(who,'select * from public.'+tb),/permission denied/);
 await assert.rejects(()=>as('owner',`select public.ar_agza_reply('${a.code}','S')`),/permission denied/);
 // ---------- a device says hello ----------
 const P=sha('machine 1'),I=()=>crypto.randomUUID(),hello=async(p,i,who='device')=>(await as(who,'select public.ar_agza_hello($1,$2,$3) r',[p,i,'1.0.1']))[0].r.known,i1=I(),i2=I();
 assert.equal(await hello(P,i1),false);assert.equal(await hello(P,i1),false,'the same installation again');assert.equal(await hello(P,i2),true,'installed again on it');assert.equal(await hello(sha('machine 2'),I()),false);
 const d=(await db.query('select * from public.ar_agza_devices where print=$1',[P])).rows[0];assert.equal(d.device,b32(BigInt('0x'+P.slice(0,7))>>3n,5));assert.equal(d.installs,2);
 await assert.rejects(()=>hello('x',i1),/bad request/);
 await db.query(`insert into public.ar_agza_devices(print,device,first_install,last_install) select encode(sha256(g::text::bytea),'hex'),'AAAAA',gen_random_uuid(),gen_random_uuid() from generate_series(1,298) g`);
 await assert.rejects(()=>hello(sha('machine 3'),I()),/try later/);assert.equal(await hello(P,i2),true,'a known one is always answered');
 console.log('agza codes migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
