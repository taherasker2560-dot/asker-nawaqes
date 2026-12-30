// «الأصناف» in a customer's account (owner 2026-12-30): the pure half of ar/account-items.js. The sections (the stock count's names; the customer's own words for the
// pharmacy's shelves), the names without «ملغى», packs and units in words, the times, the search, the order, and every text in English for both pages.
const assert=require('node:assert/strict');
const L=require('../ar/account-items.js'),C=require('../ar/count.js');
assert.deepEqual(L.SECS,C.SEC_AR,'the same section names as the stock count');
// his screen: PharmaFly's sections; the customer's page: the loose strips are tablets, the shelves have a name he understands
assert.equal(L.secOf(133,true),133);assert.equal(L.secOf(133,false),3);assert.equal(L.secName(122,true),'التلاجة');assert.equal(L.secName(122,false),'أدوية التلاجة');assert.equal(L.secName(3,false),'أقراص وكبسول');
for(const s of [undefined,null,0,124,'x']){assert.equal(L.secOf(s,true),L.REST);assert.equal(L.secName(L.secOf(s,true),true),'أصناف تانية')}
for(const [a,b] of [['ANTODINE 3 AMP ملغى','ANTODINE 3 AMP'],['لاغى','صنف قديم'],['ملغي','صنف قديم'],['DANSET 4MG 3AMPقديم','DANSET 4MG 3AMP'],['  PANADOL   EXTRA ','PANADOL EXTRA'],['',  'صنف قديم']])assert.equal(L.cleanName(a),b);
// the old card and the new one are one item: the live card gives the name, the picture and the section; two items that only share «لاغى» stay two
const m=L.merge([{n:'DROPS 5ML قديم',i:1,s:84,q:3,v:30,c:3,r:1,at:'2026-05-01'},{n:'TAB',i:9,q:1,c:9,at:'2026-01-01'},{n:'DROPS 5ML',i:2,s:85,ar:'نقط',l:1,q:2,v:25,c:2,at:'2026-11-01'},{n:'لاغى',i:3,q:1,c:1,at:'2026-02-01'},{n:'ملغى',i:4,q:1,c:1,at:'2026-03-01'}]);
assert.deepEqual(m.map(x=>[x.i,x.names.length]),[[9,1],[2,2],[4,1],[3,1]]);assert.deepEqual([m[1].n,m[1].s,m[1].ar,m[1].l,m[1].q,m[1].v,m[1].c,m[1].r,m[1].at],['DROPS 5ML',85,'نقط',1,5,55,5,1,'2026-11-01']);
assert.equal(L.merge([{n:'A',c:1,at:'1'},{n:'A قديم',c:1,at:'2'}])[0].n,'A','whichever comes first');
assert.deepEqual(L.merge([{n:'D  X قديم',i:1,c:2,q:2,k:3,at:'1'},{n:'D  X',i:2,l:1,c:1,q:0.6667,k:1,at:'2'}]).map(x=>[x.i,x.l,x.k,L.qtyText(x.q,x.k)]),[[2,1,3,'2 علبة و2 وحدة']],'two spaces in the live name; the finer count of units');
for(const [it,y] of [[{c:2,q:0,r:3},true],[{c:1,q:0.0001,r:1},true],[{c:0,q:-1,r:1},false],[{c:1,q:-0.3333,r:1.3333},false]])assert.equal(L.allBack(it),y);
assert.equal(L.merge(['A','B','C','D'].map(n=>({n,c:1,at:'1'}))).map(x=>x.n).join(''),'ABCD','equal ones stay in their order');
// packs of k parts → words
for(const [q,k,t] of [[6,1,'6 علب'],[1,1,'1 علبة'],[12,1,'12 علبة'],[2.3333,3,'2 علبة و1 وحدة'],[0.3333,3,'1 وحدة'],[2.9999,3,'3 علب'],[-1,1,'1 علبة'],[1.5,1,'1.5 علبة'],[0,1,'0 علبة'],[0.5,2,'1 وحدة'],[4.5,0,'4.5 علب']])assert.equal(L.qtyText(q,k),t,q+'/'+k);
for(const [c,t] of [[1,'مرة'],[2,'مرتين'],[5,'5 مرات'],[10,'10 مرات'],[11,'11 مرة'],[0,'']])assert.equal(L.timesText(c),t);
for(const [n,t] of [[1,'صنف واحد'],[2,'صنفين'],[7,'7 أصناف'],[40,'40 صنف']])assert.equal(L.countText(n),t);
assert.equal(L.dayText('2026-12-22T18:05:00',2026),'22/12');assert.equal(L.dayText('2025-12-02T18:05:00',2026),'2/12/2025');assert.equal(L.dayText('2026-12-22T18:05:00'),'22/12/2026');assert.equal(L.dayText(null,2026),'');
assert.equal(L.money(1234.5),'1,234.50');assert.equal(L.money(0.001),'0');assert.equal(L.cash(20),'20 ج');assert.equal(L.cash(-20.5),'\u200e-20.50 ج');
// the search: Arabic letters as people write them, any order of words, Arabic or English name
const it={n:'PANADOL EXTRA 24 TAB',ar:'بنادول إكسترا ٢٤ قرص'};
for(const q of ['بنادول','اكسترا بنادول','panadol','extra 24','24 قرص',''])assert.ok(L.matches(it,q),q);assert.ok(!L.matches(it,'بنادول شراب'));assert.ok(L.matches({n:'X'},'x'));
// the sections: the fullest first, no section last, the items in the order they came, the money added
const items=[{n:'A',s:3,v:10},{n:'B',s:8,v:5},{n:'C',v:1},{n:'D',s:3,v:-2},{n:'E',v:1},{n:'F',v:1},{n:'G',s:133,v:4}];
let g=L.group(items,{own:true});assert.deepEqual(g.all.map(x=>[x.sec,x.items.map(i=>i.n).join(''),x.v]),[[3,'AD',8],[8,'B',5],[133,'G',4],[L.REST,'CEF',3]]);assert.equal(g.n,7);assert.equal(g.v,20);
g=L.group(items,{own:false});assert.deepEqual(g.all.map(x=>x.items.map(i=>i.n).join('')),['ADG','B','CEF']);
assert.deepEqual(L.group(items,{own:true,sec:8}).shown.map(x=>x.sec),[8]);g=L.group(items,{own:true,q:'b',sec:3});assert.equal(g.n,1);assert.deepEqual(g.shown,[]);assert.deepEqual(L.group([],{}).all,[]);
// English: every text of both pages comes out with no Arabic letter
const AR=/[؀-ۿ]/;global.window=global;
for(const [file,own] of [['../ar/i18n-en.js',true],['../store/i18n-en-store.js',false]]){
 require(file);require('../ar/i18n.js');const I=global.AskerI18n;I._use(global.AskerEN);
 const secs=[...Object.keys(L.SECS).map(Number),L.REST].filter(s=>s===L.REST||L.secOf(s,own)===s).map(s=>L.secName(s,own));
 const texts=[...Object.entries(L.TEXTS).filter(([k])=>k!=='money'&&(own?k!=='again':true)).map(([,t])=>t.replace('{0}','5')),...secs,...[[2.3333,3],[4.3333,3],[1,1],[4,1],[0.3333,3]].map(([q,k])=>L.qtyText(q,k)),...[1,2,5,40].map(L.countText),...[1,2,5,40].map(L.timesText),'1,234.50 ج',L.cash(-20),'اعرض كمان (باقي 40)',own?'🧾 الأصناف':'أصنافي'];
 assert.deepEqual(texts.filter(t=>AR.test(I.translate(t))).map(t=>t+' → '+I.translate(t)),[],file);
 assert.equal(I.translate('2 علبة و1 وحدة'),'2 packs and 1 unit');assert.equal(I.translate('5 مرات'),'5 times');assert.equal(I.translate('آخر مرة 22/12'),'Last: 22/12');
}
console.log('account-items ok');
