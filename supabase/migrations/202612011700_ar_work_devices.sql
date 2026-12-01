-- 202612011700_ar_work_devices (applied only with the owner's approval)
-- Owner 2026-12-01: «و ليه منخليش السيستم ينطق بطريقه نطق المنبه؟» then «ا»: the users' Android app «تنبيهات الشغل» (work-android/) SAYS a work alert
-- even with the system closed. It receives Google's push (Firebase Cloud Messaging); this migration joins a phone to its user and hands the
-- function asker-work the joined phones of each due alert, with the alert's words (a data message carries them).
--   1) ar_work_devices: one row per joined phone (its Google token, its own key's hash). Closed: only the functions below touch it.
--   2) ar_work_pairs + ar_work_pair_new(): the system's page (a signed-in user) gets a one-time code (10 minutes) for the join link askerwork://pair?c=…
--   3) ar_work_pair_finish(code, token, version) (asker-work, service): the app brings the code and its token; the phone is kept under that user
--      (5 phones a person at most) and the app gets its own key; ar_work_device_token(): Google gave the phone a new token.
--   4) ar_work_my_devices(): the page shows how many of the user's phones have the app.
--   5) ar_work_tick(): as in 202612011400, and step 3 now hands back the browsers' addresses with their user and the app phones with the words.
-- Rollback: drop function public.ar_work_pair_new(), public.ar_work_pair_finish(text, text, text), public.ar_work_device_token(uuid, text, text, text),
--   public.ar_work_my_devices(); drop table public.ar_work_pairs, public.ar_work_devices; and run the ar_work_tick() of 202612011400 again
--   (the function asker-work reads both answers).

create table if not exists public.ar_work_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  token text not null unique check (char_length(token) between 20 and 4096),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  version text not null default '' check (char_length(version) <= 20),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists ar_work_devices_user on public.ar_work_devices (user_id);
alter table public.ar_work_devices enable row level security;
revoke all on public.ar_work_devices from anon, authenticated;

create table if not exists public.ar_work_pairs (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null,
  expires_at timestamptz not null
);
alter table public.ar_work_pairs enable row level security;
revoke all on public.ar_work_pairs from anon, authenticated;

-- the page: a one-time code for the app (only its hash is kept)
create or replace function public.ar_work_pair_new()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_code text;
begin
  if v_me is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid and not (select public.ar_is_staff()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.ar_work_pairs c where c.expires_at < now() or c.user_id = v_me;
  v_code := replace(gen_random_uuid()::text, '-', '');
  insert into public.ar_work_pairs (code_hash, user_id, expires_at)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), v_me, now() + interval '10 minutes');
  return jsonb_build_object('ok', true, 'code', v_code);
end $function$;
revoke all on function public.ar_work_pair_new() from public, anon;
grant execute on function public.ar_work_pair_new() to authenticated;

