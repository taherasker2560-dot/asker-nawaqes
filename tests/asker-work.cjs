// Function asker-work (owner 2026-12-01, the work alerts): every minute ar_work_tick() makes what is due and hands back the phones; each gets an EMPTY web push with a
// VAPID header; a dead address is dropped; the phone asks what it was about and gets words only for an address the pharmacy saved. Fake Supabase and push service.
const assert = require('node:assert/strict'), path = require('node:path'), crypto = require('node:crypto'), { pathToFileURL } = require('node:url');
(async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'asker-work', 'index.ts')).href);
  const ORIGIN = 'https://taherasker2560-dot.github.io';
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pubJwk = publicKey.export({ format: 'jwk' });
  const pubRaw = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]).toString('base64url');
  const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', VAPID_PRIVATE_JWK: JSON.stringify(privateKey.export({ format: 'jwk' })), VAPID_PUBLIC_KEY: pubRaw };
  const req = (body, o = {}) => new Request('https://p.supabase.co/functions/v1/asker-work', { method: o.method || 'POST', headers: { 'content-type': 'application/json', ...(o.origin === null ? {} : { origin: o.origin || ORIGIN }) }, body: o.method === 'GET' ? undefined : JSON.stringify(body) });
  function fake({ endpoints = [], tickStatus = 200, what = null } = {}) {
    const calls = [], deleted = [], pushes = [];
    const f = async (url, o = {}) => {
      calls.push({ url, o });
      const u = new URL(url);
      if (u.hostname.endsWith('.example')) {
        pushes.push({ url, headers: o.headers, bodyLen: o.body ? o.body.length : 0 });
        return new Response('', { status: u.hostname === 'gone.example' ? 410 : u.hostname === 'bad.example' ? 500 : 201 });
      }
      if (u.pathname === '/rest/v1/rpc/ar_work_tick') return tickStatus === 200 ? new Response(JSON.stringify({ endpoints })) : new Response('boom', { status: tickStatus });
      if (u.pathname === '/rest/v1/rpc/ar_work_what') return new Response(JSON.stringify(what));
      if (u.pathname === '/rest/v1/ar_chat_staff_push' && o.method === 'DELETE') { deleted.push(decodeURIComponent(u.searchParams.get('endpoint'))); return new Response(null, { status: 204 }); }
      throw Error('unexpected ' + url);
    };
    return Object.assign(f, { calls, deleted, pushes });
  }

  let f = fake({ endpoints: ['https://push.example/a', 'https://gone.example/b', 'https://bad.example/c'] });
  let r = await F.handle(req({ action: 'tick' }), env, f), b = await r.json();
  assert.equal(r.status, 200); assert.deepEqual(b, { ok: true, due: 3, sent: 1, gone: 1, failed: 1 });
  assert.deepEqual(f.deleted, ['eq.https://gone.example/b'], 'a dead address leaves the table');
  for (const p of f.pushes) {
    assert.equal(p.bodyLen, 0, 'the push carries nothing: no names');
    const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(p.headers.Authorization);
    assert.equal(k, pubRaw);
    const [h, c, s] = t.split('.');
    assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, new URL(p.url).origin);
    assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + c), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), 'signed with the server\'s key');
    assert.equal(p.headers.TTL, '21600'); assert.equal(p.headers.Urgency, 'high');
  }

  // nothing due: nothing is sent, and the keys are not needed
  f = fake({ endpoints: [] });
  r = await F.handle(req({ action: 'tick' }), { ...env, VAPID_PRIVATE_JWK: '' }, f); b = await r.json();
  assert.equal(r.status, 200); assert.deepEqual(b, { ok: true, due: 0, sent: 0, gone: 0, failed: 0 }); assert.equal(f.pushes.length, 0);
  f = fake({ endpoints: ['https://push.example/a'] });
  r = await F.handle(req({ action: 'tick' }), { ...env, VAPID_PRIVATE_JWK: '' }, f); assert.equal(r.status, 503); assert.equal(f.pushes.length, 0);
  f = fake({ tickStatus: 500 });
  r = await F.handle(req({ action: 'tick' }), env, f); assert.equal(r.status, 502); assert.equal(f.pushes.length, 0);

  // «what was this push about»: the words, the section and the alert's number; the expiry one opens «شهر الإكسباير»
  f = fake({ what: { id: 7, title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 5', tab: 'expiry' } });
  r = await F.handle(req({ action: 'what', endpoint: 'https://push.example/a' }), env, f); b = await r.json();
  assert.deepEqual(b, { id: '7', title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 5', tab: 'expiry', view: 'expired' });
  assert.deepEqual(JSON.parse(f.calls[0].o.body), { p_endpoint: 'https://push.example/a' });
  f = fake({ what: { id: 8, title: 'صور مطلوبة', body: 'أصناف جديدة محتاجة صور: 3', tab: 'photos' } });
  b = await (await F.handle(req({ action: 'what', endpoint: 'https://push.example/a' }), env, f)).json(); assert.equal(b.view, '');
  // «حساب معدّي الحد اتحرك» (owner 2026-12-21): the database says where the tap goes (the account, or «over»)
  f = fake({ what: { id: 9, title: 'حساب معدّي الحد اتحرك', body: 'سامي التجربة: فاتورة بيع', tab: 'customers', view: '201' } });
  b = await (await F.handle(req({ action: 'what', endpoint: 'https://push.example/a' }), env, f)).json(); assert.deepEqual([b.tab, b.view], ['customers', '201']);
  // not a work alert (or an address nobody saved): empty, the worker asks asker-chat
  b = await (await F.handle(req({ action: 'what', endpoint: 'https://push.example/x' }), env, fake({ what: null }))).json(); assert.deepEqual(b, {});
  assert.equal((await F.handle(req({ action: 'what', endpoint: 'http://plain.example/x' }), env, fake())).status, 400);

  // the guards
  assert.equal((await F.handle(req({ action: 'tick' }, { origin: 'https://evil.example' }), env, fake())).status, 403);
  assert.equal((await F.handle(req({ action: 'tick' }, { origin: null }), env, fake())).status, 403);
  assert.equal((await F.handle(req({}, { method: 'GET' }), env, fake())).status, 405);
  assert.equal((await F.handle(req({ action: 'send' }), env, fake())).status, 400);
  assert.equal((await F.handle(req({ action: 'tick' }), { ...env, SUPABASE_SERVICE_ROLE_KEY: '' }, fake())).status, 503);
  console.log('asker-work ok');
})().catch((e) => { console.error(e); process.exit(1); });
