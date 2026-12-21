// The store reads the owner's photo edits (ar_store_edits) in pages, only the rows that change a photo or a text (owner 2026-12-21:
// «طالما ظهر فى الموقع يظهر فى الكل»). The server hands out 1,000 rows at most per read, and the table also holds the «تمام» rows, so one
// plain read showed the store about half of the photos. Made-up items only: the repository is public.
const {run,assert}=require('./harness.cjs');
const ITEMS=[
 {id:1060,name:'PANADOL EXTRA 24 TAB',arabic_name:'بانادول إكسترا',status:'available',price:66.7,cat:'pain_fever',needs_rx:false,is_listed:true,popular_rank:1},
 {id:24564,name:'HERO BABY 2 MILK',arabic_name:'هيرو بيبي ٢ لبن',status:'available',price:284,cat:'baby',needs_rx:false,is_listed:true,popular_rank:2},
];
run('Store photo edits: the rows are read in pages and only the ones that change a photo, so an edit after many «تمام» rows still shows',async({page,base})=>{
 const fillers=Array.from({length:1300},(_,i)=>({item_id:70000+i,img:null,img_off:false,descr:null,desc_off:false,photo_ok_at:'2026-12-01T10:00:00Z'}));
 const edits=[...fillers,{item_id:1060,img:'e/1060-abc123.jpg',img_off:false,descr:null,desc_off:false},{item_id:24564,img:null,img_off:true,descr:null,desc_off:false}];
 await page.evaluate(([items,edits])=>{localStorage.setItem('__fakeTables',JSON.stringify({ar_store_items:items,ar_store_edits:edits}));localStorage.removeItem('asker_store_cart')},[ITEMS,edits]);
 await page.goto(base+'store.html#search');
 await page.waitForSelector('#q');
 await page.fill('#q','بانادول');
 await page.waitForSelector('#results .item .thumb img');
 await page.waitForFunction(()=>{const i=document.querySelector('#results .item .thumb img');return i&&/ar-store-img\/e\/1060-abc123\.jpg$/.test(i.getAttribute('src'))},null,{timeout:8000});
 const off=await page.evaluate(()=>{const e=window.__tables&&window.__tables.ar_store_edits;return e?e.length:null});
 assert.ok(off===null||off>1000,'the test table holds more rows than one server read hands out');
});