-- asker-work: the app brings the code and its Google token
create or replace function public.ar_work_pair_finish(p_code text, p_token text, p_version text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner constant uuid := 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
  v_user uuid;
  v_secret text;
  v_id uuid;
  v_name text;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token ~ '\s' then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  delete from public.ar_work_pairs c where c.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') and c.expires_at > now()
  returning c.user_id into v_user;
  if v_user is null then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  if v_user <> v_owner and not exists (select 1 from public.ar_staff s where s.user_id = v_user and s.active) then
    return jsonb_build_object('ok', false, 'error', 'user');
  end if;
  v_secret := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.ar_work_devices (user_id, token, secret_hash, version)
  values (v_user, p_token, encode(sha256(convert_to(v_secret, 'UTF8')), 'hex'), left(coalesce(p_version, ''), 20))
  on conflict (token) do update set user_id = excluded.user_id, secret_hash = excluded.secret_hash, version = excluded.version, seen_at = now()
  returning id into v_id;
  -- 5 phones a person at most (the newest stay)
  delete from public.ar_work_devices d where d.user_id = v_user
    and d.id not in (select x.id from public.ar_work_devices x where x.user_id = v_user order by x.seen_at desc limit 5);
  v_name := case when v_user = v_owner then 'صاحب الصيدلية'
                 else (select coalesce(nullif(btrim(s.name), ''), 'مستخدم') from public.ar_staff s where s.user_id = v_user) end;
  return jsonb_build_object('ok', true, 'device', v_id, 'secret', v_secret, 'name', v_name);
end $function$;
revoke all on function public.ar_work_pair_finish(text, text, text) from public, anon, authenticated;
grant execute on function public.ar_work_pair_finish(text, text, text) to service_role;

-- asker-work: Google gave a joined phone a new token (the app proves it with its own key)
create or replace function public.ar_work_device_token(p_device uuid, p_secret text, p_token text, p_version text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_device is null or p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'device'); end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token ~ '\s' then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  if not exists (select 1 from public.ar_work_devices d where d.id = p_device and d.secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')) then
    return jsonb_build_object('ok', false, 'error', 'device');
  end if;
  delete from public.ar_work_devices d where d.token = p_token and d.id <> p_device;
  update public.ar_work_devices d set token = p_token, version = left(coalesce(p_version, ''), 20), seen_at = now() where d.id = p_device;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.ar_work_device_token(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.ar_work_device_token(uuid, text, text, text) to service_role;

-- the page: how many of my phones have the app
create or replace function public.ar_work_my_devices()
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select count(*)::int from public.ar_work_devices d where d.user_id = (select auth.uid())
$function$;
revoke all on function public.ar_work_my_devices() from public, anon;
grant execute on function public.ar_work_my_devices() to authenticated;

-- every minute (asker-work): as in 202612011400; step 3 now hands back the browsers' addresses WITH their user, and the app phones with the words
create or replace function public.ar_work_tick()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner constant uuid := 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
  v_months constant text[] := array['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  v_n int; v_people int; v_who text; v_one text; v_ym text; v_line text; v_title text;
  v_mark timestamptz; v_new timestamptz; v_count int;
  v_hour int := extract(hour from now() at time zone 'Africa/Cairo')::int;
  v_to jsonb;
  v_apps jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('public.ar_work_tick'));

  -- 1) «تم التحضير»: when the oldest one not told yet is two minutes old, all of them go in one line
  if exists (select 1 from public.ar_expiry_done d where d.told_at is null and d.done_by <> v_owner and d.done_at <= now() - interval '2 minutes') then
    with told as (update public.ar_expiry_done d set told_at = now() where d.told_at is null and d.done_by <> v_owner returning d.done_by, d.done_by_name, d.name, d.ym)
    select count(*), count(distinct t.done_by), min(t.done_by_name), min(t.name), max(t.ym) into v_n, v_people, v_who, v_one, v_ym from told t;
    v_title := case when v_people = 1 then v_who || ': تم التحضير' else 'تم التحضير' end;
    v_line := case when v_n = 1 then v_one else 'عدد الأصناف ' || v_n end || ' · إكسبير ' || coalesce(v_months[nullif(split_part(v_ym, '-', 2), '')::int], v_ym);
    insert into public.ar_laptop_news (kind, body) values ('expiry_done', left(v_title || '، ' || v_line, 200));
    insert into public.ar_work_alerts (kind, for_owner, title, body, tab) values ('prepared', true, left(v_title, 80), left(v_line, 200), 'expiry');
  end if;

  -- 2) «صور مطلوبة»: new entries (new items, and items with no photo), quiet for a minute so that a batch is one ring; not at night
  select s.at into v_mark from public.ar_work_state s where s.k = 'photos';
  select count(*), max(x.at) into v_count, v_new from (
    select p.added_at as at from public.ar_photo_new p where p.removed_at is null and not p.gone and p.added_at > v_mark
    union all
    select w.added_at from public.ar_photo_wanted w where w.removed_at is null and w.added_at > v_mark) x;
  if v_count > 0 and v_new <= now() - interval '1 minute' and v_hour >= 9 then
    insert into public.ar_work_alerts (kind, perms, title, body, say, tab)
    values ('photos', array['photos'], 'صور مطلوبة', 'أصناف جديدة محتاجة صور: ' || v_count, 'فيه صور مطلوبة جديدة', 'photos');
    update public.ar_work_state s set at = v_new where s.k = 'photos';
  end if;

  delete from public.ar_work_alerts a where a.created_at < now() - interval '30 days';

  -- 3) what is not pushed yet (an alert older than 6 hours is no news): the users it is for, their browsers' push addresses (with the user, so the
  --    function can leave out a user whose app gets it) and their joined app phones with the alert's words
  with due as (
         update public.ar_work_alerts a set pushed_at = now()
          where a.pushed_at is null and a.created_at > now() - interval '6 hours'
         returning a.id, a.for_owner, a.perms, a.title, a.body, a.say, a.tab),
       who as (
         select d.id, d.title, d.body, d.say, d.tab, u.user_id
           from due d
           cross join lateral (
             select v_owner as user_id where d.for_owner
             union
             select s.user_id from public.ar_staff s where not d.for_owner and s.active and s.perms && d.perms) u)
  select coalesce((select jsonb_agg(distinct jsonb_build_object('endpoint', p.endpoint, 'user', p.user_id))
                     from public.ar_chat_staff_push p where p.user_id in (select w.user_id from who w)), '[]'::jsonb),
         coalesce((select jsonb_agg(jsonb_build_object('token', v.token, 'user', v.user_id, 'id', w.id::text, 'title', w.title, 'body', w.body, 'say', w.say, 'tab', w.tab))
                     from who w join public.ar_work_devices v on v.user_id = w.user_id), '[]'::jsonb)
    into v_to, v_apps;
  return jsonb_build_object('endpoints', v_to, 'apps', v_apps);
end $function$;
revoke all on function public.ar_work_tick() from public, anon, authenticated;
grant execute on function public.ar_work_tick() to service_role;
