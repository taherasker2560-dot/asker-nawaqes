-- 202612191900_agza_screen_rec
-- المطلوب: «تسجيلات الشاشة» (طلب المالك 2026-12-19): أجزا بتسجّل اللي بيحصل على شاشتها هي، والمالك بس بيشغّله تاني.
--   التسجيل مش فيديو: نسخ من محتوى الشاشة (كلمات السر متخبية) مضغوطة، بتتبعت من البرنامج كل شوية. مين سجّل = من توكن الدخول.
--   الأقدم من مدة الحفظ بيتمسح لوحده، وكمان لو المساحة عدّت الحد. مش بيدخل في النسخة الاحتياطية (backup-books.ps1).
-- الرجوع: drop function ph.screenrec_state(), ph.screenrec_set(jsonb), ph.screenrec_save(jsonb), ph.screenrec_list(jsonb),
--   ph.screenrec_get(text, integer), ph.screenrec_purge(), ph.screenrec_on(); drop table ph.screen_recs, ph.screen_rec_config;

create table ph.screen_recs (
  tab     text not null check (tab ~ '^[a-z0-9]{6,32}$'),   -- شباك برنامج واحد من ساعة ما اتفتح
  seq     integer not null check (seq >= 0),
  user_id uuid not null,
  from_at timestamptz not null,
  to_at   timestamptz not null,
  frames  integer not null check (frames between 1 and 5000),
  z       boolean not null,                                  -- مضغوط gzip
  data    bytea not null check (octet_length(data) between 1 and 6291456),
  primary key (tab, seq)
);
create index screen_recs_from on ph.screen_recs (from_at);
alter table ph.screen_recs enable row level security;
revoke all on ph.screen_recs from public, anon, authenticated;

-- من غير صف = شغال، 30 يوم، لحد 1024 ميجا. الصف بيتكتب لما المالك يغيّر
create table ph.screen_rec_config (
  id        smallint primary key default 1 check (id = 1),
  enabled   boolean not null default true,
  keep_days integer not null default 30 check (keep_days between 1 and 365),
  max_mb    integer not null default 1024 check (max_mb between 50 and 20480)
);
alter table ph.screen_rec_config enable row level security;
revoke all on ph.screen_rec_config from public, anon, authenticated;

create function ph.screenrec_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.enabled from ph.screen_rec_config c where c.id = 1), true)
$$;

create function ph.screenrec_purge() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_days integer;
  v_max  bigint;
begin
  select coalesce(max(c.keep_days), 30), coalesce(max(c.max_mb), 1024) into v_days, v_max from ph.screen_rec_config c where c.id = 1;
  delete from ph.screen_recs r where r.from_at < now() - make_interval(days => v_days);
  -- المساحة: الأحدث بيفضل لحد الحد، والأقدم منه بيتمسح
  delete from ph.screen_recs r using (
    select x.tab, x.seq from (
      select s.tab, s.seq, sum(octet_length(s.data)) over (order by s.from_at desc, s.tab, s.seq desc) as run from ph.screen_recs s
    ) x where x.run > v_max * 1048576
  ) d where r.tab = d.tab and r.seq = d.seq;
end $$;

create function ph.screenrec_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier', 'delivery']);
  r := jsonb_build_object('on', ph.screenrec_on(), 'days', coalesce((select c.keep_days from ph.screen_rec_config c where c.id = 1), 30));
  if ph.my_role() = 'owner' then
    r := r || jsonb_build_object('mb', (select round(coalesce(sum(octet_length(s.data)), 0) / 1048576.0, 1) from ph.screen_recs s));
  end if;
  return r;
end $$;

-- {"on": true/false, "days": 30}
create function ph.screenrec_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_on   boolean := coalesce((p ->> 'on')::boolean, ph.screenrec_on());
  v_days integer := coalesce((p ->> 'days')::integer, (select c.keep_days from ph.screen_rec_config c where c.id = 1), 30);
