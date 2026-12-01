// The work alerts in the page (owner 2026-12-01, ar/work-alerts.js) and their migration 202612011400: who is told, what is said out loud, and that the new tables are
// closed to everyone but the owner and the users with the section.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const W = require('../ar/work-alerts.js');

assert.equal(W.wants((p) => ['photos'].includes(p)), true);
assert.equal(W.wants((p) => ['expiry', 'stock'].includes(p)), true);
assert.equal(W.wants((p) => ['tempsale', 'customers'].includes(p)), false, 'no alert for him: no button');

const now = Date.parse('2026-12-01T12:30:00Z'), at = (min) => new Date(now - min * 60e3).toISOString();
const rows = [{ id: 5, kind: 'expiry', say: 'كشف جاهز', created_at: at(20) }, { id: 4, kind: 'photos', say: 'صور جديدة', created_at: at(3) }, { id: 3, kind: 'prepared', say: '', created_at: at(1) }, { id: 2, kind: 'photos', say: 'قديمة', created_at: at(60 * 7) }];
assert.deepEqual(W.toSay(rows, 3, now).map((r) => r.id), [4, 5], 'newer than the last one seen, oldest first');
assert.deepEqual(W.toSay(rows, 5, now), []);
assert.deepEqual(W.toSay(rows, 0, now).map((r) => r.id), [4, 5], 'older than 6 hours is never said, nor one with no sentence');
assert.deepEqual(W.toSay(rows, null, now).map((r) => r.id), [4], 'a phone that never looked: only the last 10 minutes');
assert.deepEqual(W.toSay(null, 0, now), []);

assert.equal(W.iosNotInstalled('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', false), true);
assert.equal(W.iosNotInstalled('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', true), false);
assert.equal(W.iosNotInstalled('Mozilla/5.0 (Linux; Android 14)', false), false);

// ---------- the migration ----------
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '202612011400_ar_work_alerts.sql'), 'utf8');
const code = sql.replace(/--.*$/gm, '');
assert.doesNotMatch(code, /\bdrop\s+(table|function|column)\b/i, 'nothing existing is dropped');
for (const t of ['ar_work_alerts', 'ar_work_state', 'ar_expiry_done']) {
  assert.match(code, new RegExp(`alter table public\\.${t} enable row level security;`), t);
  assert.match(code, new RegExp(`revoke all on public\\.${t} from anon, authenticated;`), t);
}
assert.doesNotMatch(code, /grant (insert|update|delete|all)[^;]*on public\.ar_(work|expiry)/i, 'the page only reads: writing goes through the functions');
assert.doesNotMatch(code, /using \([^;]*(?<!\(select )auth\.uid\(\)/, 'auth.uid() always inside a select');
assert.match(code, /primary key \(item_id, ym\)/, 'one line of the month = one item in one month');
assert.match(code, /if v_me is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid and not \(select public\.ar_is_staff\(\)\)/, 'any active user may save his phone');
for (const f of ['ar_work_tick\\(\\)', 'ar_work_what\\(text\\)']) {
  assert.match(code, new RegExp(`revoke all on function public\\.${f} from public, anon, authenticated;`), f);
  assert.match(code, new RegExp(`grant execute on function public\\.${f} to service_role;`), f);
}
assert.match(code, /revoke all on function public\.ar_expiry_mark\(bigint, text, text, boolean\) from public, anon;/);
assert.match(code, /if p_key is null or p_key !~ '\^\[0-9a-f\]\{32,128\}\$' then raise exception 'bad key'/, 'the laptop\'s key, like the other laptop functions');
assert.equal((code.match(/security definer\s+set search_path to ''/g) || []).length, 5, 'every function with an empty search path');
assert.match(code, /on conflict \(dedupe\) do nothing/, 'one expiry alert a month');
// ---------- the speaking app's join link (dormant until Google's push is set up) ----------
const C = '0123456789abcdef0123456789abcdef';
assert.equal(W.APP_READY, false, 'the app button stays hidden until Firebase is set up');
assert.equal(W.appLink(C), 'intent://pair?c=' + C + '#Intent;scheme=askerwork;package=com.askerpharmacy.work;S.browser_fallback_url=' + encodeURIComponent('https://github.com/taherasker2560-dot/asker-nawaqes/releases/download/work-build/asker-work.apk') + ';end');
assert.equal(W.appLink('XYZ'), ''); assert.equal(W.appLink(C + '0'), ''); assert.equal(W.appLink(null), '');
assert.equal(W.isAndroid('Mozilla/5.0 (Linux; Android 14; SM-A525F)'), true); assert.equal(W.isAndroid('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), false);

// ---------- migration 202612011700: the app phones ----------
const sql2 = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '202612011700_ar_work_devices.sql'), 'utf8');
const code2 = sql2.replace(/--.*$/gm, '');
assert.doesNotMatch(code2, /\bdrop\s+(table|function|column)\b/i, 'nothing existing is dropped');
for (const t of ['ar_work_devices', 'ar_work_pairs']) {
  assert.match(code2, new RegExp(`alter table public\\.${t} enable row level security;`), t);
  assert.match(code2, new RegExp(`revoke all on public\\.${t} from anon, authenticated;`), t);
}
assert.doesNotMatch(code2, /create policy/i, 'the phones\' tokens are closed to every page');
assert.doesNotMatch(code2, /grant [^;]* on public\.ar_work_(devices|pairs)/i);
for (const f of ['ar_work_pair_finish\\(text, text, text\\)', 'ar_work_device_token\\(uuid, text, text, text\\)', 'ar_work_tick\\(\\)']) {
  assert.match(code2, new RegExp(`revoke all on function public\\.${f} from public, anon, authenticated;`), f);
  assert.match(code2, new RegExp(`grant execute on function public\\.${f} to service_role;`), f);
}
for (const f of ['ar_work_pair_new\\(\\)', 'ar_work_my_devices\\(\\)']) {
  assert.match(code2, new RegExp(`revoke all on function public\\.${f} from public, anon;`), f);
  assert.match(code2, new RegExp(`grant execute on function public\\.${f} to authenticated;`), f);
}
assert.equal((code2.match(/security definer\s+set search_path to ''/g) || []).length, 5, 'every function with an empty search path');
assert.match(code2, /code_hash = encode\(sha256\(convert_to\(p_code, 'UTF8'\)\), 'hex'\) and c\.expires_at > now\(\)/, 'a code is used once, and only in its 10 minutes');
assert.match(code2, /interval '10 minutes'/);
assert.match(code2, /secret_hash = encode\(sha256\(convert_to\(p_secret, 'UTF8'\)\), 'hex'\)/, 'a new token needs the phone\'s own key');
assert.match(code2, /order by x\.seen_at desc limit 5/, '5 phones a person');
assert.match(code2, /if v_me is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid and not \(select public\.ar_is_staff\(\)\)/);
// the tick keeps every step of 202612011400 and hands back both lists
for (const piece of ["'expiry_done'", "array['photos'], 'صور مطلوبة'", "interval '6 hours'", "'endpoints', v_to, 'apps', v_apps", "pg_advisory_xact_lock(hashtext('public.ar_work_tick'))", 'v_hour >= 9'])
  assert.ok(code2.includes(piece), 'the tick keeps: ' + piece);
console.log('work alerts ok');
