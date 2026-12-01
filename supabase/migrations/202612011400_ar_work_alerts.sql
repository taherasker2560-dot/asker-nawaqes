-- 202612011400_ar_work_alerts (applied only with the owner's approval)
-- Owner 2026-12-01: «عاوز تنبيه صوتى على ابليكيشنات اليوزر لحظه وصول صور مطلوبه و لحظه تجهيز المنتهى الصلاحيه اول كل شهر و عاوز تجهيز الاكسبير كل صنف تحت زر تم التحضير يدوس عليه
-- يبعتلى» then «ابينها بس عدل ساعه طلب الاكسباير خليها الساعه ١٢ ظهر ولو يوم جمعه اجله لليوم اللى بعده» (mockup staff_alerts_mockup_2026-12-01).
--   1) ar_chat_staff_push_save: any active staff member may save his phone (before: «care» only). Who gets what is still decided per kind of push.
--   2) ar_work_alerts: one row per alert. For the owner (for_owner) or for active staff holding any of perms. Pushed once (asker-work); an open page speaks «say».
--   3) ar_expiry_done + ar_expiry_mark: «✅ تم التحضير» under each item of «شهر الإكسباير».
--   4) ar_work_tick() (asker-work, every minute): what was marked prepared goes to the owner in ONE line when the oldest of it is two minutes old (said by his phone through
--      ar_laptop_news / ar_sync_news, and pushed); new entries of «صور مطلوبة», quiet one minute, 09:00-23:59 Cairo, become one alert for staff with «صور مطلوبة».
--   5) ar_work_expiry(p_key, p_ym, p_count): the laptop says the month's list is ready (it picks the day and 12:00): one alert per month for staff with «الصلاحيات».
-- Rollback: select cron.unschedule('ar-work-tick'); drop function public.ar_work_tick(), public.ar_work_what(text), public.ar_work_expiry(text, text, integer), public.ar_expiry_mark(bigint, text, text, boolean);
--   drop table public.ar_expiry_done, public.ar_work_alerts, public.ar_work_state; and put the staff check of ar_chat_staff_push_save back to ar_staff_can(array['care']).

create or replace function public.ar_chat_staff_push_save(p_endpoint text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid and not (select public.ar_is_staff()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then return jsonb_build_object('ok', false, 'error', 'bad_endpoint'); end if;
  -- at most 5 phones a person
  if (select count(*) from public.ar_chat_staff_push where user_id = v_me and endpoint <> p_endpoint) >= 5 then
    delete from public.ar_chat_staff_push where endpoint in (select endpoint from public.ar_chat_staff_push where user_id = v_me order by created_at limit 1);
  end if;
  insert into public.ar_chat_staff_push (endpoint, user_id) values (p_endpoint, v_me)
  on conflict (endpoint) do update set user_id = excluded.user_id, created_at = now();
  return jsonb_build_object('ok', true);
end $function$;

create table if not exists public.ar_work_alerts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('photos', 'expiry', 'prepared')),
  for_owner boolean not null default false,
  perms text[] not null default '{}',
  title text not null check (char_length(title) <= 80),
  body text not null check (char_length(body) <= 200),
  say text not null default '' check (char_length(say) <= 200),
  tab text not null default '' check (char_length(tab) <= 30),
  dedupe text unique check (char_length(dedupe) <= 60),
  created_at timestamptz not null default now(),
  pushed_at timestamptz
);
create index if not exists ar_work_alerts_new on public.ar_work_alerts (created_at);
alter table public.ar_work_alerts enable row level security;
revoke all on public.ar_work_alerts from anon, authenticated;
grant select on public.ar_work_alerts to authenticated;
drop policy if exists "Owner reads ar work alerts" on public.ar_work_alerts;
create policy "Owner reads ar work alerts" on public.ar_work_alerts for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);
drop policy if exists "Staff reads ar work alerts" on public.ar_work_alerts;
create policy "Staff reads ar work alerts" on public.ar_work_alerts for select to authenticated
  using (not for_owner and public.ar_staff_can(perms));

-- where the photo alerts stopped (starts now: what is already on the list is not told again)
create table if not exists public.ar_work_state (k text primary key, at timestamptz not null);
alter table public.ar_work_state enable row level security;
revoke all on public.ar_work_state from anon, authenticated;
insert into public.ar_work_state (k, at) values ('photos', now()) on conflict (k) do nothing;

-- one line of «شهر الإكسباير» = one item in one month (the page adds up the month's batches)
create table if not exists public.ar_expiry_done (
  item_id bigint not null check (item_id > 0),
  ym text not null check (ym ~ '^[0-9]{4}-[0-9]{2}$'),
  name text not null check (char_length(name) between 1 and 250),
  done_by uuid not null,
  done_by_name text not null check (char_length(done_by_name) between 1 and 120),
  done_at timestamptz not null default now(),
  told_at timestamptz,
  primary key (item_id, ym)
);
create index if not exists ar_expiry_done_ym on public.ar_expiry_done (ym);
alter table public.ar_expiry_done enable row level security;
revoke all on public.ar_expiry_done from anon, authenticated;
grant select on public.ar_expiry_done to authenticated;
drop policy if exists "Owner reads ar expiry done" on public.ar_expiry_done;
create policy "Owner reads ar expiry done" on public.ar_expiry_done for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);
drop policy if exists "Staff reads ar expiry done" on public.ar_expiry_done;
create policy "Staff reads ar expiry done" on public.ar_expiry_done for select to authenticated
  using ((select public.ar_staff_can(array['expiry'])));

