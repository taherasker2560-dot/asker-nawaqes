// asker-work: the work alerts of the system's users and the owner (owner 2026-12-01; migrations 202612011400 and 202612011700):
//   POST {action:'tick'}            (pg_cron every minute): ar_work_tick() makes what is due (a prepared-items line for the owner, a «صور مطلوبة» alert for the users who
//                                   take photos) and returns, for the alerts not pushed yet, the browsers' push addresses (with their user) and the phones that have the
//                                   app «تنبيهات الشغل» (with the alert's words). The app phones get a Google push (Firebase Cloud Messaging, a data message the app says
//                                   out loud); the browsers get an EMPTY web push with a VAPID header, except a user whose app already got it. A dead address or token is dropped.
//   POST {action:'what', endpoint}  (the system's worker ar/sw.js, after a push): the work alert this phone was just pushed, or {} when the push was about
//                                   something else (the worker then asks asker-chat). Only an address the pharmacy saved gets an answer. {id, title, body, tab, view}
//   POST {action:'pair', code, token, version}           (the app, from the system's join link): the phone is kept under the user whose one-time code it brings;
//                                                        the answer carries the app's own key {ok, device, secret, name}
//   POST {action:'token', device, secret, token, version} (the app): Google gave the phone a new token
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (set by Supabase), VAPID_PRIVATE_JWK, VAPID_PUBLIC_KEY, VAPID_SUBJECT (the same as asker-chat's), ALLOWED_ORIGINS (optional),
//   FCM_SERVICE_ACCOUNT (the Firebase service account JSON, set by the owner; without it no app phone is pushed and the browsers keep theirs).
// Deploy with --no-verify-jwt (pg_cron and the app have no sign-in; calling 'tick' early only sends what is due once: ar_work_tick marks it).

type Env = Record<string, string | undefined>;
const DEFAULT_ORIGINS = 'https://taherasker2560-dot.github.io';
const DEFAULT_SUBJECT = 'https://taherasker2560-dot.github.io/asker-nawaqes/';
const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 15000, BATCH = 25, TTL = '21600';   // a work alert older than 6 hours is no news: the push service drops it

const list = (v: string | undefined) => String(v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
function cors(origin: string | null, env: Env, requested?: string | null): Record<string, string> {
  const allowed = list(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS);
  const extra = String(requested || '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9-]{1,64}$/.test(h)).slice(0, 30);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': [...new Set(['authorization', 'x-client-info', 'apikey', 'content-type', ...extra])].join(', '),
    'Access-Control-Max-Age': '600', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin',
  };
  if (origin && allowed.includes(origin.toLowerCase())) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}
const reply = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const serviceHeaders = (k: string): Record<string, string> => k.startsWith('sb_') ? { apikey: k } : { Authorization: 'Bearer ' + k, apikey: k };
const enc = (s: string) => new TextEncoder().encode(s);
export function b64url(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// the VAPID header of one push (RFC 8292), the same as asker-chat's
export async function vapidAuth(endpoint: string, env: Env, now = Date.now()): Promise<string> {
  const header = b64url(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || DEFAULT_SUBJECT })));
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK || '{}');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(header + '.' + claims)));
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

