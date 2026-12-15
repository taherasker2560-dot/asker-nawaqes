-- 202612150100_ar_stock_one_time (applied 2026-12-15 on the owner's «١» = test then apply; test stock-one-time.cjs passed)
-- ASKER: Supabase warned 2026-12-13 that asker-nawaqes is running out of its Disk IO budget. About half of all database
-- writes came from one line in ar_stock_sync_delta: every send (~every 10 minutes) rewrote ALL ~5,600 stock rows only to
-- put the run's data time on each row. Now the stock's data time is kept ONCE, in a one-row table (ar_stock_meta).
--   * ar_stock.data_at is renamed data_at_row (kept); public.data_at(ar_stock) is a PostgREST computed field, so the pages
--     (ar/stock.js, ar/tempsale.js, select=…,data_at) get the same text as before;
--   * ar_sync_news reads the stored time in place of min(s.data_at) (one line, part 5);
--   * ar_stock_sync_delta and ar_stock_sync set the one time; a refused send changes nothing.
-- Rollback (in this order): drop function public.data_at(public.ar_stock);
--   alter table public.ar_stock rename column data_at_row to data_at;
--   update public.ar_stock set data_at = (select m.data_at from public.ar_stock_meta m where m.id = 1);
--   re-apply ar_stock_sync from 202611092230_ar_stock.sql and ar_stock_sync_delta from 202611121400_ar_hub_every_10min.sql;
--   swap the one line of ar_sync_news back (part 5 with v_old and v_new swapped); drop table public.ar_stock_meta;

create table if not exists public.ar_stock_meta (
  id int primary key default 1 check (id = 1),
  data_at text,
  at timestamptz not null default now()
);
alter table public.ar_stock_meta enable row level security;
revoke all on public.ar_stock_meta from anon;
grant select on public.ar_stock_meta to authenticated;
drop policy if exists "Owner reads ar stock meta" on public.ar_stock_meta;
create policy "Owner reads ar stock meta" on public.ar_stock_meta for select to authenticated
  using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);
drop policy if exists "Staff select ar_stock_meta" on public.ar_stock_meta;
create policy "Staff select ar_stock_meta" on public.ar_stock_meta for select to authenticated
  using ((select public.ar_staff_can('{stock,tempsale,search,count}'::text[])));

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'ar_stock' and column_name = 'data_at') then
    insert into public.ar_stock_meta (id, data_at, at)
      select 1, max(s.data_at), now() from public.ar_stock s
      on conflict (id) do update set data_at = excluded.data_at, at = excluded.at;
    alter table public.ar_stock rename column data_at to data_at_row;
  end if;
end $$;

create or replace function public.data_at(public.ar_stock)
returns text
language sql
stable
security invoker
set search_path to ''
as $$ select m.data_at from public.ar_stock_meta m where m.id = 1 $$;
revoke all on function public.data_at(public.ar_stock) from public;
grant execute on function public.data_at(public.ar_stock) to authenticated, service_role;

