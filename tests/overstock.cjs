// «📦 الأوفر ستوك» (owner 2026-12-29): the pure part of ar/overstock.js: reading the server's answer, the list of one choice, the search, the record's line,
// the English. The server's rule itself is in tests/overstock-migration.cjs. Made-up items and numbers.
const assert=require('node:assert/strict');
global.window=global;
const O=require('../ar/overstock.js');
require('../ar/i18n-en.js');require('../ar/i18n.js');const I=global.AskerI18n;I._use(global.AskerEN);

// junk is «no data», never zeros
for(const junk of [null,5,'x',{},{rows:5}])assert.equal(O.parse(junk),null);

const d=O.parse({day:'2026-03-10',data_at:'2026-03-10 09:00:00',total:1000,
 rows:[[1,'SMALL',null,20,36,2,'2027-05-01',10,8,0],[2,'BIG ONE','كبير',9,3,100,null,7,6,5],[3,'MID',null,4.5,0,50,'2028-01-01',3,0,0],['bad']],
 days:[['2026-03-08',900,500,4,400,3,100,1],['2026-03-09',950,800,4,700,3,400,1],['2026-03-10',1000,1,1,1,1,1,1],['nonsense']]});
assert.equal(d.rows.length,3);assert.equal(d.days.length,3);
assert.equal(d.rows[1].exp,'');
// the most expensive first, and only what is over for that choice
const one=O.view(d,1),two=O.view(d,2),three=O.view(d,3);
assert.deepEqual([one.list.map((x)=>x.name),one.value,one.count],[['BIG ONE','MID','SMALL'],870,3]);
assert.deepEqual([two.list.map((x)=>x.name),two.value,two.count],[['BIG ONE','SMALL'],616,2]);
assert.deepEqual([three.value,three.count],[500,1]);
assert.deepEqual(O.find(one.list,'one big').map((x)=>x.name),['BIG ONE']);
assert.deepEqual(O.find(one.list,'كبير').map((x)=>x.name),['BIG ONE']);
assert.equal(O.find(one.list,'zzz').length,0);assert.equal(O.find(one.list,'  ').length,3);
// the line: the days before today as they were recorded, then this moment's figure (today's record is not used)
assert.deepEqual(O.series(d,2,616),[{day:'2026-03-08',value:400},{day:'2026-03-09',value:700},{day:'2026-03-10',value:616}]);
const p=O.points(O.series(d,2,616),320,90,10);
assert.ok(p[0][0]>p[1][0]&&p[1][0]>p[2][0],'the oldest day is on the right');
assert.ok(p[1][1]<p[2][1]&&p[2][1]<p[0][1],'a higher value is drawn higher');
assert.deepEqual(O.points([{value:5},{value:5}],320,90,10).map((x)=>x[1]),[45,45]);
assert.deepEqual([O.expText('2028-02-01'),O.expText(''),O.shortDay('2026-03-08')],['02/2028','—','08/03']);
// every text of the page has its English
for(const w of O.WORDS)assert.ok(!/[\u0600-\u06FF]/.test(I.translate(w)),'no English for: '+w);
console.log('overstock: ok');
