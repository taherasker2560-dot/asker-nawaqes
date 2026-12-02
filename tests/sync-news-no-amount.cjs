// Migration 202612021500 (ar_sync_news no amount): the phone says the news OUT LOUD where customers stand, so a store
// order is said without its amount (owner 2026-12-02: «قيمه الفواتير و الربح المتوقع … مينفعش العملا يسمعوها دى اسرار شغل»).
// Static check: this migration and every later one that redefines ar_sync_news carry no «جنيه» and no order total in SQL.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..','supabase','migrations');
const sqlOnly=s=>s.split('\n').map(l=>l.replace(/--.*$/,'')).join('\n');
const mine='202612021500_ar_sync_news_no_amount.sql';
const src=fs.readFileSync(path.join(dir,mine),'utf8');
assert.match(src,/CREATE OR REPLACE FUNCTION public\.ar_sync_news\(p_key text, p_peek boolean DEFAULT false\)/,'redefines ar_sync_news with the live signature');
assert.match(sqlOnly(src),/jsonb_array_length\(o\.items\) \|\| ' صنف'/,'the store order still says how many items');
assert.match(sqlOnly(src),/'طلب جديد من الموقع رقم '/,'the store order sentence is still there');
assert.match(sqlOnly(src),/'، ومعاه روشتة'/,'the prescription note is kept');
const later=fs.readdirSync(dir).filter(f=>f>='202612021500'&&f.endsWith('.sql')).sort();
let checked=0;
for(const f of later){
  const s=sqlOnly(fs.readFileSync(path.join(dir,f),'utf8'));
  if(!/function\s+public\.ar_sync_news\s*\(/i.test(s))continue;
  checked++;
  assert.ok(!s.includes('جنيه'),f+': the phone must not say an amount («جنيه»)');
  assert.ok(!/to_char\(\s*o\.total/.test(s),f+': the phone must not say the order total');
}
assert.ok(checked>=1);
console.log('ok: ar_sync_news says no amount ('+checked+' migration'+(checked>1?'s':'')+' checked)');
