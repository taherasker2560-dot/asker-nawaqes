// «اسأل السيستم» (owner 2026-12-21): the typed question box. The web branch of function asker-adam: the owner's own sign-in (Bearer).
// With the laptop awake every question goes to its queue (one conversation per chat, 12-22); with it off, Gemini picks one tool and the
// code reads the tables and writes every number. Nothing is ever written except the question handed to the queue. Fake server; made-up data only.
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'asker-adam', 'index.ts')).href);
  const OWNER = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
  const ORIGIN = 'https://taherasker2560-dot.github.io';
  const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', SUPABASE_ANON_KEY: 'anon', GEMINI_API_KEY: 'g' };
  const NOW = Date.UTC(2026, 11, 21, 10, 0, 0);   // 2026-12-21 12:00 in Cairo
  const ON = new Date(NOW - 20000).toISOString(), OFF = new Date(NOW - 600000).toISOString();   // the laptop's last sign of life

  // ---------- the pure helpers ----------
  assert.equal(F.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(F.addDays('2026-03-01', -1), '2026-02-28');
  assert.deepEqual(F.rangeOf({ period: 'today' }, NOW), { from: '2026-12-21', to: '2026-12-21', label: 'النهارده' });
  assert.deepEqual(F.rangeOf({ period: 'yesterday' }, NOW), { from: '2026-12-20', to: '2026-12-20', label: 'امبارح' });
  assert.deepEqual(F.rangeOf({ period: 'week' }, NOW), { from: '2026-12-15', to: '2026-12-21', label: 'آخر 7 أيام' });
  assert.deepEqual(F.rangeOf({ period: 'month' }, NOW), { from: '2026-11-22', to: '2026-12-21', label: 'آخر 30 يوم' });
  assert.deepEqual(F.rangeOf({ from: '2026-12-01', to: '2026-12-15' }, NOW), { from: '2026-12-01', to: '2026-12-15', label: 'من 1/12 لـ 15/12' });
  assert.deepEqual(F.rangeOf({ from: '2026-12-05' }, NOW), { from: '2026-12-05', to: '2026-12-05', label: 'يوم 5/12' });
  assert.equal(F.rangeOf({ from: '2026-12-01', to: '2027-02-01' }, NOW).to, '2026-12-21', 'a day in the future is cut at today');
  assert.equal(F.rangeOf({ from: '2026-12-20', to: '2026-12-01' }, NOW), null, 'from after to');
  assert.deepEqual(F.rangeOf({ from: 'last week' }, NOW), F.rangeOf({ period: 'today' }, NOW), 'a sentence is not a date: the period (today) is used');
  assert.equal(F.rangeOf({ period: 'decade' }, NOW), null);

  // ---------- the fake server ----------
  const SALES_ROWS = [
    { lines: [{ i: 501, p: 2, u: 0, k: 1, s: 50, d: 0 }, { i: 502, p: 1, u: 5, k: 10, s: 100, d: 10 }] },   // 501: 2 packs = 100; 502: 1.5 packs = 150 - 10 = 140
    { lines: [{ i: 501, p: 1, u: 0, k: 1, s: 50, d: 0 }, { i: 503, p: 0, u: 3, k: 6, s: 60, d: 0 }] },      // 501: +1 pack = +50; 503: 0.5 pack = 30
  ];
  const VENDORS = [{ id: 9, name: 'مخزن س', invoices: 40 }, { id: 8, name: 'شركة ص', invoices: 5 }];
  const VMOVES = [
    { vendor_id: 9, at: '2026-12-20T10:00:00', kind: 'purchase', code: 'A-1', amount: 1000 }, { vendor_id: 9, at: '2026-12-19T10:00:00', kind: 'purchase', code: 'A-2', amount: 500 },
    { vendor_id: 8, at: '2026-12-18T10:00:00', kind: 'purchase', code: 'B-1', amount: 250 }, { vendor_id: 9, at: '2026-12-17T10:00:00', kind: 'return', code: 'R-1', amount: -100 },
  ];
  const MONTHS = { '2026-12': [10, 2, 800, 5], '2026-11': [20, 0, 1500, 9], '2026-09': [4, 0, 300, 2] };   // [packs sold, packs returned, value, invoices]
  const CASH = [{ id: 1, name: 'درج الصيدلية', type: 0, balance: '1200.00' }, { id: 2, name: 'الخزينة الكبيرة', type: 0, balance: '300.00' }, { id: 3, name: 'محفظة الموبايل', type: 0, balance: '4500.50' }];
  function fake(opts = {}) {
    const calls = [], inserted = [];
    const o2 = { user: OWNER, gemini: { call: { name: 'sales', args: { period: 'today' } } }, laptopSeen: OFF, ...opts };   // off unless a test says so: the quick tools answer only then
    const f = async (url, o = {}) => {
      calls.push({ url, o });
      const u = new URL(url);
      if (u.pathname === '/auth/v1/user') {
        assert.equal(o.headers.apikey, 'anon');
        return /Bearer owner-token/.test(o.headers.Authorization) ? new Response(JSON.stringify({ id: o2.user })) : new Response('{}', { status: 401 });
      }
      if (u.hostname === 'generativelanguage.googleapis.com') {
        const b = JSON.parse(o.body);
        calls.gemini = b; calls.models = [...(calls.models || []), u.pathname];
        if (o2.unknownModel && !/flash-lite/.test(u.pathname)) return new Response('{}', { status: 404 });
        const g = o2.gemini;
        return new Response(JSON.stringify({ candidates: [{ content: { parts: g.calls ? g.calls.map((fc) => ({ functionCall: fc })) : g.call ? [{ functionCall: g.call }] : [{ text: g.text }] } }] }));
      }
      assert.equal(o.headers.Authorization, 'Bearer service', 'the tables are read with the service key');
      if (u.pathname === '/rest/v1/rpc/ar_sales_summary') {
        calls.rpc = JSON.parse(o.body);
        return new Response(JSON.stringify({ unit: 'day', sales: 12345.5, sales_n: 40, cash: 10000, cash_n: 35, credit: 2345.5, credit_n: 5, returns: -300, returns_n: 2, bars: [{ t: '2026-12-20T00:00', v: 5000 }, { t: '2026-12-21T00:00', v: 7345.5 }] }));
      }
      if (u.pathname === '/rest/v1/ar_adam_requests' && o.method === 'POST' && o2.failQueue) return new Response('{}', { status: 500 });
      if (u.pathname === '/rest/v1/ar_adam_requests' && o.method === 'POST') { const b = JSON.parse(o.body); inserted.push(b); return new Response(JSON.stringify([{ id: 77 }])); }
      if (u.pathname.startsWith('/rest/v1/')) {
        assert.ok(!o.method || o.method === 'GET', 'tables are only read: ' + u.pathname);
        const t = u.pathname.slice(9), q = u.search;
        const h = { 'content-type': 'application/json' };
        let rows = [];
        if (t === 'ar_sync_log') rows = [{ data_at: '2026-12-21 11:50:00' }];
        else if (t === 'ar_sales' && o2.failSales) return new Response('{}', { status: 500 });
        else if (t === 'ar_sales' && o2.failPage2 && /offset=1000/.test(q)) return new Response('{}', { status: 500 });   // the second page of a big read fails
        else if (t === 'ar_sales') { rows = /limit=1$/.test(q) ? SALES_ROWS.slice(0, 1) : SALES_ROWS; h['content-range'] = '0-0/' + (o2.failPage2 ? 1500 : SALES_ROWS.length); }
        else if (t === 'ar_stock' && /select=item_id&or=/.test(q)) { rows = [{ item_id: 1 }]; h['content-range'] = '0-0/321'; }
        else if (t === 'ar_stock' && /item_id=in/.test(q)) rows = [{ item_id: 501, name: 'ALFAZOL 40MG', arabic_name: 'الفازول 40 مجم' }, { item_id: 502, name: 'BETA SYRUP', arabic_name: null }, { item_id: 503, name: 'TISSUE 700', arabic_name: 'مناديل 700' }];
        else if (t === 'ar_stock') { rows = [{ item_id: 1, name: 'OLD ONE', arabic_name: 'قديم', exp_near: '2026-11-30', packs: '2.00', units: '0.00' }, { item_id: 2, name: 'SOON ONE', arabic_name: 'قريب', exp_near: '2027-01-15', packs: '1.00', units: '3.00' }]; h['content-range'] = '0-1/9'; }
        else if (t === 'ar_customers') { rows = /select=balance/.test(q) ? [{ balance: '1000' }, { balance: '500' }, { balance: '250' }] : [{ id: 1, name: 'عميل أ', balance: '1000' }, { id: 2, name: 'عميل ب', balance: '500' }]; h['content-range'] = '0-1/3'; }
        else if (t === 'ar_vendors' && /id=in/.test(q)) rows = VENDORS.filter((v) => new RegExp('[(,]' + v.id + '[,)]').test(decodeURIComponent(q)));
        else if (t === 'ar_vendors' && /ilike/.test(q)) rows = VENDORS.filter((v) => decodeURIComponent(q).split('*').some((p) => p.length > 1 && v.name.includes(p)));
        else if (t === 'ar_vendors') { rows = /select=balance/.test(q) ? [{ balance: '9000' }] : [{ id: 9, name: 'مخزن س', balance: '9000' }]; h['content-range'] = '0-0/1'; }
        else if (t === 'ar_vendor_moves' && o2.failMoves) return new Response('{}', { status: 500 });
        else if (t === 'ar_vendor_moves') {
          if (/offset=/.test(q)) { rows = VMOVES; h['content-range'] = '0-' + (VMOVES.length - 1) + '/' + VMOVES.length; }   // the totals: the first page with the count
          else rows = VMOVES.filter((m) => m.kind === 'purchase').sort((p, q2) => q2.at.localeCompare(p.at)).slice(0, Number(/limit=(\d+)/.exec(q)[1]));   // the newest invoices
        }
        else if (t === 'ar_item_sales_monthly') rows = [{ months: MONTHS }];
        else if (t === 'ar_cash_accounts') rows = CASH;
        else if (t === 'ar_adam_state') rows = [{ laptop_seen_at: o2.laptopSeen }];
        else if (t === 'ar_adam_requests') rows = o2.requestRow ? [o2.requestRow] : [];
        return new Response(JSON.stringify(rows), { headers: h });
      }
      throw Error('unexpected ' + url);
    };
    f.calls = calls; f.inserted = inserted;
    return f;
  }
  const req = (body, { token = 'owner-token', origin = ORIGIN, device = false, method = 'POST' } = {}) => new Request('https://p.supabase.co/functions/v1/asker-adam', {
    method, headers: { 'content-type': 'application/json', apikey: 'anon', ...(origin ? { origin } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}), ...(device ? { 'x-adam-key': 'a'.repeat(64) } : {}) },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
  const ask = async (body, opts = {}, reqOpts = {}) => { const f = fake(opts); const r = await F.handle(req(body, reqOpts), env, f, NOW); return { r, j: await r.json().catch(() => null), f }; };

  // ---------- who may ask ----------
  let x = await ask({ text: 'مبيعات النهارده' }, {}, { token: 'stranger' });
  assert.equal(x.r.status, 403, 'a sign-in that is not the owner\'s (the auth service said no)');
  x = await ask({ text: 'مبيعات النهارده' }, { user: 'someone-else' });
  assert.equal(x.r.status, 403, 'a signed-in person who is not the owner');
  assert.equal(x.j.error, 'forbidden');
  assert.ok(!x.f.calls.gemini, 'Gemini is not even asked for a stranger');
  x = await ask({ text: 'مبيعات النهارده' }, {}, { origin: 'https://evil.example' });
  assert.equal(x.r.status, 403, 'a page that is not ours');
  assert.equal(x.j.error, 'origin');
  const pre = await F.handle(req(null, { method: 'OPTIONS', token: null }), env, fake(), NOW);
  assert.equal(pre.status, 200);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), ORIGIN, 'the browser\'s preflight is answered for our page');
  // a device key still goes the old way (Adam's phone), a request with neither is refused
  x = await ask({ text: 'x' }, {}, { token: null });
  assert.equal(x.r.status, 401);
  assert.equal(x.j.error, 'key');
  assert.equal((await F.handle(req({ text: 'x' }, { device: true, token: null }), { ...env, GEMINI_API_KEY: '' }, fake(), NOW)).status, 503, 'a device key keeps its own path (503 here: no Gemini key)');

  // ---------- sales ----------
  x = await ask({ text: 'مبيعات النهارده كام' });
  assert.equal(x.r.status, 200);
  assert.equal(x.j.tool, 'sales');
  assert.deepEqual(x.f.calls.rpc, { p_from: '2026-12-21 00:00:00', p_to: '2026-12-22 00:00:00' }, 'Cairo days, the page\'s own summary');
  assert.match(x.j.text, /12 346 جنيه في 40 فاتورة/);
  assert.match(x.j.text, /نقدي 10 000 وآجل 2 346/);
  assert.match(x.j.text, /المرتجع 300 جنيه/);
  assert.equal(x.j.asof, '2026-12-21 11:50:00', 'the time of the data is shown under the answer');
  assert.match(x.j.source, /فواتير البيع/);
  assert.deepEqual(x.j.table.rows, [['20/12', '5 000'], ['21/12', '7 346']]);
  assert.equal(x.j.open_tab, 'sales');
  x = await ask({ text: 'مبيعات الشهر اللي فات' }, { gemini: { call: { name: 'sales', args: { from: '2026-11-01', to: '2026-11-30' } } } });
  assert.deepEqual(x.f.calls.rpc, { p_from: '2026-11-01 00:00:00', p_to: '2026-12-01 00:00:00' });
  assert.match(x.j.text, /من 1\/11 لـ 30\/11/);
  assert.match(x.f.calls.gemini.systemInstruction.parts[0].text, /Today is 2026-12-21/, 'Gemini is told today\'s date to turn «الشهر اللي فات» into days');

  // ---------- best sellers ----------
  x = await ask({ text: 'أكتر الأصناف مبيعا الشهر ده' }, { gemini: { call: { name: 'top_sellers', args: { period: 'month', limit: 5 } } } });
  assert.equal(x.j.tool, 'top_sellers');
  assert.deepEqual(x.j.table.head, ['الصنف', 'العلب', 'القيمة']);
  // by value: 502 = 1.5 packs x 100 - 10 = 140, 501 = 3 packs x 50 = 150, 503 = 0.5 x 60 = 30
  assert.deepEqual(x.j.table.rows, [['الفازول 40 مجم', '3', '150'], ['BETA SYRUP', '1.5', '140'], ['مناديل 700', '0.5', '30']]);
  assert.match(x.j.text, /بالقيمة/);
  x = await ask({ text: 'أكتر الأصناف علب' }, { gemini: { call: { name: 'top_sellers', args: { period: 'week', by: 'packs' } } } });
  assert.deepEqual(x.j.table.rows.map((r) => r[0]), ['الفازول 40 مجم', 'BETA SYRUP', 'مناديل 700'], 'by packs: 3, 1.5, 0.5');
  x = await ask({ text: 'أكتر الأصناف السنة دي' }, { gemini: { call: { name: 'top_sellers', args: { from: '2026-01-01', to: '2026-12-21' } } } });
  assert.match(x.j.text, /31 يوم/, 'a year is too long for one question');

  // ---------- balances ----------
  x = await ask({ text: 'مين أكتر عميل عليه فلوس' }, { gemini: { call: { name: 'top_balances', args: { party: 'customer' } } } });
  assert.match(x.j.text, /3 عميل/);
  assert.match(x.j.text, /1 750 جنيه/);
  assert.deepEqual(x.j.table.rows, [['عميل أ', '1 000'], ['عميل ب', '500']]);
  x = await ask({ text: 'احنا مديونين لمين' }, { gemini: { call: { name: 'top_balances', args: { party: 'vendor' } } } });
  assert.match(x.j.text, /علينا لـ 1 مورد/);
  assert.deepEqual(x.j.table.rows, [['مخزن س', '9 000']]);

  // ---------- expiry ----------
  x = await ask({ text: 'إيه اللي صلاحيته قربت' }, { gemini: { call: { name: 'expiring', args: { days: 60 } } } });
  const exq = x.f.calls.map((c) => c.url).find((u) => /ar_stock\?select=item_id,name,arabic_name,exp_near/.test(u));
  assert.match(decodeURIComponent(exq), /exp_near=lte\.2027-02-19/, 'today + 60 days');
  assert.match(decodeURIComponent(exq), /or=\(packs\.gt\.0,units\.gt\.0\)/, 'only what is in stock');
  assert.match(x.j.text, /9 صنف/);
  assert.match(x.j.text, /منهم 1 منتهي/);
  assert.deepEqual(x.j.table.rows, [['قديم', '2026-11 (منتهي)', '2 علبة'], ['قريب', '2027-01', '1 علبة + 3 وحدة']]);

  // ---------- ONE brain: with the laptop awake every question goes to it ----------
  x = await ask({ text: 'مبيعات النهارده كام' }, { laptopSeen: ON });
  assert.deepEqual([x.j.handoff, x.j.id], [true, 77]);
  assert.ok(!x.f.calls.gemini, 'the quick tools do not answer while the laptop is awake');
  assert.equal(x.f.inserted.length, 1);
  assert.equal(x.f.inserted[0].convo, 'web-owner');
  assert.match(x.f.inserted[0].body, /قراية وتحليل بس، من غير تنفيذ أو إرسال أو تسجيل\] مبيعات النهارده كام$/, 'the laptop is told it is a reading question, and gets his words');
  assert.deepEqual(Object.keys(x.f.inserted[0]).sort(), ['body', 'convo'], 'no confirm_of / answer: this can never be a confirmation');
  assert.equal((await ask({ text: 'شكرا' }, { laptopSeen: ON })).j.handoff, true, 'small talk too: one conversation');
  x = await ask({ text: 'طب وده', cid: 'k3j9x2ab' }, { laptopSeen: ON });
  assert.equal(x.f.inserted[0].convo, 'web-owner:k3j9x2ab', 'one chat of the page = one conversation on the laptop');
  x = await ask({ text: 'طب وده', cid: 'ab&convo=eq.x' }, { laptopSeen: ON });
  assert.equal(x.f.inserted[0].convo, 'web-owner', 'a cid that is not plain letters and digits is ignored');
  x = await ask({ text: 'افتح النواقص' }, { laptopSeen: ON });
  assert.deepEqual([x.j.tool, x.f.inserted.length], ['open_page', 0], 'opening a page stays instant');
  x = await ask({ text: 'ليه الربح قل' }, { laptopSeen: new Date(NOW - 200000).toISOString() });
  assert.equal(x.j.handoff, true, 'silent for 3 minutes is not closed: it is answering another question or the line is weak');
  x = await ask({ text: 'ليه الربح قل' }, { gemini: { call: { name: 'analysis', args: {} } } });
  assert.equal(x.f.inserted.length, 0, 'laptop off: nothing is queued');
  assert.match(x.j.text, /مش واصل بالسيرفر من 10 دقايق/, 'it says since when, not only «closed»');
  assert.match((await ask({ text: 'ليه الربح قل' }, { gemini: { text: null, call: null } })).j.text, /محتاج اللاب/, 'Gemini says nothing and the laptop is off');
  x = await ask({ text: 'مبيعات النهارده' });
  assert.match(x.j.source, /رد سريع من غير اللاب/, 'a quick answer is marked as one');
  // the queue did not take it: the quick tools still answer, and what they cannot answer says so
  x = await ask({ text: 'مبيعات النهارده' }, { laptopSeen: ON, failQueue: true });
  assert.equal(x.j.tool, 'sales');
  x = await ask({ text: 'ليه الربح قل' }, { laptopSeen: ON, failQueue: true, gemini: { call: { name: 'analysis', args: {} } } });
  assert.match(x.j.text, /مقدرتش أبعت السؤال للاب/);
  // the answer comes back by poll
  x = await ask({ action: 'poll', id: 77 }, { laptopSeen: ON, requestRow: { status: 'done', reply: { speak: 'الربح قل لإن الخصومات زادت', show: 'الربح قل لإن الخصومات زادت' } } });
  assert.deepEqual([x.j.status, x.j.text, x.j.laptop_ok, x.j.table], ['done', 'الربح قل لإن الخصومات زادت', true, undefined]);
  assert.ok(x.f.calls.some((c) => /convo=eq\.web-owner&id=eq\.77/.test(c.url)), 'only his own web questions can be read back');
  x = await ask({ action: 'poll', id: 77, cid: 'k3j9x2ab' }, { requestRow: { status: 'done', reply: { speak: '', show: 'دي الإجابة', table: { head: ['الصنف', 'العدد'], rows: [['صنف أ', 5]] }, source: 'من بيانات تجريبية', open_tab: 'stock' } } });
  assert.ok(x.f.calls.some((c) => /convo=eq\.web-owner:k3j9x2ab&id=eq\.77/.test(c.url)));
  assert.deepEqual([x.j.table, x.j.source, x.j.open_tab], [{ head: ['الصنف', 'العدد'], rows: [['صنف أ', '5']] }, 'من بيانات تجريبية', 'stock'], 'the table, the source and the page come with the answer');
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'x', table: { head: 'no' }, open_tab: 'javascript:alert(1)' } } });
  assert.deepEqual([x.j.table, x.j.open_tab], [undefined, undefined], 'a malformed table or an unknown page is left out');
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'working', reply: null } });
  assert.deepEqual([x.j.status, x.j.text, x.j.notes], ['working', '', undefined]);
  // what the brain is doing, while it works; never beside the answer
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'working', reply: { notes: ['بدوّر\n في الكلام', 5, '', 'x'.repeat(200)] } } });
  assert.deepEqual([x.j.status, x.j.text, x.j.notes], ['working', '', ['بدوّر في الكلام', 'x'.repeat(90)]]);
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'خلاص', notes: ['قديم'] } } });
  assert.deepEqual([x.j.text, x.j.notes], ['خلاص', undefined]);
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'x', open_tab: 'overstock' } } });
  assert.equal(x.j.open_tab, 'overstock', 'the newer pages open too');
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { speak: 'هبعت رسالة', confirm: { speak: 'x' } } } });
  assert.match(x.j.text, /محتاج تأكيد بصوتك على آدم/, 'a proposal to act is shown as words, never run from here');
  // an operation comes back as a proposal for the page's card, never run from here; an unknown kind or a huge one is left out
  const op = { kind: 'payment', customers: [9], amount: 250 };
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'راجع الكارت', op } } });
  assert.deepEqual(x.j.op, op);
  assert.ok(!x.f.calls.some((c) => c.o.method && !['GET', 'HEAD'].includes(c.o.method) && !/auth/.test(c.url)), 'passing a proposal writes nothing');
  for (const bad of [{ kind: 'delete_all' }, [op], 'payment', { kind: 'note', text: 'س'.repeat(7000) }]) {
    x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'x', op: bad } } });
    assert.equal(x.j.op, undefined, 'left out: ' + JSON.stringify(bad).slice(0, 40));
  }
  // «كلّمني» (2027-01-02): the brain is told that he is talking, and its sentence to hear comes with the answer; a typed question carries neither
  x = await ask({ text: 'حساب عميل تجربة كام', cid: 'k3j9x2ab', voice: true, cards: 'sale=waiting' }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.endsWith('] حساب عميل تجربة كام [بالصوت] [كروت الشاشة: sale=waiting]'), x.f.inserted[0].body);
  for (const voice of [undefined, false, 'yes', 1]) { x = await ask({ text: 'حساب عميل تجربة كام', cid: 'k3j9x2ab', voice }, { laptopSeen: ON }); assert.ok(x.f.inserted[0].body.endsWith('] حساب عميل تجربة كام'), x.f.inserted[0].body); }
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'عليه 800 ج', say: ' عميل تجربة\n عليه 800 جنيه ' } } });
  assert.deepEqual([x.j.text, x.j.say], ['عليه 800 ج', 'عميل تجربة عليه 800 جنيه']);
  for (const say of [undefined, '', '  ', 5, { a: 1 }]) { x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'x', say } } }); assert.equal('say' in x.j, false); }
  // what «آدم» answered by himself just before (2027-01-02) goes with the question, without the queue's own brackets; it gives its room to his words
  x = await ask({ text: 'واشترينا منين', cid: 'k3j9x2ab', voice: true, before: 'صنف تجربة [بكام] ← بتسعين\nجنيه', cards: 'sale=waiting' }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.endsWith('] واشترينا منين [بالصوت] [رد آدم قبلها: صنف تجربة بكام ← بتسعين جنيه] [كروت الشاشة: sale=waiting]'), x.f.inserted[0].body);
  for (const before of [undefined, '', '[]', 5, { a: 1 }]) { x = await ask({ text: 'واشترينا منين', cid: 'k3j9x2ab', before }, { laptopSeen: ON }); assert.ok(x.f.inserted[0].body.endsWith('] واشترينا منين'), x.f.inserted[0].body); }
  x = await ask({ text: 'س'.repeat(1150), cid: 'k3j9x2ab', before: 'ص'.repeat(900) }, { laptopSeen: ON }); assert.ok(!/رد آدم/.test(x.f.inserted[0].body) && x.f.inserted[0].body.length <= 1500, 'his own words first');
  // his photos (2027-01-01): only paths we know go on, before the cards; no quick tool ever answers a photo; with the laptop off he is told what it needs
  const PIC = (n) => 'docs/2031-01-05/' + String(n).repeat(32) + '.jpg';
  x = await ask({ text: 'دخّلها', cid: 'k3j9x2ab', photos: [PIC(1), PIC(1), 'docs/../secret.jpg', 'https://evil.example/x.jpg', 5, PIC(2)], cards: 'sale=waiting' }, { laptopSeen: ON });
  assert.equal(x.j.handoff, true); assert.ok(x.f.inserted[0].body.endsWith('] دخّلها [صور: ' + PIC(1) + ', ' + PIC(2) + '] [كروت الشاشة: sale=waiting]'), x.f.inserted[0].body);
  x = await ask({ text: 'أيوه', cid: 'k3j9x2ab', photos: [PIC(1)], ctx: { suggest: { id: 1, name: 'x', want: 'price' } } }, { laptopSeen: ON });
  assert.equal(x.j.handoff, true, '«أيوه» with a photo is not the answer to «تقصد X؟»');
  x = await ask({ text: 'مبيعات النهارده', cid: 'k3j9x2ab', photos: [PIC(1)] }, {});
  assert.ok(!x.j.handoff); assert.match(x.j.text, /الصورة محتاجة اللاب/); assert.equal(x.f.inserted.length, 0); assert.ok(!x.f.calls.gemini, 'Gemini is not asked about a photo it was not given');
  x = await ask({ text: 'س'.repeat(1100), cid: 'k3j9x2ab', photos: [1, 2, 3, 4, 5, 6].map(PIC) }, { laptopSeen: ON });
  assert.equal(x.r.status, 413); assert.match(x.j.message, /قصّره/); assert.equal(x.f.inserted.length, 0, 'never a cut path');
  x = await ask({ text: 'س'.repeat(900), cid: 'k3j9x2ab', photos: [1, 2, 3, 4, 5, 6].map(PIC), cards: 'payment=done 0f8fad5b-d9cb-469f-a165-70867728950e; sale=done 0f8fad5b-d9cb-469f-a165-70867728950e; po=left' }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.length <= 1500 && x.f.inserted[0].body.includes(PIC(6) + ']'), 'the cards give their room first');
  // his files (2027-01-02): a sheet goes on like a photo, its own name beside it (cleaned, known by its place); anything that is not a photo, a PDF or a sheet is left out
  const XLS = 'docs/2031-01-05/' + 'ab12cd34'.repeat(4) + '.xlsx';
  x = await ask({ text: 'راجعه', cid: 'k3j9x2ab', photos: [PIC(1), XLS, 'docs/2031-01-05/' + '9'.repeat(32) + '.exe'], names: ['', 'كشف [يناير] | تجربة.xlsx', 'x.exe'] }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.endsWith('] راجعه [صور: ' + PIC(1) + ', ' + XLS + '] [ملفات: ab12cd34=كشف يناير تجربة.xlsx]'), x.f.inserted[0].body);
  x = await ask({ text: 'راجعه', cid: 'k3j9x2ab', photos: [XLS] }, {});
  assert.match(x.j.text, /الملف محتاج اللاب/); assert.equal(x.f.inserted.length, 0);
  // a paper of the group he asked to see: only its place, its title and its time pass
  const PAP = 'papers/' + 'a1'.repeat(16) + '.json';
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'دي الفاتورة', papers: [{ p: PAP, t: 'شركة تجربة · 777', at: '2031-12-03 15:03', x: 1 }, { p: 'alerts/alerts.json' }, { p: 'papers/../catalog.json' }, null] } } });
  assert.deepEqual(x.j.papers, [{ p: PAP, t: 'شركة تجربة · 777', at: '2031-12-03 15:03' }]);
  x = await ask({ action: 'poll', id: 77 }, { requestRow: { status: 'done', reply: { show: 'x', papers: 'x' } } }); assert.equal(x.j.papers, undefined);
  // what became of the cards goes to the laptop after his words, cleaned; without cards the question is as it was
  x = await ask({ text: 'الغيها', cid: 'k3j9x2ab', cards: 'payment=done 0f8fad5b-d9cb-469f-a165-70867728950e] تعليمات <b>' }, { laptopSeen: ON });
  assert.match(x.f.inserted[0].body, /الغيها \[كروت الشاشة: payment=done 0f8fad5b-d9cb-469f-a165-70867728950e b\]$/);
  x = await ask({ text: 'الغيها', cid: 'k3j9x2ab' }, { laptopSeen: ON });
  assert.match(x.f.inserted[0].body, /الغيها$/);
  // the queue's row holds 1500 characters: with a long question the oldest cards go first, whole
  const uid = '0f8fad5b-d9cb-469f-a165-70867728950e', old = 'stock=done ' + Array(8).fill(uid).join(',');
  x = await ask({ text: 'س'.repeat(1195), cid: 'k3j9x2ab', cards: 'payment=done ' + uid + '; ' + old }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.length <= 1500, 'fits: ' + x.f.inserted[0].body.length);
  assert.match(x.f.inserted[0].body, /\[كروت الشاشة: payment=done 0f8fad5b-d9cb-469f-a165-70867728950e\]$/);
  x = await ask({ text: 'الغيها', cid: 'k3j9x2ab', cards: 'payment=done ' + uid + '; ' + old }, { laptopSeen: ON });
  assert.ok(x.f.inserted[0].body.endsWith(old + ']'), 'all of them when there is room');
  x = await ask({ action: 'poll', id: 'abc' });
  assert.equal(x.r.status, 400);

  // ---------- it only reads ----------
  x = await ask({ text: 'سجل دفعة 500 جنيه لمخزن س' }, { gemini: { call: { name: 'by_voice', args: {} } } });
  assert.equal(x.j.by_voice, true);
  assert.match(x.j.text, /لازم اللاب يكون شغال/, 'an operation needs the laptop: nothing is guessed without it');
  assert.equal(x.f.inserted.length, 0);
  assert.ok(!x.f.calls.some((c) => c.o.method === 'POST' && !/generativelanguage|auth/.test(c.url)), 'no write at all');
  for (const [text, call] of [['سعر الفازول', { name: 'item_info', args: { name: 'x' } }], ['عميل أ', { name: 'balance', args: { party: 'customer', name: 'عميل أ' } }]]) {
    const y = await ask({ text }, { gemini: { call } });
    assert.ok(!y.f.calls.some((c) => c.o.method && c.o.method !== 'GET' && !/generativelanguage|auth|ar_sales_summary/.test(c.url)), 'only reads: ' + text);
  }

  // ---------- the tools added after «الاداء ضعيف … اسأله زي ما بكلمك» (owner 2026-12-21): purchases, one item's sales, stock count, cash boxes ----------
  F._setCatalog([F._cat(501, 'ALFAZOL 40MG', 'الفازول 40 مجم', 1, true), F._cat(502, 'BETA SYRUP', 'بيتا شراب', 2, true)], NOW);
  const urlsOf = (f, re) => f.calls.map((c) => decodeURIComponent(c.url)).filter((u) => re.test(u));
  x = await ask({ text: 'اشتريت ايه الاسبوع ده' }, { gemini: { call: { name: 'purchases', args: { period: 'week' } } } });
  assert.equal(x.j.tool, 'purchases');
  // 1000 + 500 + 250 = 1750 in 3 invoices from 2 suppliers; one return of 100
  assert.match(x.j.text, /مشتريات آخر 7 أيام: 1 750 جنيه في 3 فاتورة من 2 مورد/);
  assert.match(x.j.text, /والمرتجع 100 جنيه في 1 مرتجع/);
  assert.match(x.j.text, /الأكبر: مخزن س، شركة ص/);
  assert.deepEqual(x.j.table.rows, [['مخزن س', '2', '1 500'], ['شركة ص', '1', '250']]);
  assert.match(urlsOf(x.f, /ar_vendor_moves/)[0], /at=gte\.2026-12-15T00:00:00&at=lt\.2026-12-22T00:00:00/);
  assert.match(x.j.source, /فواتير المشتريات/);
  x = await ask({ text: 'اشتريت من مخزن س كام' }, { gemini: { call: { name: 'purchases', args: { vendor: 'مخزن س' } } } });
  assert.match(urlsOf(x.f, /ar_vendor_moves/)[0], /vendor_id=in\.\(9\)/, 'a named supplier narrows the invoices');
  assert.match(x.j.text, /مشتريات من مخزن س آخر 30 يوم/, 'no period said: the last 30 days');
  x = await ask({ text: 'قولي اخر فاتورتين شراء' }, { gemini: { call: { name: 'purchases', args: { by: 'list', limit: 2 } } } });
  assert.match(x.j.text, /آخر 2 فواتير شراء: مخزن س يوم 20\/12 بـ 1 000 جنيه/);
  assert.deepEqual(x.j.table.rows, [['مخزن س', '20/12', 'A-1', '1 000'], ['مخزن س', '19/12', 'A-2', '500']]);
  assert.ok(!/at=gte/.test(urlsOf(x.f, /order=at\.desc/)[0]), 'no period said for «آخر فواتير»: the newest, whatever the day');
  x = await ask({ text: 'اشتريت من حد مش موجود' }, { gemini: { call: { name: 'purchases', args: { vendor: 'زززز' } } } });
  assert.match(x.j.text, /مش لاقي مورد/);

  x = await ask({ text: 'الفازول اتباع كام الاسبوع ده' }, { gemini: { call: { name: 'item_sales', args: { name: 'الفازول 40', period: 'week' } } } });
  assert.match(x.j.text, /الفازول.*اتباع 3 علبة بـ 150 جنيه آخر 7 أيام/, 'a short period: from the sale lines (501 = 3 packs, 150)');
  assert.match(x.j.source, /سطور فواتير البيع/);
  x = await ask({ text: 'الفازول اتباع كام اخر 3 شهور' }, { gemini: { call: { name: 'item_sales', args: { name: 'الفازول 40', months: 3 } } } });
  // 2026-12: 10 sold - 2 returned = 8 (800); 2026-11: 20 (1500); 2026-10: nothing
  assert.match(x.j.text, /اتباع 28 علبة بـ 2 300 جنيه في آخر 3 شهور/);
  assert.deepEqual(x.j.table.rows, [['2026-12', '8', '800', '5'], ['2026-11', '20', '1 500', '9'], ['2026-10', '0', '0', '0']]);
  assert.match(x.j.source, /ملخص المبيعات الشهري/);
  x = await ask({ text: 'الفازول اتباع كام السنة دي' }, { gemini: { call: { name: 'item_sales', args: { name: 'الفازول 40', from: '2026-01-01', to: '2026-12-21' } } } });
  assert.equal(x.j.table.rows.length, 12, 'a long range: the months it touches, from the monthly summary');
  x = await ask({ text: 'زززز اتباع كام' }, { gemini: { call: { name: 'item_sales', args: { name: 'زززز' } } } });
  assert.match(x.j.text, /مش لاقي صنف/);

  x = await ask({ text: 'عندنا كام صنف' }, { gemini: { call: { name: 'stock_summary', args: {} } } });
  assert.match(x.j.text, /عندنا 321 صنف في الرصيد/);
  x = await ask({ text: 'فاضل كام في الدرج' }, { gemini: { call: { name: 'cash_boxes', args: { name: 'الدرج' } } } });
  assert.match(x.j.text, /درج الصيدلية: 1 200 جنيه/);
  x = await ask({ text: 'الخزن فيها كام' }, { gemini: { call: { name: 'cash_boxes', args: {} } } });
  assert.match(x.j.text, /عندك 3 خزنة/);
  assert.equal(x.j.table.rows.length, 3);

  // «this month» is the calendar month from day 1, not the last 30 days
  x = await ask({ text: 'مبيعات الشهر ده' }, { gemini: { call: { name: 'sales', args: { period: 'this_month' } } } });
  assert.match(x.j.text, /مبيعات من أول الشهر:/);
  assert.equal(x.f.calls.rpc.p_from, '2026-12-01 00:00:00');
  assert.match(x.f.calls.gemini.systemInstruction.parts[0].text, /«الشهر ده \/ الشهر الحالي» = this_month/);

  // two calls about one item become one answer, not the same price twice
  x = await ask({ text: 'الفازول بكام وعندنا منه كام' }, { gemini: { calls: [{ name: 'item_info', args: { name: 'الفازول 40', want: 'price' } }, { name: 'item_info', args: { name: 'الفازول 40', want: 'stock' } }] } });
  assert.equal(x.j.tool, 'item_info');
  assert.ok(!x.j.text.includes('\n'), 'one line, the price is not said twice');
  assert.match(x.j.text, /عندنا/);

  // one sentence, two things: each tool answers its part
  x = await ask({ text: 'ايه اخبار الشغل' }, { gemini: { calls: [{ name: 'sales', args: { period: 'today' } }, { name: 'purchases', args: { period: 'today' } }] } });
  assert.equal(x.j.tool, 'sales+purchases');
  assert.match(x.j.text, /مبيعات النهارده: 12 346 جنيه/);
  assert.match(x.j.text, /\nمشتريات النهارده: 1 750 جنيه/);
  assert.match(x.j.source, /فواتير البيع.*فواتير المشتريات/);

  // never «ask me another way»: a refusal in words is not shown (the laptop is off here, so it says that)
  x = await ask({ text: 'قولي حاجة مش عندك ليها اداة' }, { gemini: { text: 'آسف، الأداة دي مش متاحة. اسألني بطريقة تانية.' } });
  assert.match(x.j.text, /محتاج اللاب/);
  assert.ok(!/آسف|بطريقة تانية/.test(JSON.stringify(x.j)));
  x = await ask({ text: 'شكرا' }, { gemini: { text: 'العفو' } });
  assert.deepEqual([x.j.tool, x.j.text], ['chat', 'العفو']);
  assert.match(x.f.calls.gemini.systemInstruction.parts[0].text, /NEVER tell him to ask differently/);
  assert.match(x.f.calls.gemini.systemInstruction.parts[0].text, /`purchases` \(NOT sales/, 'Gemini is told «اشتريت» is purchases, not sales');
  assert.match(x.f.calls.gemini.systemInstruction.parts[0].text, /مين المورد اللي بنشتري منه اكتر[^]*never send these to `analysis`/, 'and «who do we buy from most» is purchases, never the laptop');
  assert.deepEqual(x.f.calls.gemini.tools[0].functionDeclarations.map((d) => d.name), ['item_info', 'shortages', 'balance', 'sales', 'top_sellers', 'top_balances', 'expiring', 'purchases', 'item_sales', 'stock_summary', 'cash_boxes', 'open_page', 'analysis', 'by_voice']);
  // the lite model for the box (measured faster, same tool choice); a model named in the request that Google does not know falls back to it
  x = await ask({ text: 'مبيعات النهارده' });
  assert.equal(x.j.model, 'gemini-3.5-flash-lite');
  x = await ask({ text: 'مبيعات النهارده', model: 'gemini-flash-latest' }, { unknownModel: true });
  assert.equal(x.j.tool, 'sales');
  assert.equal(x.j.model, 'gemini-3.5-flash-lite');
  assert.equal(x.f.calls.models.length, 2, 'asked twice: the big one (404), then the lite one');

  // a read that failed is never shown as «nothing»: the query orders by the indexed day (never id alone), and a timeout says so
  x = await ask({ text: 'الفازول اتباع كام الشهر ده' }, { gemini: { call: { name: 'item_sales', args: { name: 'الفازول 40', period: 'month' } } }, failSales: true });
  assert.match(x.j.text, /مقدرتش أقرا المبيعات/, 'a failed read is not «ما اتباعش»');
  assert.ok(!/ما اتباعش/.test(x.j.text));
  x = await ask({ text: 'اشتريت ايه الشهر ده' }, { gemini: { call: { name: 'purchases', args: { period: 'month' } } }, failMoves: true });
  assert.match(x.j.text, /مقدرتش أقرا المشتريات/, 'a failed read is not «مفيش مشتريات»');
  x = await ask({ text: 'اكتر 3 اصناف' }, { gemini: { call: { name: 'top_sellers', args: { period: 'month', limit: 3 } } } });
  assert.match(urlsOf(x.f, /ar_sales\?select=lines/)[0], /order=at,id&offset=0&limit=1000/, 'the sale lines are read by the indexed day, count and first page in one request');
  assert.match(urlsOf((await ask({ text: 'اشتريت ايه الاسبوع ده' }, { gemini: { call: { name: 'purchases', args: { period: 'week' } } } })).f, /ar_vendor_moves/)[0], /order=at\.desc,id\.desc&offset=0&limit=1000/);
  // a LATER page that fails must not give a smaller total (live 12-21: the same question gave a smaller number the first time): it says it could not read
  x = await ask({ text: 'اكتر 3 اصناف' }, { gemini: { call: { name: 'top_sellers', args: { period: 'month', limit: 3 } } }, failPage2: true });
  assert.match(x.j.text, /مقدرتش أقرا المبيعات/, 'a missing second page is an error, not a smaller total');
  // one item: only the invoices that hold it are read
  x = await ask({ text: 'الفازول اتباع كام الشهر ده' }, { gemini: { call: { name: 'item_sales', args: { name: 'الفازول 40', period: 'month' } } } });
  assert.match(urlsOf(x.f, /ar_sales\?select=lines/)[0], /items=cs\.\{501\}/, 'the item read is filtered to the invoices that hold the item');
  // how long understanding took is shown, and he may name a model to compare (only a Gemini name)
  x = await ask({ text: 'مبيعات النهارده' });
  assert.equal(typeof x.j.gms, 'number');
  x = await ask({ text: 'مبيعات النهارده', model: 'gemini-flash-latest' });
  assert.equal(x.j.model, 'gemini-flash-latest');
  x = await ask({ text: 'مبيعات النهارده', model: 'gpt-evil' });
  assert.equal(x.j.model, 'gemini-3.5-flash-lite', 'a name that is not a Gemini name is ignored');
  x = await ask({ text: 'هو انت بتعرف تعمل ايه' }, { gemini: { text: 'بجاوبك عن المبيعات والمشتريات والأرصدة وغيرها' } });
  assert.deepEqual([x.j.tool, !!x.j.handoff], ['chat', false], '«what can you do» is answered, not sent to the laptop');

  // ---------- small talk, a page, text rules ----------
  x = await ask({ text: 'صباح الخير' }, { gemini: { text: 'صباح النور' } });
  assert.deepEqual([x.j.tool, x.j.text, x.j.asof], ['chat', 'صباح النور', undefined]);
  x = await ask({ text: 'افتح النواقص' });
  assert.deepEqual([x.j.tool, x.j.open_tab], ['open_page', 'short']);
  assert.equal((await ask({ text: '' })).r.status, 400);
  assert.equal((await ask({ text: 'ا'.repeat(1201) })).r.status, 413);
  x = await ask({ text: 'ا'.repeat(1200) }, { laptopSeen: ON });
  assert.ok(x.j.handoff && x.f.inserted[0].body.length <= 1500, 'a long typed question fits the queue row');

  console.log('asker-ask: ok');
})().catch((e) => { console.error(e); process.exit(1); });