create or replace function public.ar_stock_sync_delta(p_key text, p_rows jsonb, p_gone jsonb, p_data_at text, p_total integer)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_n int; v_g int; v_up int := 0; v_gone int := 0; v_have int; v_status text := 'OK';
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_gone, '[]'::jsonb)) <> 'array' then
    raise exception 'rows and gone must be arrays';
  end if;
  v_n := jsonb_array_length(coalesce(p_rows, '[]'::jsonb));
  v_g := jsonb_array_length(coalesce(p_gone, '[]'::jsonb));
  if v_n > 6000 then raise exception 'batch too big (max 6000)'; end if;
  if v_g > 1000 then raise exception 'too many gone (max 1000)'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_stock_sync'));
  select count(*) into v_have from public.ar_stock;
  if p_total is null or p_total < 1 or (v_have >= 1000 and p_total < 0.3 * v_have) then
    v_status := 'REFUSED_TOO_FEW';
  else
    if v_n > 0 then
      insert into public.ar_stock as t (item_id, name, packs, units, parts, exp_near, other, seen_run, data_at_row, updated_at)
      select (e->>'id')::bigint,
             left(btrim(e->>'name'), 250),
             greatest(0, round(coalesce((e->>'packs')::numeric, 0), 2)),
             greatest(0, round(coalesce((e->>'units')::numeric, 0), 2)),
             case when (e->>'parts') ~ '^[0-9]{1,5}$' and (e->>'parts')::int between 1 and 10000 then (e->>'parts')::int end,
             case when (e->>'exp') ~ '^\d{4}-\d{2}-\d{2}$' then (e->>'exp')::date end,
             case when jsonb_typeof(e->'other') = 'array' and jsonb_array_length(e->'other') <= 10 then e->'other' else '[]'::jsonb end,
             'delta', p_data_at, now()
      from jsonb_array_elements(p_rows) e
      where (e->>'id') ~ '^[0-9]{1,12}$' and char_length(btrim(coalesce(e->>'name', ''))) >= 2
        and (e->>'packs') ~ '^[0-9]+(\.[0-9]+)?$' and (e->>'units') ~ '^[0-9]+(\.[0-9]+)?$'
      on conflict (item_id) do update set
        name = excluded.name, packs = excluded.packs, units = excluded.units, parts = excluded.parts, exp_near = excluded.exp_near,
        other = excluded.other, data_at_row = excluded.data_at_row,
        updated_at = case when (t.name, t.packs, t.units, t.parts, t.exp_near, t.other)
                            is distinct from (excluded.name, excluded.packs, excluded.units, excluded.parts, excluded.exp_near, excluded.other)
                          then now() else t.updated_at end;
      get diagnostics v_up = row_count;
    end if;
    if v_g > 0 then
      delete from public.ar_stock
      where item_id in (select (g #>> '{}')::bigint from jsonb_array_elements(p_gone) g where (g #>> '{}') ~ '^[0-9]{1,12}$');
      get diagnostics v_gone = row_count;
    end if;
    -- was: update public.ar_stock set data_at = p_data_at where data_at is distinct from p_data_at;  (all ~5,600 rows)
    insert into public.ar_stock_meta (id, data_at, at) values (1, p_data_at, now())
      on conflict (id) do update set data_at = excluded.data_at, at = excluded.at
      where public.ar_stock_meta.data_at is distinct from excluded.data_at;
    update public.ar_stock s set arabic_name = i.arabic_name, price = i.price
      from public.ar_store_items i
      where i.id = s.item_id and (s.arabic_name, s.price) is distinct from (i.arabic_name, i.price);
  end if;
  return jsonb_build_object('ok', v_status = 'OK', 'status', v_status, 'batch', v_n, 'upserted', v_up, 'removed', v_gone, 'had', v_have);
end $function$;
revoke all on function public.ar_stock_sync_delta(text, jsonb, jsonb, text, integer) from public;
grant execute on function public.ar_stock_sync_delta(text, jsonb, jsonb, text, integer) to anon, authenticated;

create or replace function public.ar_stock_sync(p_key text, p_rows jsonb, p_run text, p_data_at text default null, p_final boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text; v_n int; v_up int := 0; v_seen int; v_before int; v_gone int := 0; v_status text := 'OK';
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if p_run is null or p_run !~ '^[0-9A-Za-z_-]{6,40}$' then raise exception 'bad run'; end if;
  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' then raise exception 'rows must be an array'; end if;
  v_n := jsonb_array_length(coalesce(p_rows, '[]'::jsonb));
  if v_n > 6000 then raise exception 'batch too big (max 6000)'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_stock_sync'));

  if v_n > 0 then
    insert into public.ar_stock as t (item_id, name, packs, units, parts, exp_near, other, seen_run, data_at_row, updated_at)
    select (e->>'id')::bigint,
           left(btrim(e->>'name'), 250),
           greatest(0, round(coalesce((e->>'packs')::numeric, 0), 2)),
           greatest(0, round(coalesce((e->>'units')::numeric, 0), 2)),
           case when (e->>'parts') ~ '^[0-9]{1,5}$' and (e->>'parts')::int between 1 and 10000 then (e->>'parts')::int end,
           case when (e->>'exp') ~ '^\d{4}-\d{2}-\d{2}$' then (e->>'exp')::date end,
           case when jsonb_typeof(e->'other') = 'array' and jsonb_array_length(e->'other') <= 10 then e->'other' else '[]'::jsonb end,
           p_run, p_data_at, now()
    from jsonb_array_elements(p_rows) e
    where (e->>'id') ~ '^[0-9]{1,12}$' and char_length(btrim(coalesce(e->>'name', ''))) >= 2
      and (e->>'packs') ~ '^[0-9]+(\.[0-9]+)?$' and (e->>'units') ~ '^[0-9]+(\.[0-9]+)?$'
    on conflict (item_id) do update set
      name = excluded.name, packs = excluded.packs, units = excluded.units, parts = excluded.parts, exp_near = excluded.exp_near,
      other = excluded.other, seen_run = excluded.seen_run, data_at_row = excluded.data_at_row,
      updated_at = case when (t.name, t.packs, t.units, t.parts, t.exp_near, t.other)
                          is distinct from (excluded.name, excluded.packs, excluded.units, excluded.parts, excluded.exp_near, excluded.other)
                        then now() else t.updated_at end;
    get diagnostics v_up = row_count;
  end if;

  select count(*) into v_seen from public.ar_stock where seen_run = p_run;
  select count(*) into v_before from public.ar_stock where seen_run is distinct from p_run;
  if p_final then
    if v_seen = 0 or (v_before + v_seen >= 1000 and v_seen < 0.3 * (v_before + v_seen)) then
      v_status := 'REFUSED_TOO_FEW';
    else
      delete from public.ar_stock where seen_run is distinct from p_run;
      get diagnostics v_gone = row_count;
      update public.ar_stock s set arabic_name = i.arabic_name, price = i.price
        from public.ar_store_items i
        where i.id = s.item_id and s.seen_run = p_run and (s.arabic_name, s.price) is distinct from (i.arabic_name, i.price);
      insert into public.ar_stock_meta (id, data_at, at) values (1, p_data_at, now())
        on conflict (id) do update set data_at = excluded.data_at, at = excluded.at;
    end if;
  end if;
  return jsonb_build_object('ok', v_status = 'OK', 'status', v_status, 'batch', v_n, 'upserted', v_up, 'seen_in_run', v_seen, 'removed', v_gone);
end $function$;
revoke all on function public.ar_stock_sync(text, jsonb, text, text, boolean) from public;
grant execute on function public.ar_stock_sync(text, jsonb, text, text, boolean) to anon, authenticated;

do $$
declare
  v_old constant text := 'select min(s.data_at) into v_stock_data from public.ar_stock s;';
  v_new constant text := 'select m.data_at into v_stock_data from public.ar_stock_meta m where m.id = 1;';
  v_def text := pg_get_functiondef('public.ar_sync_news(text, boolean)'::regprocedure);
begin
  if position(v_new in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'ar_sync_news no longer has the stock line; stop and look'; end if;
  execute replace(v_def, v_old, v_new);
end $$;

notify pgrst, 'reload schema';