-- «✅ تم التحضير» (p_on) and its «تراجع» (not p_on: only the one who marked it, or the owner)
create or replace function public.ar_expiry_mark(p_item bigint, p_ym text, p_name text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := (select auth.uid());
  v_owner boolean := coalesce((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid, false);
  v_who text;
  v_row public.ar_expiry_done;
begin
  if not v_owner and not (select public.ar_staff_can(array['expiry'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_item is null or p_item <= 0 or p_ym is null or p_ym !~ '^[0-9]{4}-[0-9]{2}$' or btrim(coalesce(p_name, '')) = '' then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if coalesce(p_on, false) then
    if v_owner then v_who := 'صاحب الصيدلية';
    else select coalesce(nullif(btrim(s.name), ''), 'مستخدم') into v_who from public.ar_staff s where s.user_id = v_me;
    end if;
    -- his own mark is never told back to him
    insert into public.ar_expiry_done (item_id, ym, name, done_by, done_by_name, told_at)
    values (p_item, p_ym, left(btrim(p_name), 250), v_me, left(v_who, 120), case when v_owner then now() end)
    on conflict (item_id, ym) do nothing;
  else
    delete from public.ar_expiry_done d where d.item_id = p_item and d.ym = p_ym and (v_owner or d.done_by = v_me);
  end if;
  select * into v_row from public.ar_expiry_done d where d.item_id = p_item and d.ym = p_ym;
  return jsonb_build_object('ok', true, 'done', v_row.item_id is not null, 'by', v_row.done_by_name, 'by_id', v_row.done_by, 'at', v_row.done_at);
end $function$;
revoke all on function public.ar_expiry_mark(bigint, text, text, boolean) from public, anon;
grant execute on function public.ar_expiry_mark(bigint, text, text, boolean) to authenticated;

-- every minute (asker-work): make the due alerts, then hand back the phones to push (each alert is pushed once)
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

  -- 3) the phones of what is not pushed yet (an alert older than 6 hours is no news)
  with due as (update public.ar_work_alerts a set pushed_at = now() where a.pushed_at is null and a.created_at > now() - interval '6 hours' returning a.for_owner, a.perms)
  select coalesce(jsonb_agg(distinct p.endpoint), '[]'::jsonb) into v_to
    from public.ar_chat_staff_push p join due d
      on (d.for_owner and p.user_id = v_owner)
      or (not d.for_owner and exists (select 1 from public.ar_staff s where s.user_id = p.user_id and s.active and s.perms && d.perms));
  return jsonb_build_object('endpoints', v_to);
end $function$;
revoke all on function public.ar_work_tick() from public, anon, authenticated;
grant execute on function public.ar_work_tick() to service_role;

-- what the push to this phone was about: the newest alert pushed in the last 3 minutes that its person may see (null = not one of these)
create or replace function public.ar_work_what(p_endpoint text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'tab', a.tab)
    from public.ar_chat_staff_push p
    join public.ar_work_alerts a on a.pushed_at > now() - interval '3 minutes'
     and ((a.for_owner and p.user_id = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid)
       or (not a.for_owner and exists (select 1 from public.ar_staff s where s.user_id = p.user_id and s.active and s.perms && a.perms)))
   where p.endpoint = p_endpoint
   order by a.pushed_at desc, a.id desc
   limit 1
$function$;
revoke all on function public.ar_work_what(text) from public, anon, authenticated;
grant execute on function public.ar_work_what(text) to service_role;

-- the laptop: the month's expiry list is ready (once per month)
create or replace function public.ar_work_expiry(p_key text, p_ym text, p_count integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_months constant text[] := array['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  v_hash text;
  v_month text;
  v_id bigint;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{32,128}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if p_ym is null or p_ym !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or p_count is null or p_count < 0 or p_count > 5000 then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  v_month := v_months[split_part(p_ym, '-', 2)::int];
  insert into public.ar_work_alerts (kind, perms, title, body, say, tab, dedupe)
  values ('expiry', array['expiry'], 'إكسبير ' || v_month || ' جاهز', 'أصناف محتاجة تحضير: ' || p_count, 'كشف إكسبير ' || v_month || ' جاهز للتحضير', 'expiry', 'expiry-' || p_ym)
  on conflict (dedupe) do nothing
  returning id into v_id;
  return jsonb_build_object('ok', true, 'added', v_id is not null);
end $function$;
revoke all on function public.ar_work_expiry(text, text, integer) from public;
grant execute on function public.ar_work_expiry(text, text, integer) to anon, authenticated;

select cron.schedule('ar-work-tick', '* * * * *', $job$
    select net.http_post(
      url := 'https://qwrzdjdgvanmhaicncuk.supabase.co/functions/v1/asker-work',
      body := '{"action":"tick"}'::jsonb,
      headers := '{"Content-Type":"application/json","Origin":"https://taherasker2560-dot.github.io"}'::jsonb,
      timeout_milliseconds := 20000
    );
  $job$);
