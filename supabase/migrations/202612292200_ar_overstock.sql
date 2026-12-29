-- 202612292200_ar_overstock (applied only with the owner's approval)
-- Owner 2026-12-29: «عايز شاشة جديدة في السيستم اسمها «الأوفر ستوك»، للعرض بس» — what is on the shelf above what sells, at cost, for 1 / 2 / 3 months of
--   stock, and one record a day to see it rise or fall. Nothing here changes stock: it only reads ar_stock, ar_item_sales_monthly and ar_vendor_moves.
--   The rule (his words):
--     balance = packs + units/parts (main store); net sales = sold − returned;
--     monthly rate = the higher of the year's average (last 12 months, this one included; an item first bought inside them is divided by its own months)
--       and the last 3 months' average, rounded to 2 places;
--     over = floor(balance − max(1, ceil(rate × months))); not counted: balance of one pack or less, first bought two months ago or less, price 0;
--     cost = the last purchase line's cost; missing, or more than 10% above the price = price × 0.77.
--     «المخزون كله» = every store (the waiting stores too) at the same cost.
--   Reading every purchase line takes seconds (more than a page request may wait), so each item's last cost and first purchase are kept in
--   ar_item_last_buy, rebuilt by a job every 10 minutes only when a purchase changed. The page's own call then takes the stock and the sales as they are.
-- Rollback: select cron.unschedule(jobid) from cron.job where jobname in ('ar-overstock-buys','ar-overstock-day');
--   drop function public.ar_overstock(); drop function public.ar_overstock_record(); drop function public.ar_overstock_calc();
--   drop function public.ar_last_buy_refresh(); drop table public.ar_overstock_days; drop table public.ar_item_last_buy; drop table public.ar_last_buy_state;

create table if not exists public.ar_item_last_buy (
  item_id bigint primary key,
  cost numeric,
  first_at timestamp not null,
  last_at timestamp not null
);
create table if not exists public.ar_last_buy_state (
  id int primary key default 1 check (id = 1),
  stamp text not null,
  at timestamptz not null default now()
);
create table if not exists public.ar_overstock_days (
  day date primary key,
  at timestamptz not null default now(),
  data_at text,
  total numeric(14, 2) not null,
  v1 numeric(14, 2) not null,
  n1 int not null,
  v2 numeric(14, 2) not null,
  n2 int not null,
  v3 numeric(14, 2) not null,
  n3 int not null
);
-- nobody reads these directly: only the functions below
alter table public.ar_item_last_buy enable row level security;
alter table public.ar_last_buy_state enable row level security;
alter table public.ar_overstock_days enable row level security;
revoke all on public.ar_item_last_buy, public.ar_last_buy_state, public.ar_overstock_days from anon, authenticated;

create or replace function public.ar_last_buy_refresh()
returns boolean
language plpgsql
security definer
set search_path to ''
set work_mem to '64MB'
as $function$
declare
  v_stamp text;
begin
  perform pg_advisory_xact_lock(hashtext('public.ar_last_buy_refresh'));
  select count(*)::text || ' ' || coalesce(max(m.updated_at)::text, '') into v_stamp from public.ar_vendor_moves m where m.kind = 'purchase';
  if v_stamp is not distinct from (select s.stamp from public.ar_last_buy_state s where s.id = 1) then return false; end if;
  with l as (
    select (x->>'i')::bigint as i, case when (x->>'c') ~ '^-?[0-9]{1,12}(\.[0-9]+)?$' then (x->>'c')::numeric end as c, m.at, m.id
      from public.ar_vendor_moves m, jsonb_array_elements(m.lines) as x
     where m.kind = 'purchase' and m.lines is not null and (x->>'i') ~ '^[0-9]{1,9}$'
  ), a as (
    select l.i, (array_agg(l.c order by l.at desc, l.id desc))[1] as c, min(l.at) as first_at, max(l.at) as last_at from l group by l.i
  ), put as (
    insert into public.ar_item_last_buy as t (item_id, cost, first_at, last_at)
    select a.i, a.c, a.first_at, a.last_at from a
    on conflict (item_id) do update set cost = excluded.cost, first_at = excluded.first_at, last_at = excluded.last_at
    where (t.cost, t.first_at, t.last_at) is distinct from (excluded.cost, excluded.first_at, excluded.last_at)
  )
  delete from public.ar_item_last_buy t where not exists (select 1 from a where a.i = t.item_id);
  insert into public.ar_last_buy_state (id, stamp, at) values (1, v_stamp, now())
    on conflict (id) do update set stamp = excluded.stamp, at = excluded.at;
  return true;
end $function$;
revoke all on function public.ar_last_buy_refresh() from public, anon, authenticated;

-- one row for every item of ar_stock, with what is over for 1, 2 and 3 months
create or replace function public.ar_overstock_calc()
returns table (item_id bigint, name text, arabic_name text, balance numeric, total_qty numeric, cost numeric, year_sales numeric, exp_near date, ex1 int, ex2 int, ex3 int)
language sql
stable
security definer
set search_path to ''
as $function$
  with ref as (
    select date_trunc('month', now() at time zone 'Africa/Cairo') as m0,
           ((now() at time zone 'Africa/Cairo')::date - interval '2 months')::timestamp as cut
  ), w as (
    select to_char(ref.m0 - make_interval(months => g), 'YYYY-MM') as k, g from ref, generate_series(0, 11) as g
  ), s as (
    select st.item_id::bigint as item_id, st.name::text as name, st.arabic_name::text as arabic_name, coalesce(st.price, 0) as price, st.exp_near,
           st.packs + st.units / coalesce(st.parts, 1) as balance,
           st.packs + st.units / coalesce(st.parts, 1)
             + coalesce((select sum(coalesce((o->>'packs')::numeric, 0) + coalesce((o->>'units')::numeric, 0) / coalesce(st.parts, 1))
                           from jsonb_array_elements(st.other) as o), 0) as total_qty,
           b.cost as bought_at, b.first_at
      from public.ar_stock st
      left join public.ar_item_last_buy b on b.item_id = st.item_id
  ), f as (
    select s.*,
           case when s.bought_at is null or s.bought_at <= 0 or s.bought_at > s.price * 1.10 then s.price * 0.77 else s.bought_at end as cost,
           case when s.first_at >= ref.m0 - interval '11 months'
                then greatest(((extract(year from ref.m0) - extract(year from s.first_at)) * 12 + extract(month from ref.m0) - extract(month from s.first_at) + 1)::int, 1)
                else 12 end as months,
           (s.price > 0 and s.balance > 1 and (s.first_at is null or s.first_at < ref.cut)) as counted
      from s cross join ref
  ), r as (
    select f.*, v.year_sales, round(greatest(v.year_sales / f.months, v.three / 3, 0), 2) as rate
      from f
      left join public.ar_item_sales_monthly m on m.item_id = f.item_id
     cross join lateral (
       select coalesce(sum(coalesce((m.months->w.k->>0)::numeric, 0) - coalesce((m.months->w.k->>1)::numeric, 0)), 0) as year_sales,
              coalesce(sum(coalesce((m.months->w.k->>0)::numeric, 0) - coalesce((m.months->w.k->>1)::numeric, 0)) filter (where w.g < 3), 0) as three
         from w
     ) v
  )
  select r.item_id, r.name, r.arabic_name, r.balance, r.total_qty, r.cost, r.year_sales, r.exp_near,
         case when r.counted then greatest(floor(r.balance - greatest(ceil(r.rate), 1)), 0)::int else 0 end,
         case when r.counted then greatest(floor(r.balance - greatest(ceil(r.rate * 2), 1)), 0)::int else 0 end,
         case when r.counted then greatest(floor(r.balance - greatest(ceil(r.rate * 3), 1)), 0)::int else 0 end
    from r
$function$;
revoke all on function public.ar_overstock_calc() from public, anon, authenticated;

-- today's figures (Cairo day); a second run of the same day replaces them
create or replace function public.ar_overstock_record()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.ar_overstock_days (day, at, data_at, total, v1, n1, v2, n2, v3, n3)
  select (now() at time zone 'Africa/Cairo')::date, now(), (select m.data_at from public.ar_stock_meta m where m.id = 1),
         round(sum(c.total_qty * c.cost), 2),
         round(coalesce(sum(c.ex1 * c.cost), 0), 2), count(*) filter (where c.ex1 > 0),
         round(coalesce(sum(c.ex2 * c.cost), 0), 2), count(*) filter (where c.ex2 > 0),
         round(coalesce(sum(c.ex3 * c.cost), 0), 2), count(*) filter (where c.ex3 > 0)
    from public.ar_overstock_calc() c
  having count(*) > 0
  on conflict (day) do update set at = excluded.at, data_at = excluded.data_at, total = excluded.total,
    v1 = excluded.v1, n1 = excluded.n1, v2 = excluded.v2, n2 = excluded.n2, v3 = excluded.v3, n3 = excluded.n3;
  return found;
end $function$;
revoke all on function public.ar_overstock_record() from public, anon, authenticated;

-- the page: the owner only
create or replace function public.ar_overstock()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'day', (now() at time zone 'Africa/Cairo')::date,
      'data_at', (select m.data_at from public.ar_stock_meta m where m.id = 1),
      'total', round(coalesce(sum(c.total_qty * c.cost), 0), 2),
      'rows', coalesce(jsonb_agg(jsonb_build_array(c.item_id, c.name, c.arabic_name, round(c.balance, 2), c.year_sales, round(c.cost, 4), c.exp_near, c.ex1, c.ex2, c.ex3))
                         filter (where c.ex1 > 0), '[]'::jsonb),
      'days', coalesce((select jsonb_agg(jsonb_build_array(d.day, d.total, d.v1, d.n1, d.v2, d.n2, d.v3, d.n3) order by d.day)
                          from (select * from public.ar_overstock_days x order by x.day desc limit 120) d), '[]'::jsonb))
      from public.ar_overstock_calc() c);
end $function$;
revoke all on function public.ar_overstock() from public, anon;
grant execute on function public.ar_overstock() to authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('ar-overstock-buys', 'ar-overstock-day');
select cron.schedule('ar-overstock-buys', '*/10 * * * *', $job$ select public.ar_last_buy_refresh(); $job$);
-- 20:50 UTC = 22:50 in Cairo in winter, 23:50 in summer: the day that is ending
select cron.schedule('ar-overstock-day', '50 20 * * *', $job$ select public.ar_last_buy_refresh(); select public.ar_overstock_record(); $job$);

-- the first figures, so the screen and its record start today
select public.ar_last_buy_refresh();
select public.ar_overstock_record();
