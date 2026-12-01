// Function asker-work (owner 2026-12-01, the work alerts): every minute ar_work_tick() makes what is due and hands back the browsers' addresses and the app phones;
// the app phones get a Google push (FCM v1, a data message with the words) signed with the service account; the browsers an EMPTY web push with a VAPID header,
// except a user whose app got it; dead addresses and tokens are dropped; the app joins with a one-time code and tells a new token with its own key.
// Fake Supabase, Google and push service: nothing real.
const assert = require('node:assert/strict'), path = require('node:path'), crypto = require('node:crypto'), { pathToFileURL } = require('node:url');
(async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', 'asker-work', 'index.ts')).href);
  const ORIGIN = 'https://taherasker2560-dot.github.io';
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pubJwk = publicKey.export({ format: 'jwk' });
  const pubRaw = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]).toString('base64url');
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const SA = JSON.stringify({ type: 'service_account', project_id: 'asker-work-test', client_email: 'push@asker-work-test.iam.gserviceaccount.com', private_key: rsa.privateKey.export({ format: 'pem', type: 'pkcs8' }), token_uri: 'https://oauth2.googleapis.com/token' });
  const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service', VAPID_PRIVATE_JWK: JSON.stringify(privateKey.export({ format: 'jwk' })), VAPID_PUBLIC_KEY: pubRaw };
  const req = (body, o = {}) => new Request('https://p.supabase.co/functions/v1/asker-work', { method: o.method || 'POST', headers: { 'content-type': 'application/json', ...(o.origin === null ? {} : { origin: o.origin || ORIGIN }) }, body: o.method === 'GET' ? undefined : JSON.stringify(body) });
  const TOK = (n) => 'fcm-token-' + String(n).padStart(20, '0');
  function fake({ endpoints = [], apps = [], tickStatus = 200, what = null, rpcAnswer = null, google = 200, fcm = {} } = {}) {
    const calls = [], deleted = [], pushes = [], fcms = [], oauth = [];
    const f = async (url, o = {}) => {
      calls.push({ url, o });
      const u = new URL(url);
      if (u.hostname.endsWith('.example')) {
        pushes.push({ url, headers: o.headers, bodyLen: o.body ? o.body.length : 0 });
        return new Response('', { status: u.hostname === 'gone.example' ? 410 : u.hostname === 'bad.example' ? 500 : 201 });
      }
      if (u.hostname === 'oauth2.googleapis.com') { oauth.push(String(o.body)); return google === 200 ? new Response(JSON.stringify({ access_token: 'ya29.test', expires_in: 3599 })) : new Response('no', { status: google }); }
      if (u.hostname === 'fcm.googleapis.com') {
        const m = JSON.parse(o.body).message; fcms.push({ url, headers: o.headers, m });
        const st = fcm[m.token] || 200;
        return new Response(st === 200 ? '{"name":"x"}' : st === 404 ? '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}' : '{"error":{"status":"INTERNAL"}}', { status: st });
      }
      if (u.pathname === '/rest/v1/rpc/ar_work_tick') return tickStatus === 200 ? new Response(JSON.stringify({ endpoints, apps })) : new Response('boom', { status: tickStatus });
      if (u.pathname === '/rest/v1/rpc/ar_work_what') return new Response(JSON.stringify(what));
      if (u.pathname.startsWith('/rest/v1/rpc/ar_work_')) return new Response(JSON.stringify(rpcAnswer));
      if ((u.pathname === '/rest/v1/ar_chat_staff_push' || u.pathname === '/rest/v1/ar_work_devices') && o.method === 'DELETE') { deleted.push(u.pathname.split('/').pop() + ' ' + decodeURIComponent(u.search.slice(1))); return new Response(null, { status: 204 }); }
      throw Error('unexpected ' + url);
    };
    return Object.assign(f, { calls, deleted, pushes, fcms, oauth });
  }
  const tick = (e, f) => F.handle(req({ action: 'tick' }), e, f);

  // ---- the browsers only (no app phones): an address as before, or {endpoint, user} ----
  let f = fake({ endpoints: ['https://push.example/a', { endpoint: 'https://gone.example/b', user: 'u2' }, 'https://bad.example/c'] });
  let r = await tick(env, f), b = await r.json();
  assert.equal(r.status, 200); assert.deepEqual(b, { ok: true, due: 3, sent: 1, gone: 1, failed: 1, app: { due: 0, sent: 0, gone: 0, failed: 0, ready: false } });
  assert.deepEqual(f.deleted, ['ar_chat_staff_push endpoint=eq.https://gone.example/b'], 'a dead address leaves the table');
  for (const p of f.pushes) {
    assert.equal(p.bodyLen, 0, 'the push carries nothing: no names');
    const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(p.headers.Authorization);
    assert.equal(k, pubRaw);
    const [h, c, s] = t.split('.');
    assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, new URL(p.url).origin);
    assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + c), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), 'signed with the server\'s key');
    assert.equal(p.headers.TTL, '21600'); assert.equal(p.headers.Urgency, 'high');
  }

  // ---- the app phones: one Google token for the whole tick, a data message with the words, the user's browser left out ----
  F.forgetAccess();
  const apps = [
    { token: TOK(1), user: 'u1', id: '41', title: 'صور مطلوبة', body: 'أصناف جديدة محتاجة صور: 3', say: 'فيه صور مطلوبة جديدة', tab: 'photos' },
    { token: TOK(2), user: 'u2', id: '42', title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 50', say: 'كشف إكسبير ديسمبر جاهز للتحضير', tab: 'expiry' },
    { token: TOK(3), user: 'u3', id: '41', title: 'صور مطلوبة', body: 'x', say: 'y', tab: 'photos' },
    { token: 'short', user: 'u4', title: 'x' },
  ];
  f = fake({ endpoints: [{ endpoint: 'https://push.example/u1', user: 'u1' }, { endpoint: 'https://push.example/u3', user: 'u3' }, { endpoint: 'https://push.example/u5', user: 'u5' }], apps, fcm: { [TOK(3)]: 404 } });
  r = await tick({ ...env, FCM_SERVICE_ACCOUNT: SA }, f); b = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(b.app, { due: 3, sent: 2, gone: 1, failed: 0, ready: true }, 'a bad token is not even tried; the unregistered one is dropped');
  assert.deepEqual(f.pushes.map((p) => p.url).sort(), ['https://push.example/u3', 'https://push.example/u5'], 'u1 got it in the app; u3\'s app is gone, so the browser still rings');
  assert.deepEqual(f.deleted, ['ar_work_devices token=eq.' + TOK(3)]);
  assert.equal(f.oauth.length, 1, 'one Google token for the whole tick');
  const form = new URLSearchParams(f.oauth[0]);
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [jh, jc, js] = form.get('assertion').split('.');
  const claims = JSON.parse(Buffer.from(jc, 'base64url'));
  assert.deepEqual([claims.iss, claims.scope, claims.aud, claims.exp - claims.iat], ['push@asker-work-test.iam.gserviceaccount.com', 'https://www.googleapis.com/auth/firebase.messaging', 'https://oauth2.googleapis.com/token', 3600]);
  assert.ok(crypto.verify('sha256', Buffer.from(jh + '.' + jc), rsa.publicKey, Buffer.from(js, 'base64url')), 'the JWT is signed with the service account\'s key');
  const m2 = f.fcms.find((x) => x.m.token === TOK(2));
  assert.equal(m2.url, 'https://fcm.googleapis.com/v1/projects/asker-work-test/messages:send');
  assert.equal(m2.headers.Authorization, 'Bearer ya29.test');
  assert.deepEqual(m2.m.data, { id: '42', title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 50', say: 'كشف إكسبير ديسمبر جاهز للتحضير', tab: 'expiry', view: 'expired' });
  assert.deepEqual(m2.m.android, { priority: 'HIGH', ttl: '21600s' });
  assert.ok(Object.values(m2.m.data).every((v) => typeof v === 'string'), 'FCM data values are strings');
  // the Google token is kept for the next tick
  f = fake({ apps: [apps[0]] });
  await tick({ ...env, FCM_SERVICE_ACCOUNT: SA }, f);
  assert.equal(f.oauth.length, 0, 'the kept token is used again');
  // no service account yet: the app phones wait, the browsers keep ringing (nobody is left without the alert)
  f = fake({ endpoints: [{ endpoint: 'https://push.example/u1', user: 'u1' }], apps: [apps[0]] });
  b = await (await tick(env, f)).json();
  assert.deepEqual(b.app, { due: 1, sent: 0, gone: 0, failed: 0, ready: false }); assert.equal(f.fcms.length, 0); assert.equal(b.sent, 1);
  // Google refuses the token: the browsers still ring
  F.forgetAccess();
  f = fake({ endpoints: [{ endpoint: 'https://push.example/u1', user: 'u1' }], apps: [apps[0]], google: 400 });
  b = await (await tick({ ...env, FCM_SERVICE_ACCOUNT: SA }, f)).json();
  assert.equal(b.app.failed, 1); assert.equal(b.sent, 1);
  assert.equal(F.serviceAccount('{"x":1}'), null); assert.equal(F.serviceAccount('not json'), null); assert.equal(F.serviceAccount(''), null);

  // nothing due: nothing is sent, and the keys are not needed
  f = fake({ endpoints: [] });
  r = await tick({ ...env, VAPID_PRIVATE_JWK: '' }, f); b = await r.json();
  assert.equal(r.status, 200); assert.equal(b.due, 0); assert.equal(f.pushes.length, 0);
  f = fake({ endpoints: ['https://push.example/a'] });
  r = await tick({ ...env, VAPID_PRIVATE_JWK: '' }, f); assert.equal(r.status, 503); assert.equal(f.pushes.length, 0);
  f = fake({ tickStatus: 500 });
  r = await tick(env, f); assert.equal(r.status, 502); assert.equal(f.pushes.length, 0);

  // ---- the app joins: the code and its token go to the database; bad shapes never reach it ----
  const CODE = '0123456789abcdef0123456789abcdef';
  f = fake({ rpcAnswer: { ok: true, device: '11111111-2222-4333-8444-555555555555', secret: 'a'.repeat(64), name: 'سارة تجربة' } });
  b = await (await F.handle(req({ action: 'pair', code: CODE, token: TOK(9), version: '1.0' }), env, f)).json();
  assert.equal(b.ok, true); assert.equal(b.name, 'سارة تجربة');
  assert.equal(new URL(f.calls[0].url).pathname, '/rest/v1/rpc/ar_work_pair_finish');
  assert.deepEqual(JSON.parse(f.calls[0].o.body), { p_code: CODE, p_token: TOK(9), p_version: '1.0' });
  f = fake({ rpcAnswer: { ok: false, error: 'code' } });
  b = await (await F.handle(req({ action: 'pair', code: CODE, token: TOK(9) }), env, f)).json(); assert.deepEqual(b, { ok: false, error: 'code' });
  f = fake();
  b = await (await F.handle(req({ action: 'pair', code: 'XYZ', token: TOK(9) }), env, f)).json(); assert.deepEqual(b, { ok: false, error: 'code' }); assert.equal(f.calls.length, 0);
  b = await (await F.handle(req({ action: 'pair', code: CODE, token: 'has space token 1234567890' }), env, f)).json(); assert.deepEqual(b, { ok: false, error: 'token' }); assert.equal(f.calls.length, 0);
  // a new Google token, with the phone's own key
  f = fake({ rpcAnswer: { ok: true } });
  b = await (await F.handle(req({ action: 'token', device: '11111111-2222-4333-8444-555555555555', secret: 'b'.repeat(64), token: TOK(10), version: '1.0' }), env, f)).json();
  assert.deepEqual(b, { ok: true }); assert.equal(new URL(f.calls[0].url).pathname, '/rest/v1/rpc/ar_work_device_token');
  f = fake();
  b = await (await F.handle(req({ action: 'token', device: 'x', secret: 'b'.repeat(64), token: TOK(10) }), env, f)).json(); assert.deepEqual(b, { ok: false, error: 'bad' }); assert.equal(f.calls.length, 0);

  // «what was this push about»: the words, the section and the alert's number; the expiry one opens «شهر الإكسباير»
  f = fake({ what: { id: 7, title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 5', tab: 'expiry' } });
  r = await F.handle(req({ action: 'what', endpoint: 'https://push.example/a' }), env, f); b = await r.json();
  assert.deepEqual(b, { id: '7', title: 'إكسبير ديسمبر جاهز', body: 'أصناف محتاجة تحضير: 5', tab: 'expiry', view: 'expired' });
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