begin
  perform ph.require_role(array['owner']);
  if v_days not between 1 and 365 then raise exception 'مدة الحفظ من 1 لـ 365 يوم'; end if;
  insert into ph.screen_rec_config (id, enabled, keep_days) values (1, v_on, v_days)
  on conflict (id) do update set enabled = excluded.enabled, keep_days = excluded.keep_days;
  perform ph.screenrec_purge();
  return ph.screenrec_state();
end $$;

-- {"tab", "seq", "from": ms, "to": ms, "frames", "z", "data": base64}
create function ph.screenrec_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_seq  integer := (p ->> 'seq')::integer;
  v_from timestamptz := to_timestamp((p ->> 'from')::numeric / 1000.0);
  v_to   timestamptz := to_timestamp((p ->> 'to')::numeric / 1000.0);
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier', 'delivery']);
  if not ph.screenrec_on() then return jsonb_build_object('on', false); end if;
  if v_from is null or v_from > now() + interval '1 day' or v_from < now() - interval '1 day' then v_from := now(); end if;
  if v_to is null or v_to < v_from or v_to > v_from + interval '1 day' then v_to := v_from; end if;
  insert into ph.screen_recs (tab, seq, user_id, from_at, to_at, frames, z, data)
  values (p ->> 'tab', v_seq, auth.uid(), v_from, v_to, (p ->> 'frames')::integer, coalesce((p ->> 'z')::boolean, false),
          decode(coalesce(p ->> 'data', ''), 'base64'))
  on conflict (tab, seq) do nothing;
  if v_seq % 15 = 0 then perform ph.screenrec_purge(); end if;
  return jsonb_build_object('on', true);
end $$;

-- {"day": "2026-12-19" (فاضي = النهارده), "user": uuid أو null}. اليوم = يوم الصيدلية (بيبدأ من «ساعة بداية اليوم»)
create function ph.screenrec_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz    text;
  v_start integer;
  v_day   date := nullif(p ->> 'day', '')::date;
  v_user  uuid := nullif(p ->> 'user', '')::uuid;
begin
  perform ph.require_role(array['owner']);
  select s.time_zone, s.day_starts_at into v_tz, v_start from ph.settings s where s.id = 1;
  v_tz := coalesce(v_tz, 'Africa/Cairo');
  v_start := coalesce(v_start, 6);
  v_day := coalesce(v_day, ((now() at time zone v_tz) - make_interval(hours => v_start))::date);
  return jsonb_build_object(
    'day', v_day,
    'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.user_id, 'name', coalesce(st.name, '—')) order by st.name), '[]'::jsonb)
              from (select distinct r.user_id from ph.screen_recs r) u left join ph.staff st on st.user_id = u.user_id),
    'parts', (select coalesce(jsonb_agg(jsonb_build_object('tab', r.tab, 'seq', r.seq, 'user', r.user_id,
                'from', floor(extract(epoch from r.from_at) * 1000)::bigint, 'to', floor(extract(epoch from r.to_at) * 1000)::bigint,
                'frames', r.frames) order by r.from_at, r.tab, r.seq), '[]'::jsonb)
              from ph.screen_recs r
              where r.from_at >= ((v_day::timestamp + make_interval(hours => v_start)) at time zone v_tz)
                and r.from_at < (((v_day + 1)::timestamp + make_interval(hours => v_start)) at time zone v_tz)
                and (v_user is null or r.user_id = v_user)));
end $$;

create function ph.screenrec_get(p_tab text, p_seq integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner']);
  return (select jsonb_build_object('z', r.z, 'data', encode(r.data, 'base64')) from ph.screen_recs r where r.tab = p_tab and r.seq = p_seq);
end $$;

revoke all on function ph.screenrec_on(), ph.screenrec_purge(), ph.screenrec_state(), ph.screenrec_set(jsonb), ph.screenrec_save(jsonb),
  ph.screenrec_list(jsonb), ph.screenrec_get(text, integer) from public, anon, authenticated;
grant execute on function ph.screenrec_state(), ph.screenrec_set(jsonb), ph.screenrec_save(jsonb), ph.screenrec_list(jsonb),
  ph.screenrec_get(text, integer) to authenticated;
