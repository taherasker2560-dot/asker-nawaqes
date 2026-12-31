// «🎤» until he is quiet (owner 2026-12-31): the pure part of ar/voice.js, when «تمام» ends the listening and what is left of the words. Made-up words only.
const assert=require('assert');const {join,done}=require('../ar/voice.js');
assert.equal(join('سيبها','كمل'),'سيبها كمل');
// not the last word = goes on
assert.equal(done('','مبيعات النهارده كام'),null);
assert.equal(done('','تمام كده زود واحد'),null);
assert.equal(done('','التمام'),null);
// on its own, after what he said: the end, and not written
assert.equal(done('مبيعات النهارده كام','تمام'),'مبيعات النهارده كام');
assert.equal(done('مبيعات النهارده كام','تمام.'),'مبيعات النهارده كام');
// inside a sentence it is part of what he means: it ends the listening and stays
assert.equal(done('','الحساب ده تمام'),'الحساب ده تمام');
assert.equal(done('اول جملة','و الباقي تمام؟'),'اول جملة و الباقي تمام؟');
// all he said is «تمام»: an answer
assert.equal(done('','تمام'),'تمام');
console.log('voice until quiet: ok');