// ---------- Google's push (Firebase Cloud Messaging HTTP v1) ----------
type ServiceAccount = { client_email: string; private_key: string; project_id: string };
export function serviceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    if (typeof j.client_email !== 'string' || typeof j.private_key !== 'string' || !/^[a-z0-9-]{4,40}$/.test(String(j.project_id || ''))) return null;
    if (!j.private_key.includes('PRIVATE KEY')) return null;
    return { client_email: j.client_email, private_key: j.private_key, project_id: j.project_id };
  } catch { return null; }
}
let access: { token: string; until: number; who: string } | null = null;
export function forgetAccess() { access = null; }
// a short-lived Google access token from the service account (a signed JWT exchanged at Google's token address), kept until 5 minutes before it ends
export async function googleAccess(sa: ServiceAccount, fetchImpl: typeof fetch, now = Date.now()): Promise<string> {
  if (access && access.who === sa.client_email && access.until - 5 * 60e3 > now) return access.token;
  const iat = Math.floor(now / 1000);
  const header = b64url(enc(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(enc(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: TOKEN_URI, iat, exp: iat + 3600 })));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc(header + '.' + claims)));
  const r = await fetchImpl(TOKEN_URI, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + header + '.' + claims + '.' + b64url(sig),
  });
  if (!r.ok) throw new Error('google token ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
  const j = await r.json();
  access = { token: String(j.access_token), until: now + (Number(j.expires_in) || 3600) * 1000, who: sa.client_email };
  return access.token;
}
type AppTarget = { token: string; user: string; id: string; title: string; body: string; say: string; tab: string };
const text = (v: unknown, n: number) => String(v ?? '').slice(0, n);
export function appTargets(v: unknown): AppTarget[] {
  // deno-lint-ignore no-explicit-any
  return (Array.isArray(v) ? v : []).filter((a: any) => a && typeof a.token === 'string' && a.token.length >= 20 && a.token.length <= 4096 && !/\s/.test(a.token) && a.title)
    // deno-lint-ignore no-explicit-any
    .map((a: any) => ({ token: a.token, user: text(a.user, 64), id: text(a.id, 20), title: text(a.title, 80), body: text(a.body, 200), say: text(a.say, 200), tab: text(a.tab, 30) }));
}
// what the browsers get: an address, or {endpoint, user} since 202612011700
export function webTargets(v: unknown): { endpoint: string; user: string }[] {
  // deno-lint-ignore no-explicit-any
  return (Array.isArray(v) ? v : []).map((e: any) => typeof e === 'string' ? { endpoint: e, user: '' } : e && typeof e.endpoint === 'string' ? { endpoint: e.endpoint, user: text(e.user, 64) } : null)
    .filter((e): e is { endpoint: string; user: string } => !!e && /^https:\/\//.test(e.endpoint));
}

export async function handle(req: Request, env: Env, fetchImpl: typeof fetch): Promise<Response> {
  const headers = cors(req.headers.get('origin'), env, req.headers.get('access-control-request-headers'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply(405, { error: 'method' }, headers);
  if (!headers['Access-Control-Allow-Origin']) return reply(403, { error: 'origin' }, headers);
  const service = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!env.SUPABASE_URL || !service) return reply(503, { error: 'not-configured' }, headers);
  let body: { action?: unknown; endpoint?: unknown; code?: unknown; token?: unknown; version?: unknown; device?: unknown; secret?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: 'body' }, headers); }
  const base = env.SUPABASE_URL.replace(/\/$/, ''), sh = serviceHeaders(service);
  const call = (path: string, init: RequestInit = {}) => fetchImpl(base + path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const rpc = (name: string, args: unknown) => call('/rest/v1/rpc/' + name, { method: 'POST', headers: { ...sh, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const token = String(body.token || ''), version = String(body.version || '').slice(0, 20);
  const goodToken = token.length >= 20 && token.length <= 4096 && !/\s/.test(token);

  if (body.action === 'what') {
    const ep = String(body.endpoint || '');
    if (!/^https:\/\//.test(ep) || ep.length > 1000) return reply(400, { error: 'bad' }, headers);
    const r = await rpc('ar_work_what', { p_endpoint: ep });
    if (!r.ok) return reply(502, { error: 'what' }, headers);
    const d = await r.json().catch(() => null);
    // «expiry» opens «شهر الإكسباير» (the view 'expired' of «الصلاحيات»); the number lets the worker tell each alert once
    return reply(200, d && typeof d === 'object' && d.title ? { id: String(d.id), title: String(d.title), body: String(d.body || ''), tab: String(d.tab || ''), view: d.tab === 'expiry' ? 'expired' : '' } : {}, headers);
  }

  if (body.action === 'pair') {
    const code = String(body.code || '');
    if (!/^[0-9a-f]{32}$/.test(code)) return reply(200, { ok: false, error: 'code' }, headers);
    if (!goodToken) return reply(200, { ok: false, error: 'token' }, headers);
    const r = await rpc('ar_work_pair_finish', { p_code: code, p_token: token, p_version: version });
    if (!r.ok) return reply(502, { ok: false, error: 'server' }, headers);
    const d = await r.json().catch(() => null);
    return reply(200, d && typeof d === 'object' ? d : { ok: false, error: 'server' }, headers);
  }

  if (body.action === 'token') {
    const device = String(body.device || ''), secret = String(body.secret || '');
    if (!/^[0-9a-f-]{36}$/.test(device) || !/^[0-9a-f]{64}$/.test(secret) || !goodToken) return reply(200, { ok: false, error: 'bad' }, headers);
    const r = await rpc('ar_work_device_token', { p_device: device, p_secret: secret, p_token: token, p_version: version });
    if (!r.ok) return reply(502, { ok: false, error: 'server' }, headers);
    return reply(200, await r.json().catch(() => ({ ok: false })), headers);
  }

  if (body.action !== 'tick') return reply(400, { error: 'action' }, headers);
  const r = await rpc('ar_work_tick', {});
  if (!r.ok) { console.log('asker-work tick', r.status, (await r.text().catch(() => '')).slice(0, 300)); return reply(502, { error: 'tick' }, headers); }
  const x = await r.json().catch(() => null);
  const apps = appTargets(x && x.apps);
  const sa = serviceAccount(env.FCM_SERVICE_ACCOUNT);
  const app = { due: apps.length, sent: 0, gone: 0, failed: 0, ready: !!sa };

  // the app phones first: a user whose app got the alert is not rung by the browser too
  const appUsers = new Set<string>();
  if (apps.length && sa) {
    let bearer = '';
    try { bearer = await googleAccess(sa, fetchImpl); } catch (e) { console.log('asker-work google', String((e as Error)?.message || e).slice(0, 300)); }
    if (bearer) {
      const one = async (a: AppTarget) => {
        try {
          const p = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
            method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: { token: a.token, data: { id: a.id, title: a.title, body: a.body, say: a.say, tab: a.tab, view: a.tab === 'expiry' ? 'expired' : '' }, android: { priority: 'HIGH', ttl: TTL + 's' } } }),
          });
          if (p.ok) { app.sent++; appUsers.add(a.user); return; }
          const t = (await p.text().catch(() => '')).slice(0, 400);
          if (p.status === 404 || /UNREGISTERED/.test(t) || (p.status === 400 && /registration token/i.test(t))) {
            app.gone++;
            await call('/rest/v1/ar_work_devices?token=eq.' + encodeURIComponent(a.token), { method: 'DELETE', headers: { ...sh, Prefer: 'return=minimal' } });
          } else { app.failed++; console.log('asker-work app push', p.status, t.slice(0, 200)); }
        } catch (e) { app.failed++; console.log('asker-work app push error', String((e as Error)?.message || e).slice(0, 200)); }
      };
      for (let i = 0; i < apps.length; i += BATCH) await Promise.all(apps.slice(i, i + BATCH).map(one));
    } else app.failed = apps.length;
  } else if (apps.length) console.log('asker-work: app phones are due but FCM_SERVICE_ACCOUNT is not set');

  const endpoints = [...new Set(webTargets(x && x.endpoints).filter((e) => !(e.user && appUsers.has(e.user))).map((e) => e.endpoint))];
  let sent = 0, gone = 0, failed = 0;
  if (endpoints.length && (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC_KEY)) return reply(503, { error: 'not-configured', app }, headers);
  async function one(ep: string) {
    const host = (() => { try { return new URL(ep).host; } catch { return '?'; } })();
    try {
      const p = await fetchImpl(ep, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS), body: new Uint8Array(0), headers: { Authorization: await vapidAuth(ep, env), TTL, Urgency: 'high' } });
      if (p.status === 404 || p.status === 410) {
        gone++;
        await call('/rest/v1/ar_chat_staff_push?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE', headers: { ...sh, Prefer: 'return=minimal' } });
      } else if (p.ok) sent++;
      else { failed++; console.log('asker-work push', host, p.status, (await p.text().catch(() => '')).slice(0, 300)); }
    } catch (e) {
      failed++; console.log('asker-work push', host, 'error', String((e as Error)?.message || e).slice(0, 300));
    }
  }
  for (let i = 0; i < endpoints.length; i += BATCH) await Promise.all(endpoints.slice(i, i + BATCH).map(one));
  return reply(200, { ok: true, due: endpoints.length, sent, gone, failed, app }, headers);
}

// deno-lint-ignore no-explicit-any
const deno = (globalThis as any).Deno;
if (deno) deno.serve((req: Request) => handle(req, deno.env.toObject(), fetch));
