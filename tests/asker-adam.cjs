// Function asker-adam (owner 2026-11-17, «آدم 2»): Adam's fast brain. Gemini picks one tool, the code reads the bot's tables and
// writes the Egyptian answer; anything that records or sends goes to the laptop (handoff). Fake Supabase and Gemini; made-up data.
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'asker-adam', 'index.ts')).href);
  const KEY = 'a'.repeat(64), LAPTOP = 'b'.repeat(64), NOBODY = 'c'.repeat(64);
  const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', GEMINI_API_KEY: 'g' };
  const BAGS = { bags: { gs: [900], list: [
    { id: '2428', name: 'نواقص يوميه', items: [{ id: 501, name: 'ALFAZOL 40MG 14 TAB', have: 1, sold30: 33, need: 16 }, { id: 502, name: 'BETA SYRUP', have: 9, sold30: 30, need: 6 }] },
    { id: '2434', name: 'محمد احمد سرحان', items: [{ id: 503, name: 'TISSUE 700', have: 0, sold30: 34, need: 17 }] },
    { id: 'pv', name: 'نواقص كل الشركات', items: [] },
  ] } };
  const COMMANDS = { saved: null }, TALK = { saved: null };
  // what Gemini answers: a function call, plain text, an error
  function fake({ gemini = { call: null, text: null, status: 200 }, thinking400 = false, rows = {} } = {}) {
    const calls = [];
    const f = async (url, o = {}) => {
      calls.push({ url, o });
      const u = new URL(url);
      if (u.pathname === '/rest/v1/rpc/ar_adam_role') return new Response(JSON.stringify(({ [KEY]: 'phone', [LAPTOP]: 'laptop' })[JSON.parse(o.body).p_key] || null));
      if (u.pathname === '/storage/v1/object/asker-private/alerts/alerts.json') { assert.equal(o.headers.Authorization, 'Bearer service'); return new Response(JSON.stringify(BAGS)); }
      // «آدم 3»: the «لي» words he added by voice
      if (u.pathname === '/storage/v1/object/asker-private/adam/commands.json') {
        assert.equal(o.headers.Authorization, 'Bearer service');
        if (o.method === 'POST') { assert.equal(o.headers['x-upsert'], 'true'); COMMANDS.saved = JSON.parse(o.body); return new Response('{}'); }
        return COMMANDS.saved ? new Response(JSON.stringify(COMMANDS.saved)) : new Response('{"error":"not_found"}', { status: 400 });
      }
      // what was said before a sentence that went to the laptop
      if (u.pathname === '/storage/v1/object/asker-private/adam/talk.json') {
        assert.equal(o.headers.Authorization, 'Bearer service');
        if (o.method === 'POST') { assert.equal(o.headers['x-upsert'], 'true'); TALK.saved = JSON.parse(o.body); return new Response('{}'); }
        return TALK.saved ? new Response(JSON.stringify(TALK.saved)) : new Response('{"error":"not_found"}', { status: 400 });
      }
      if (u.pathname.startsWith('/rest/v1/')) {
        assert.equal(o.headers.Authorization, 'Bearer service', 'the bot is read with the service key');
        const t = u.pathname.slice(9);
        const r = rows[t] ? rows[t](u) : [];
        const h = { 'content-type': 'application/json' };
        if (o.headers.Prefer === 'count=exact') h['content-range'] = '0-' + (r.length - 1) + '/' + (rows[t + ':total'] || r.length);
        return new Response(JSON.stringify(r), { headers: h });
      }
      if (u.hostname === 'generativelanguage.googleapis.com') {
        const b = JSON.parse(o.body);
        if (thinking400 && b.generationConfig.thinkingConfig) return new Response('{"error":{"message":"thinking not supported"}}', { status: 400 });
        if (gemini.status !== 200) return new Response('{}', { status: gemini.status });
        const parts = gemini.calls ? gemini.calls.map((x) => ({ functionCall: x })) : gemini.call ? [{ functionCall: gemini.call }] : [{ text: gemini.text }];
        return new Response(JSON.stringify({ candidates: [{ content: { parts } }] }));
      }
      throw Error('unexpected ' + url);
    };
    f.calls = calls;
    return f;
  }
  const req = (body, key = KEY) => new Request('https://p.supabase.co/functions/v1/asker-adam', { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { 'x-adam-key': key } : {}) }, body: JSON.stringify(body) });
  const NOW = Date.UTC(2026, 10, 17, 10, 0, 0);   // the tests' «today»
  const ask = async (body, opts) => { const f = fake(opts); const r = await F.handle(req(body), env, f, NOW); return { r, j: await r.json(), f }; };
  const gem = (f) => f.calls.filter((c) => c.url.includes('generateContent'));

  // keys: only Adam's own devices
  let x = await ask({ text: 'سعر الفازول' }); assert.equal(x.r.status, 200);
  let r = await F.handle(req({ text: 'x' }, NOBODY), env, fake()); assert.equal(r.status, 401);
  r = await F.handle(req({ text: 'x' }, ''), env, fake()); assert.equal(r.status, 401);
  r = await F.handle(req({ text: '' }), env, fake()); assert.equal(r.status, 400);
  r = await F.handle(req({ text: 'ا'.repeat(401) }), env, fake()); assert.equal(r.status, 413);

  // «خلاص» ends the conversation at once, without Gemini
  x = await ask({ text: 'خلاص شكرا' });
  assert.equal(x.j.end, true); assert.equal(x.j.speak, 'تمام'); assert.equal(gem(x.f).length, 0);

  // item_info. The product names are searched in a catalog kept in the function (here: set by the test), scored against what was heard.
  F._setCatalog([
    F._cat(777, 'ALFAZOL 20MG 14 TAB', 'الفازول ٢٠ مجم ١٤ قرص', 50, true), F._cat(501, 'ALFAZOL 40MG 14 TAB', 'الفازول ٤٠ مجم ١٤ قرص', 20, true),
    F._cat(63228, 'ZURCAL VIAL', 'زوركال فيال', 51, true), F._cat(62386, 'ZURCAL 40MG 14 TAB', 'زوركال ٤٠ مجم ١٤ قرص', 12, true),
    F._cat(68432, 'PANADOL EXTRA 48 TAB', 'بانادول اكسترا ٤٨ قرص', 28, true), F._cat(4001, 'GAST-REG 125ML SUSP', 'جاست ريج ١٢٥ مل معلق', 40, true),
    F._cat(4002, 'GLYCERIN ROTEX SOAP', 'جليسرين روتكس صابون', 300, true), F._cat(4003, 'ARGININE CITRULLINE', 'ارجينين + سيترولين', 200, true),
    F._cat(9, 'ALFAZOL SYRUP', 'الفازول شراب', 1e9, false),
  ], NOW);
  const STOCK = {
    777: { name: 'ALFAZOL 20MG 14 TAB', arabic_name: 'الفازول ٢٠ مجم ١٤ قرص', price: 60, packs: 3, units: 0, parts: 14, exp_near: '2028-03-28' },
    501: { name: 'ALFAZOL 40MG 14 TAB', arabic_name: 'الفازول ٤٠ مجم ١٤ قرص', price: 95.5, packs: 1, units: 7, parts: 14, exp_near: '2026-12-28' },
    62386: { name: 'ZURCAL 40MG 14 TAB', arabic_name: 'زوركال ٤٠ مجم ١٤ قرص', price: 120, packs: 1, units: 0, parts: 14 },
    68432: { name: 'PANADOL EXTRA 48 TAB', arabic_name: 'بانادول اكسترا ٤٨ قرص', price: 116, packs: 64, units: 0, parts: 4 },
    4001: { name: 'GAST-REG 125ML SUSP', arabic_name: 'جاست ريج ١٢٥ مل معلق', price: 45, packs: 3, units: 0, parts: 1 },
  };
  const stockRow = (u) => { const id = Number((/item_id=eq\.(\d+)/.exec(u.search) || [])[1]); return STOCK[id] ? [{ item_id: id, ...STOCK[id] }] : []; };
  const storeRow = (u) => /id=eq\.9\b/.test(u.search) ? [{ id: 9, name: 'ALFAZOL SYRUP', arabic_name: 'الفازول شراب', price: 40 }] : [];
  const item = (name, want, more = {}) => ({ gemini: { call: { name: 'item_info', args: { name, ...(want ? { want } : {}) } }, status: 200 }, rows: { ar_stock: stockRow, ar_store_items: storeRow, ...more } });
  // by default only the name and the public price (he asks in front of customers: no stock, no purchase, no discount)
  x = await ask({ text: 'سعر الفازول 40', history: [{ who: 'me', text: 'آدم' }, { who: 'adam', text: 'أيوه' }] }, item('الفازول 40'));
  assert.equal(x.j.tool, 'item_info');
  assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه.', 'the strength he said comes first; only the price');
  assert.deepEqual(x.j.ctx, { item: { id: 501, name: 'الفازول ٤٠ مجم' } });
  assert.deepEqual(x.j.open, { q: 'ALFAZOL 40MG 14 TAB' });
  const g0 = JSON.parse(gem(x.f)[0].o.body);
  assert.equal(g0.contents.length, 3, 'the conversation goes to Gemini');
  assert.equal(g0.contents[1].role, 'model');
  assert.equal(g0.generationConfig.thinkingConfig.thinkingBudget, 0, 'no thinking: fast');
  assert.ok(g0.tools[0].functionDeclarations.some((d) => d.name === 'laptop'));
  assert.ok(g0.systemInstruction.parts[0].text.includes('customers may be listening'));
  // only what he asks for on top: the stock / everything (bag, expiry, last purchase with the warehouse by its name)
  x = await ask({ text: 'الفازول 40 عندنا كام' }, item('الفازول 40', 'stock'));
  assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه، عندنا 1.5.');
  x = await ask({ text: 'كل حاجة عن الفازول 40' }, item('الفازول 40', 'all', { ar_item_buys: () => [{ supplier: 'ELFATH', last_date: '2026-11-10', discount_pct: 24 }] }));
  assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه، عندنا 1.5، أقرب صلاحية شهر 12 سنة 2026، وهو ناقص في حقيبة نواقص يوميه، بيتباع 33 في الشهر، آخر شرا من الفتح يوم 10/11 بخصم 24٪.');
  // «وآخر شرا كان منين» about the product talked about last
  x = await ask({ text: 'وآخر شرا كان منين', ctx: { item: { id: 501, name: 'الفازول ٤٠ مجم' } } }, item('', 'last_buy', { ar_item_buys: () => [{ supplier: 'REDA', last_date: '2026-11-01', discount_pct: 0 }] }));
  assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه، آخر شرا من رضا يوم 1/11.');
  // no strength said: the best seller (the tablets, not the vial); the name as heard is shorter than the written one
  x = await ask({ text: 'زوركال بكام' }, item('زوركال'));
  assert.equal(x.j.speak, 'زوركال ٤٠ مجم: 120 جنيه.');
  x = await ask({ text: 'سعر بنادول اكسترا' }, item('بنادول اكسترا'));
  assert.equal(x.j.speak, 'بانادول اكسترا: 116 جنيه.', '«بنادول» = «بانادول»; the pack size is not said');
  // misheard («جيست رنين» for «جاست ريج»): not sure → it ASKS, never says a wrong product; «أيوه» / «لا» answer it without Gemini
  x = await ask({ text: 'عايز رصيد جيست رنين الاقراص' }, item('جيست رنين', 'stock'));
  assert.match(x.j.speak, /^تقصد جاست ريج ١٢٥ مل معلق/);
  assert.equal(x.j.ctx.suggest.id, 4001); assert.equal(x.j.ctx.suggest.want, 'stock');
  x = await ask({ text: 'أيوه', ctx: x.j.ctx }, item('x'));
  assert.equal(x.j.speak, 'جاست ريج ١٢٥ مل معلق: 45 جنيه، عندنا 3.'); assert.equal(gem(x.f).length, 0);
  x = await ask({ text: 'لأ', ctx: { suggest: { id: 4001, name: 'جاست ريج', want: 'price' } } }, item('x'));
  assert.equal(x.j.speak, 'طيب، قول اسم الصنف تاني');
  // not in stock: the store list; nothing close: says so
  x = await ask({ text: 'الفازول شراب موجود' }, item('الفازول شراب', 'stock'));
  assert.equal(x.j.speak, 'الفازول شراب: 40 جنيه، مش موجود عندنا دلوقتي.');
  x = await ask({ text: 'سعر زفت' }, item('زفت'));
  assert.equal(x.j.speak, 'مش لاقي صنف بالاسم ده. قوله تاني');
  assert.ok(F.wordSim('جيست', 'جاست') >= 0.9 && F.wordSim('بنادول', 'بانادول') >= 0.9 && F.wordSim('جيست', 'جليسرين') < 0.6);
  assert.deepEqual(F.skeleton('بنادول اكسترا'), ['ب*ن*د*ل', 'ك*س*ت*ر']);
  assert.deepEqual(F.words('وبيديا شور'), ['*ب_د*', 'ش_ر'], 'the «و» of «and» in front of a name does not stop the search');

  // shortages: the general list (count from the server) and a bag; «اقرالي» = a walk read item by item
  x = await ask({ text: 'النواقص العامة فيها كام' }, { gemini: { call: { name: 'shortages', args: { which: 'general' } }, status: 200 },
    rows: { ar_shortages: () => [{ product_name: 'AAA 20 TAB', name_key: 'aaa', suggested_qty: 8 }, { product_name: 'BBB CREAM', name_key: 'bbb', suggested_qty: 6 }], 'ar_shortages:total': 499, ar_names: () => [{ name_key: 'aaa', arabic_name: 'أأأ ٢٠ قرص' }] } });
  assert.equal(x.j.speak, 'النواقص العامة فيها 499 صنف. أكتر المطلوب: أأأ، BBB CREAM. أقرالك الباقي؟');
  assert.equal(x.j.do_now, undefined, 'he asked for a number: no page opens by itself'); assert.deepEqual(x.j.open, { tab: 'short' }, 'it is the notification\'s button');
  for (const s of ['افتحلي المبيعات', 'وريني النواقص', 'اعرض حساب بيتا']) assert.equal(F.asksToOpen(s), true, s);
  for (const s of ['مبيعات النهارده كام', 'النواقص العامة فيها كام', 'مين فاتح دلوقتي', 'رصيد البيتا']) assert.equal(F.asksToOpen(s), false, s);
  x = await ask({ text: 'اقرالي حقيبة النواقص اليومية' }, { gemini: { call: { name: 'shortages', args: { which: 'bag', bag: 'النواقص اليومية', read_aloud: true } }, status: 200 }, rows: { ar_stock: () => [{ item_id: 501, arabic_name: 'الفازول ٤٠ مجم ١٤ قرص' }] } });
  assert.equal(x.j.walk.mode, 'read');
  assert.equal(x.j.walk.items[0].say, 'الفازول ٤٠ مجم، عندنا 1، والمتوسط 33');
  assert.equal(x.j.walk.items[1].say, 'BETA SYRUP، عندنا 9، والمتوسط 30');
  x = await ask({ text: 'حقيبة سرحان' }, { gemini: { call: { name: 'shortages', args: { which: 'bag', bag: 'سرحان' } }, status: 200 } });
  assert.match(x.j.speak, /^حقيبة محمد احمد سرحان فيها 1 صنف/);
  assert.equal(F.findBag([{ id: '2428', name: 'نواقص يوميه', items: [] }], 'الحقيبة اليومية').id, '2428');

  // balances: one match, several matches, none
  const vend = (n) => () => n === 1 ? [{ id: 12, name: 'مخزن الأول', short: 'الاول', balance: 96422.75, last_payment: 5000, last_payment_at: '2026-11-12T10:00:00Z' }] : n === 2 ? [{ id: 1, name: 'أ' }, { id: 2, name: 'ب' }] : [];
  x = await ask({ text: 'رصيد الأول' }, { gemini: { call: { name: 'balance', args: { party: 'vendor', name: 'الأول' } }, status: 200 }, rows: { ar_vendors: vend(1) } });
  // the amount is on the screen only: the phone speaks where customers stand (owner 2026-12-02)
  assert.equal(x.j.speak, 'مخزن الأول: المبلغ على الشاشة. أفتحلك حسابه؟');
  assert.equal(x.j.show, 'مخزن الأول: علينا له 96 423 جنيه، وآخر دفعة 5 000 يوم 12/11.');
  assert.deepEqual(x.j.open, { vendor: 12 });
  x = await ask({ text: 'رصيد احمد' }, { gemini: { call: { name: 'balance', args: { party: 'customer', name: 'احمد' } }, status: 200 }, rows: { ar_customers: () => [{ id: 3, name: 'أحمد علي', balance: -20 }] } });
  assert.equal(x.j.speak, 'أحمد علي: المبلغ على الشاشة. أفتحلك حسابه؟'); assert.equal(x.j.show, 'أحمد علي: ليه عندنا 20 جنيه.');
  x = await ask({ text: 'رصيد محمد' }, { gemini: { call: { name: 'balance', args: { party: 'vendor', name: 'محمد' } }, status: 200 }, rows: { ar_vendors: vend(2) } });
  assert.match(x.j.speak, /^فيه 2 موردين بالاسم ده: أ، ب\. تقصد مين؟$/);

  // the app that has the conversation itself (2027-01-02, {talk: true}): an account and the sales are the conversation's, the price stays here
  x = await ask({ text: 'رصيد احمد', talk: true }, { gemini: { call: { name: 'balance', args: { party: 'customer', name: 'احمد' } }, status: 200 }, rows: { ar_customers: () => [{ id: 3, name: 'أحمد علي', balance: -20 }] } });
  assert.equal(x.j.handoff, true); assert.equal(x.j.speak, ''); assert.equal(x.j.show || '', '');
  x = await ask({ text: 'مبيعات النهارده', talk: true }, { gemini: { call: { name: 'sales', args: { period: 'today' } }, status: 200 }, rows: { ar_sales: () => [{ kind: 'sale', total: 1000 }] } });
  assert.equal(x.j.handoff, true); assert.equal(x.j.speak, '');
  x = await ask({ text: 'زوركال فيال بكام', talk: true }, { gemini: { call: { name: 'item_info', args: { name: 'زوركال فيال', want: 'price' } }, status: 200 } });
  assert.equal(x.j.handoff, undefined); assert.equal(x.j.tool, 'item_info');

  // sales: summed by kind, returns taken off
  x = await ask({ text: 'مبيعات النهارده' }, { gemini: { call: { name: 'sales', args: { period: 'today' } }, status: 200 }, rows: { ar_sales: () => [{ kind: 'sale', total: 1000 }, { kind: 'sale', total: 500 }, { kind: 'return', total: 100 }] } });
  assert.equal(x.j.speak, 'مبيعات النهارده على الشاشة: 2 فاتورة.'); assert.equal(x.j.show, 'مبيعات النهارده: 1 400 جنيه في 2 فاتورة، والمرتجع 100.');
  // warehouses: the main one wins over a small one with the same word; an English-named one by its Arabic name, both accounts
  x = await ask({ text: 'رصيد الفتح' }, { gemini: { call: { name: 'balance', args: { party: 'vendor', name: 'الفتح' } }, status: 200 },
    rows: { ar_vendors: () => [{ id: 2540, name: 'مخزن الفتح للادوية', balance: 1000, invoices: 900 }, { id: 9, name: 'مخزن دار الفتح اكسسوار', balance: 5, invoices: 3 }] } });
  assert.equal(x.j.speak, 'مخزن الفتح للادوية: المبلغ على الشاشة. أفتحلك حسابه؟'); assert.equal(x.j.show, 'مخزن الفتح للادوية: علينا له 1 000 جنيه.');
  x = await ask({ text: 'وابن سينا' }, { gemini: { call: { name: 'balance', args: { party: 'vendor', name: 'ابن سينا' } }, status: 200 },
    rows: { ar_vendors: (u) => decodeURIComponent(u.search).includes('IBN SINA') ? [{ id: 188, name: 'IBN SINA 2', balance: 200, invoices: 50 }, { id: 2495, name: 'IBN SINA 1', balance: 0, invoices: 40 }] : [] } });
  assert.equal(x.j.speak, 'حسابات IBN SINA 2 وIBN SINA 1 على الشاشة.'); assert.equal(x.j.show, 'IBN SINA 2: علينا له 200 جنيه. IBN SINA 1: حسابه خالص.');
  // «اقرالي أهمهم» right after a bag: that bag, even when Gemini did not name it
  x = await ask({ text: 'اقرالي أهمهم', ctx: { list: 'bag', bag: '2434' } }, { gemini: { call: { name: 'shortages', args: { which: 'general', read_aloud: true } }, status: 200 } });
  assert.equal(x.j.walk.items[0].say, 'TISSUE 700، عندنا 0، والمتوسط 34');
  // «افتح + a page» opens at once, without Gemini; anything longer is not taken for a page
  assert.equal(F.pageOf('افتح الطلبيات'), 'drafts'); assert.equal(F.pageOf('افتحلي طلبات الموقع'), 'storeorders');
  assert.equal(F.pageOf('افتح حقيبة النواقص اليومية'), null); assert.equal(F.pageOf('الطلبيات'), null);

  // pages, small talk, the laptop, Gemini down, a model without the «no thinking» switch
  x = await ask({ text: 'افتح الطلبيات' }, { gemini: { call: { name: 'open_page', args: { page: 'drafts' } }, status: 200 } });
  assert.deepEqual(x.j.do_now, [{ type: 'open_tab', tab: 'drafts' }]); assert.equal(x.j.speak, 'فتحتلك الطلبيات');
  assert.equal(gem(x.f).length, 0, '«افتح الطلبيات» needs no Gemini');
  // the customers' messages: the screen's name since 2026-12-29 is said back, whatever name he used
  for (const text of ['افتح رسايل العملاء', 'افتح رسائل العملاء', 'افتح خدمة العملاء', 'افتح الرسايل']) {
    x = await ask({ text }, {});
    assert.deepEqual(x.j.do_now, [{ type: 'open_tab', tab: 'care' }], text); assert.equal(x.j.speak, 'فتحتلك رسايل العملاء', text);
  }
  x = await ask({ text: 'ازيك' }, { gemini: { text: 'تمام الحمد لله، أؤمرني' , status: 200 } });
  assert.equal(x.j.speak, 'تمام الحمد لله، أؤمرني'); assert.equal(x.j.tool, 'chat');
  x = await ask({ text: 'سجل دفعة 500 للفتح' }, { gemini: { call: { name: 'laptop', args: {} }, status: 200 } });
  assert.equal(x.j.handoff, true, 'anything that records goes to the laptop (the spoken-yes gate is there)');
  x = await ask({ text: 'سعر الفازول' }, { gemini: { status: 503 } });
  assert.equal(x.j.handoff, true, 'Gemini down: the laptop answers');
  x = await ask({ text: 'عايز اشوف الطلبيات' }, { gemini: { call: { name: 'open_page', args: { page: 'drafts' } }, status: 200 }, thinking400: true });
  assert.equal(x.j.tool, 'open_page'); assert.equal(gem(x.f).length, 2);

  // «آدم 3» (owner 2026-11-17): his name first, or a «… لي» command, is for Adam; «بيع للشباب» and talk with customers is not
  assert.equal(F.commandVerb('بيع لي علبة بانادول'), 'بيع');
  assert.equal(F.commandVerb('بيعلي علبتين كونجستال'), 'بيع');
  assert.equal(F.commandVerb('طب بيعهولي'), 'بيع');
  assert.equal(F.commandVerb('افتحلي الطلبيات'), 'افتح');
  assert.equal(F.commandVerb('ادفع لي لفارما الف جنيه'), 'ادفع');
  assert.equal(F.commandVerb('اقرألي النواقص'), 'اقرا');
  assert.equal(F.commandVerb('قولي سعر البانادول'), 'قول');
  assert.equal(F.commandVerb('سجللي دفعة'), 'سجل');
  assert.equal(F.commandVerb('بيع للشباب علبة بانادول'), null, '«بيع للشباب» is not for Adam');
  assert.equal(F.commandVerb('ازيك يا حاج عامل ايه'), null);
  assert.equal(F.commandVerb('البيع النهارده كويس'), null);
  assert.equal(F.commandVerb('اطبعلي الفاتورة'), 'اطبع');
  assert.equal(F.commandVerb('صورلي الفاتورة'), null);
  assert.equal(F.commandVerb('صورلي الفاتورة', ['صور']), 'صور', 'a word he added by voice');
  // what Gemini really wrote from the bot's own voice (11-17): «بيع لي» as «بيعي»; «آدم» as «عدم»; «الطلبيات» as «الطلبات»
  assert.equal(F.commandVerb('بيعي علبة باندول إكسترا.'), 'بيع');
  assert.equal(F.commandVerb('بيعي للشباب علب كونجستال.'), null, '«… للشباب»: to the staff');
  assert.equal(F.nameCall('عدم الفازل بكام؟'), 'الفازل بكام؟');
  assert.equal(F.nameCall('عدم'), null);
  assert.equal(F.pageOf('افتح لي الطلبات'), 'drafts');
  assert.equal(F.nameCall('يا آدم بانادول بكام'), 'بانادول بكام');
  assert.equal(F.nameCall('آدم، اقرالي النواقص'), 'اقرالي النواقص');
  assert.equal(F.nameCall('آدم'), '');
  assert.equal(F.nameCall('بقولك يا آدم'), '');
  assert.equal(F.nameCall('ادي آدم الكيس ده وروح'), null, '«آدم» inside a longer sentence is not a call');
  assert.deepEqual(F.addressed('بيعلي علبة بانادول'), { to: 'command', text: 'بيعلي علبة بانادول', verb: 'بيع' });
  assert.deepEqual(F.addressed('اتفضل يا حاج'), { to: null, text: 'اتفضل يا حاج' });

  // «hear»: Gemini listens to the sound the phone sends (only his sentences) and says whether it is for Adam
  F._resetCommands();
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'idle', vp: 0.71 }, { gemini: { text: '"بيع لي علبة بانادول"', status: 200 } });
  assert.equal(x.r.status, 200); assert.equal(x.j.text, 'بيع لي علبة بانادول', 'quotes around the words are dropped');
  assert.equal(x.j.to, 'command'); assert.equal(x.j.verb, 'بيع');
  let gh = JSON.parse(gem(x.f)[0].o.body);
  assert.deepEqual(gh.contents[0].parts, [{ inlineData: { mimeType: 'audio/aac', data: 'AAAAQUJD' } }], 'the sound alone goes to Gemini (no text that could be written down with it)');
  assert.equal(gh.generationConfig.temperature, 0); assert.ok(!gh.tools, 'hearing is only writing down the words');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'idle' }, { gemini: { text: 'يا آدم الفازول بكام', status: 200 } });
  assert.equal(x.j.to, 'name'); assert.equal(x.j.rest, 'الفازول بكام');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'idle' }, { gemini: { text: 'بيع للشباب علبة بانادول', status: 200 } });
  assert.equal(x.j.to, null, 'talking to the staff: ignored');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/wav', mode: 'convo' }, { gemini: { text: 'وعندنا كام منه', status: 200 } });
  assert.equal(x.j.to, 'convo'); assert.equal(x.j.text, 'وعندنا كام منه');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'idle' }, { gemini: { text: '', status: 200 } });
  assert.equal(x.j.text, ''); assert.equal(x.j.to, null, 'nothing said');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac' }, { gemini: { status: 503 } });
  assert.equal(x.r.status, 502);
  x = await ask({ action: 'hear', audio: 'not base64!', mime: 'audio/aac' }); assert.equal(x.r.status, 400);
  x = await ask({ action: 'hear', audio: 'AAAA', mime: 'video/mp4' }); assert.equal(x.r.status, 400);
  x = await ask({ action: 'hear', audio: 'A'.repeat(F.MAX_AUDIO + 4), mime: 'audio/aac' }); assert.equal(x.r.status, 413);

  // «وقف / اسكت / اقفل» stop him, a request that only begins with such a word does not (the same sentences as StopTest.kt)
  for (const t of ['وقف', 'اسكت', 'اقفل', 'اقفل يا آدم', 'وقف يا آدم.', 'انا عايزك توقف آدم', 'أنا عايزك توقف يا آدم', 'عاوزك تسكت', 'وقف الكلام بقى', 'آدم، اسكت!',
    'يا آدم وقف', 'خلاص اسكت', 'اسكت شوية', 'وقف وقف', 'ستوب', 'stop', 'لا لا وقف', 'ممكن تسكت لو سمحت']) assert.equal(F.stopKind(t), 'stop', t);
  for (const t of ['وقف آجل محمد', 'اقفل اللاب', 'اقفل النور', 'وقف التنبيه بتاع البيع', 'هو الصنف ده وقف', 'عندنا كام منه', 'خلاص', 'انا عايز اقفل اليوم', '', 'آدم',
    'بس عايز اعرف السعر', 'كفاية علبتين']) assert.equal(F.stopKind(t), null, t);
  for (const t of ['بس', 'كفاية', 'بس كده', 'كفاية يا آدم', 'بس بقى']) assert.equal(F.stopKind(t), 'enough', t);
  const kt = require('node:fs').readFileSync(path.join(__dirname, '..', 'adam-android', 'app', 'src', 'main', 'java', 'com', 'askerpharmacy', 'adam', 'Stop.kt'), 'utf8');
  assert.equal(/STOP_SAID = "([^"]+)"/.exec(kt)[1], F.STOP_SAID, 'the phone and the server know the same stop words');
  x = await ask({ text: 'وقف يا آدم' });
  assert.equal(x.j.end, true); assert.equal(x.j.speak, '', 'not a word'); assert.equal(gem(x.f).length, 0);
  x = await ask({ text: 'اسكت', idle: true }); assert.equal(x.j.ignore, true, 'said to somebody else in the shop');

  // while Adam speaks: his own voice, «وقف», or somebody talking over him
  const SAID = 'مفيش صنف اسمه الفازيل لوحده. الأقرب الفازول وألفازين، وكلهم موجودين. قصدك أنهي واحد؟';
  for (const t of ['ما فيش صنف اسمه alfazil', 'مافيش صنف', 'مفيش صنف اسمه', 'الأقرب الفازول والفازين', 'وكلهم موجودين', '', 'اه']) assert.equal(F.overAdam(t, SAID), t === 'اه' ? F.overAdam(t, SAID) : 'echo', t);
  for (const t of ['وقف', 'اسكت يا آدم', 'مفيش صنف وقف', 'وقف مفيش صنف اسمه', 'SKat', 'Uskut.', 'waqqaf', 'إسكوت', 'يسكت.', 'وقف يا عادل.']) assert.equal(F.overAdam(t, SAID), 'stop', t);
  for (const t of ['لا أنا عايز بيتا شراب', 'رصيد البيتا كام دلوقتي', 'افتحلي المبيعات', 'بكام علبة البيتا', 'Skatex', 'وقف آجل عادل']) assert.equal(F.overAdam(t, SAID), null, t);
  const over = (text, said) => ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'convo', ...(said ? { said } : {}) }, { gemini: { text, status: 200 } });
  x = await over('مافيش صنف', SAID); assert.equal(x.j.echo, true); assert.equal(x.j.stop, false);
  gh = JSON.parse(gem(x.f)[0].o.body).systemInstruction.parts[0].text;
  assert.ok(!gh.includes('الفازول') && !/medicine|وقف|اسكت|بس/i.test(gh), 'over his voice nothing is suggested to Gemini: no medicines, no stop words, not his own words (it writes what it is given)');
  x = await over('Panadol', SAID); assert.deepEqual([x.j.short, x.j.stop, x.j.echo], [true, false, false], 'a word that is not clear: quiet and listening, not a request');
  x = await over('لا أنا عايز بيتا شراب', SAID); assert.equal(x.j.short, false);
  x = await over('الفازول'); assert.equal(x.j.short, false, 'said after Adam had finished: an answer');
  gh = JSON.parse(gem(x.f)[0].o.body).systemInstruction.parts[0].text; assert.ok(/medicine/i.test(gh), 'his sentence alone: as before');
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'convo', said: SAID, system: 'other words' }, { gemini: { text: 'وقف', status: 200 } });
  assert.notEqual(JSON.parse(gem(x.f)[0].o.body).systemInstruction.parts[0].text, 'other words', 'only the laptop tries other instructions');
  x = await over('مافيش صنف'); assert.equal(x.j.echo, false, 'he said it himself, after Adam had finished');
  x = await over('وقف يا آدم', SAID); assert.equal(x.j.stop, true);
  x = await over('بس'); assert.equal(x.j.stop, false); assert.equal(x.j.enough, true);
  // the app before 2026-12-31: a sentence that begins as Adam's last answer began ends the conversation; an answer to his question does not
  const turn = (text, adam, more) => ask({ text, history: [{ who: 'me', text: 'الفازيل' }, { who: 'adam', text: adam }], ...more }, { gemini: { call: { name: 'laptop', args: {} }, status: 200 } });
  x = await turn('مافيش صنف', 'لأ، ' + SAID); assert.equal(x.j.ignore, true); assert.equal(x.j.tool, 'own_voice');
  x = await turn('مافيش صنف', 'لأ، ' + SAID, { ear: 4 }); assert.equal(x.j.ignore, undefined, 'the new app checked it already');
  for (const t of ['الفازول', 'بيتا شراب', 'الأول']) { x = await turn(t, SAID); assert.equal(x.j.ignore, undefined, t); }

  // a «لي» command without the name: answered only when there is a real answer
  x = await ask({ text: 'افتحلي الطلبيات', idle: true });
  assert.equal(x.j.ignore, undefined); assert.deepEqual(x.j.do_now, [{ type: 'open_tab', tab: 'drafts' }]);
  x = await ask({ text: 'بيعلي علبة بانادول', idle: true }, { gemini: { call: { name: 'laptop', args: {} }, status: 200 } });
  assert.equal(x.j.handoff, true, 'a sale goes to the laptop (its «أيوه» gate)');
  x = await ask({ text: 'هاتلي الكرتونة اللي هناك', idle: true }, { gemini: { call: { name: 'laptop', args: {} }, status: 200 } });
  assert.equal(x.j.ignore, true, '«هاتلي الكرتونة» was for the staff: nothing to record, nothing said');
  x = await ask({ text: 'قولي يا حاج عايز ايه', idle: true }, { gemini: { text: 'أؤمرني', status: 200 } });
  assert.equal(x.j.ignore, true, 'small talk without the name: quiet');
  x = await ask({ text: 'شوفلي الولد ده', idle: true }, { gemini: { call: { name: 'item_info', args: { name: 'الولد' } }, status: 200 } });
  assert.equal(x.j.ignore, true, '«not found» without the name: quiet');
  x = await ask({ text: 'قولي سعر الفازول 40', idle: true }, item('الفازول 40'));
  assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه.');
  x = await ask({ text: 'سجل دفعة', idle: true }, { gemini: { call: { name: 'laptop', args: {} }, status: 200 } });
  assert.equal(x.j.ignore, true, 'no «لي»: not a command');

  // «زوّد أمر صور لي»: a new «لي» word, kept in storage
  x = await ask({ text: 'زود امر صور لي' });
  assert.equal(x.j.tool, 'add_command'); assert.equal(x.j.speak, 'تمام، من دلوقتي «صور لي» أمر ليا، من غير ما تقول آدم.');
  assert.deepEqual(COMMANDS.saved.verbs, ['صور']); assert.equal(gem(x.f).length, 0);
  F._resetCommands();
  x = await ask({ action: 'hear', audio: 'AAAAQUJD', mime: 'audio/aac', mode: 'idle' }, { gemini: { text: 'صورلي الفاتورة دي', status: 200 } });
  assert.equal(x.j.to, 'command'); assert.equal(x.j.verb, 'صور');

  // ONE brain by voice (owner 2026-12-31): the laptop awake = every question goes to the brain of «اسأل السيستم»; the price, the stock and a balance stay here
  const seen = (ms) => ({ ar_adam_state: () => [{ laptop_seen_at: new Date(NOW - ms).toISOString() }] });
  const on = (call, rows = {}, ms = 5000) => ({ gemini: { call, status: 200 }, rows: { ...seen(ms), ...rows } });
  const sys = (f) => JSON.parse(gem(f)[0].o.body).systemInstruction.parts[0].text;
  const SALES = { ar_sales: () => [{ kind: 'sale', total: 1000 }] };
  TALK.saved = null;
  x = await ask({ text: 'مبيعات النهارده كام' }, on({ name: 'sales', args: { period: 'today' } }, SALES));
  assert.equal(x.j.handoff, true); assert.equal(x.j.tool, 'laptop:sales'); assert.equal(x.j.speak, ''); assert.ok(!x.j.ignore);
  assert.ok(sys(x.f).includes('The laptop assistant is awake')); assert.equal(TALK.saved, null, 'nothing was said before: nothing kept');
  assert.ok(!x.f.calls.some((c) => c.url.includes('ar_sales')), 'the sales are not read here for nothing');
  // off, busy for more than 90 s, or never seen: the quick answer, as before
  for (const rows of [seen(91_000), seen(6 * 3600_000), {}]) {
    x = await ask({ text: 'مبيعات النهارده كام' }, { gemini: { call: { name: 'sales', args: { period: 'today' } }, status: 200 }, rows: { ...rows, ...SALES } });
    assert.equal(x.j.speak, 'مبيعات النهارده على الشاشة: 1 فاتورة.'); assert.equal(x.j.handoff, undefined); assert.ok(!sys(x.f).includes('The laptop assistant is awake'));
  }
  const withLaptop = (o) => ({ ...o, rows: { ...o.rows, ...seen(5000) } });
  x = await ask({ text: 'سعر الفازول 40' }, withLaptop(item('الفازول 40'))); assert.equal(x.j.speak, 'الفازول ٤٠ مجم: 95.5 جنيه.', 'the price: at once');
  x = await ask({ text: 'الفازول 40 عندنا كام' }, withLaptop(item('الفازول 40', 'stock'))); assert.equal(x.j.handoff, undefined); assert.ok(/عندنا/.test(x.j.speak), 'the stock: at once');
  for (const w of ['last_buy', 'expiry', 'all']) { x = await ask({ text: 'الفازول 40 اشترينا منين' }, withLaptop(item('الفازول 40', w))); assert.equal(x.j.tool, 'laptop:item_info', w); assert.equal(x.j.handoff, true); }
  x = await ask({ text: 'رصيد مخزن التجربة' }, on({ name: 'balance', args: { party: 'vendor', name: 'التجربة' } }, { ar_vendors: () => [{ id: 7, name: 'مخزن التجربة', balance: 100, invoices: 9 }] }));
  assert.equal(x.j.tool, 'balance'); assert.equal(x.j.handoff, undefined);
  x = await ask({ text: 'النواقص ايه' }, on({ name: 'shortages', args: { which: 'general' } })); assert.equal(x.j.tool, 'laptop:shortages');
  x = await ask({ text: 'اقرالي حقيبة سرحان' }, on({ name: 'shortages', args: { which: 'bag', bag: 'سرحان', read_aloud: true } })); assert.ok(x.j.walk, 'reading item by item stays here'); assert.equal(x.j.handoff, undefined);
  x = await ask({ text: 'افتح الطلبيات' }, on(null)); assert.equal(x.j.tool, 'open_page');
  // a greeting here; any other talk is the brain's
  x = await ask({ text: 'ازيك يا آدم' }, { gemini: { text: 'تمام الحمد لله', status: 200 }, rows: seen(5000) }); assert.equal(x.j.tool, 'chat'); assert.equal(x.j.speak, 'تمام الحمد لله');
  x = await ask({ text: 'ايه رأيك في شغل الأسبوع ده' }, { gemini: { text: 'شغل كويس', status: 200 }, rows: seen(5000) }); assert.equal(x.j.handoff, true); assert.equal(x.j.tool, 'laptop:chat');
  // two things in one sentence: «بكام وعندنا كام» is one answer here, anything more is the brain's
  const two = (a, b) => { const o = withLaptop(item('الفازول 40')); return { ...o, gemini: { calls: [{ name: 'item_info', args: { name: 'الفازول 40', want: a } }, b], status: 200 } }; };
  x = await ask({ text: 'الفازول 40 بكام وعندنا كام' }, two('price', { name: 'item_info', args: { name: 'الفازول 40', want: 'stock' } })); assert.equal(x.j.handoff, undefined); assert.ok(/95\.5 جنيه، .*عندنا/.test(x.j.speak), x.j.speak);
  x = await ask({ text: 'الفازول 40 بكام واشترينا منين' }, two('price', { name: 'item_info', args: { name: 'الفازول 40', want: 'last_buy' } })); assert.equal(x.j.tool, 'laptop:several');
  // what was said before goes with the question: the laptop reads it, for this sentence only and for ten minutes
  const HIST = [{ who: 'me', text: 'سعر الفازول' }, { who: 'adam', text: 'الفازول ٤٠ مجم: 95.5 جنيه.' }];
  x = await ask({ text: 'واشترينا منين', history: HIST, ctx: { item: { id: 501, name: 'الفازول ٤٠ مجم' } } }, on({ name: 'laptop', args: {} }));
  assert.equal(x.j.handoff, true); assert.deepEqual(TALK.saved.history, HIST);
  const before = async (text, key, now) => { const res = await F.handle(req({ action: 'before', text }, key), env, fake(), now); return { status: res.status, j: await res.json() }; };
  let b = await before('وَاشترينا منين؟', LAPTOP, NOW + 60_000); assert.deepEqual(b.j.history, HIST);
  b = await before('سؤال تاني', LAPTOP, NOW + 60_000); assert.deepEqual(b.j.history, [], 'another sentence: not its talk');
  b = await before('واشترينا منين', LAPTOP, NOW + 11 * 60_000); assert.deepEqual(b.j.history, [], 'old');
  b = await before('واشترينا منين', KEY, NOW + 60_000); assert.equal(b.status, 403, 'only the laptop reads it');
  // the laptop says what it is doing now: its key only, a row still being worked on, a typed question
  const note = async (body, key) => { const f = fake(); const res = await F.handle(req({ action: 'note', ...body }, key), env, f, NOW); return { status: res.status, j: await res.json(), w: f.calls.find((c) => /ar_adam_requests/.test(c.url)) }; };
  let nt = await note({ id: 12, notes: ['بدوّر\nفي الكلام', 7, 'بحسب'] }, LAPTOP); assert.equal(nt.status, 200);
  assert.match(nt.w.url, /id=eq\.12&status=eq\.working&convo=like\.web-owner\*/); assert.equal(nt.w.o.method, 'PATCH'); assert.deepEqual(JSON.parse(nt.w.o.body), { reply: { notes: ['بدوّر في الكلام', 'بحسب'] } });
  nt = await note({ id: 12, notes: ['x'] }, KEY); assert.equal(nt.status, 403); assert.ok(!nt.w);
  for (const bad of [{ id: '1;drop', notes: ['x'] }, { id: 12, notes: [] }, { notes: ['x'] }]) { nt = await note(bad, LAPTOP); assert.equal(nt.status, 400); assert.ok(!nt.w); }
  // the strength said in words is the strength
  assert.equal(F.saidNumbers('الفازول أربعين'), 'الفازول 40'); assert.equal(F.saidNumbers('كونكور خمسة وعشرين مجم'), 'كونكور 25 مجم'); assert.equal(F.saidNumbers('خمسة علب'), 'خمسه علب', 'never the first word');
  const strengths = [F._cat(1, 'ALFAZOL 20MG', 'الفازول ٢٠ مجم', 1, true), F._cat(2, 'ALFAZOL 40MG', 'الفازول ٤٠ مجم', 9, true)];
  assert.equal(F.findItems(strengths, 'الفازول أربعين')[0].it.id, 2); assert.equal(F.findItems(strengths, 'الفازول 40')[0].it.id, 2);
  assert.equal(F.pageOf('افتح الأوفر ستوك'), 'overstock'); assert.equal(F.pageOf('افتح الربح'), 'profit');
  // the answer to a question the laptop asked goes back to it, at once; an old «تقصد X؟» is not answered by an «أيوه» to another question
  const ASKED = [{ who: 'me', text: 'بيع الأسبوع' }, { who: 'adam', text: 'الأسبوع ده ولا اللي فات؟' }], OLD = { suggest: { id: 4001, name: 'جاست ريج', want: 'price' } };
  x = await ask({ text: 'أيوه', history: ASKED, ctx: OLD }, on({ name: 'item_info', args: { name: 'جاست ريج' } })); assert.equal(x.j.tool, 'laptop:answer'); assert.equal(gem(x.f).length, 0);
  x = await ask({ text: 'لأ', history: [{ who: 'me', text: 'سعر جاست' }, { who: 'adam', text: 'تقصد جاست ريج؟' }], ctx: OLD }, on(null)); assert.equal(x.j.speak, 'طيب، قول اسم الصنف تاني');
  // a «لي» command without his name: to the laptop only when it is about something real
  x = await ask({ text: 'هاتلي مبيعات النهارده', idle: true }, on({ name: 'sales', args: { period: 'today' } }, SALES)); assert.equal(x.j.handoff, true); assert.ok(!x.j.ignore);
  x = await ask({ text: 'شوفلي الولد ده اشتراه منين', idle: true }, on({ name: 'item_info', args: { name: 'الولد', want: 'last_buy' } })); assert.equal(x.j.ignore, true);

  // the Arabic helpers
  assert.equal(F.norm('أحمد  إبراهيم يوميّة مستشفى'), 'احمد ابراهيم يوميه مستشفي');
  assert.deepEqual(F.words('سعر زوركال 40'), ['ز_رك_ل']);
  console.log('PASS: asker-adam: the fast brain answers from the bot, ends on «خلاص», hands anything that records to the laptop');
})().catch((e) => { console.error(e); process.exit(1); });
