-- 202612300900_ar_customer_items (applied only with the owner's approval: his «أيوه، ابنيه» of 2026-12-30 on the picture)
-- Owner 2026-12-30: «تعملى تاب فى حساب كل عميل انا او العميل ندوس عليه يظهرلنا بيان بالاصناف اللى مرت عالحساب بالصور متقسمه حسب كل قسم فى الاصناف».
--   1) ar_item_secs: the section of each item as PharmaFly keeps it (Items.form_id → Categories, the sections of the stock count), by the item's PharmaFly
--      name, because a customer's movement carries names only; a renamed card keeps its old name here too, so the old movements still find it. Filled by the laptop (Store\SYNC_ITEM_SECS.ps1) with its own key; nobody reads it directly.
--   2) ar_customer_items: read only. The items that passed through ONE account since p_months ago (null = from the start): how much, how many times, the
--      last time, the money after the bill's discount, returns taken off; or, with p_item, every time that one item was bought or returned.
--      With a link secret: that customer's own rows and nothing else (a secret always wins over an id). Without one: the owner, or staff who see the customers.
create table if not exists public.ar_item_secs (
  item_id bigint not null,
  name text not null,
  sec int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (item_id, name)
);
create index if not exists ar_item_secs_name on public.ar_item_secs (name);
alter table public.ar_item_secs enable row level security;   -- no policy on purpose: only the two functions below touch it
revoke all on public.ar_item_secs from public, anon, authenticated;

-- the laptop sends the items that are new or changed: [{"i": id, "n": name, "s": section}]
create or replace function public.ar_item_secs_sync(p_key text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_up int := 0; v_n int;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  update public.ar_sync_keys set last_used_at = now() where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' then raise exception 'rows must be an array'; end if;
  v_n := jsonb_array_length(coalesce(p_rows, '[]'::jsonb));
  if v_n > 6000 then raise exception 'batch too big (max 6000)'; end if;
  insert into public.ar_item_secs as t (item_id, name, sec)
  select distinct on (1) (e->>'i')::bigint, left(btrim(e->>'n'), 250), (e->>'s')::int
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e
   where (e->>'i') ~ '^[0-9]{1,12}$' and (e->>'s') ~ '^[0-9]{1,6}$' and btrim(coalesce(e->>'n', '')) <> ''
   order by 1
  on conflict (item_id, name) do update set sec = excluded.sec, updated_at = now() where t.sec is distinct from excluded.sec;
  get diagnostics v_up = row_count;
  -- the older names of a card follow it to its section
  update public.ar_item_secs t set sec = n.s, updated_at = now()
    from (select distinct on (1) (e->>'i')::bigint as i, (e->>'s')::int as s from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e
           where (e->>'i') ~ '^[0-9]{1,12}$' and (e->>'s') ~ '^[0-9]{1,6}$' and btrim(coalesce(e->>'n', '')) <> '' order by 1) n
   where t.item_id = n.i and t.sec is distinct from n.s;
  return jsonb_build_object('ok', true, 'sent', v_n, 'changed', v_up, 'rows', (select count(*) from public.ar_item_secs));
end $function$;
revoke all on function public.ar_item_secs_sync(text, jsonb) from public;
grant execute on function public.ar_item_secs_sync(text, jsonb) to anon, authenticated;

create or replace function public.ar_customer_items(p_token text default null, p_customer_id bigint default null, p_months int default 12, p_item text default null)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare v_id bigint; v_from timestamp; v_items jsonb; v_rows jsonb;
begin
  if p_token is not null then
    if p_token !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'link'); end if;
    select r.customer_id into v_id from public.ar_member_resolve(p_token) r;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'link'); end if;
  else
    if (select auth.uid()) is null
       or ((select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid and not (select public.ar_staff_can(array['customers']))) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    v_id := p_customer_id;
  end if;
  if p_months between 1 and 240 then v_from := (now() at time zone 'Africa/Cairo') - make_interval(months => p_months); end if;

  -- one line of a bill: q = packs (a strip is a part of a pack), raw = its price less its own discount; the bill's discount is shared by its lines, so the items add up to the bills
  if p_item is not null then
    with ln0 as (
      select m.id, m.at, m.kind, m.total, btrim(x.n) as n, coalesce(x.p, 0) as p, coalesce(x.u, 0) as u, greatest(coalesce(x.k, 1), 1) as k,
             coalesce(x.s, 0) * (coalesce(x.p, 0) + coalesce(x.u, 0) / greatest(coalesce(x.k, 1), 1)) - coalesce(x.d, 0) as raw
        from public.ar_customer_moves m
       cross join lateral jsonb_to_recordset(case when jsonb_typeof(m.items) = 'array' then m.items else '[]'::jsonb end) as x(n text, p numeric, u numeric, k numeric, s numeric, d numeric)
       where m.customer_id = v_id and m.kind in ('sale', 'return') and (v_from is null or m.at >= v_from)),
    ln as (select ln0.*, sum(ln0.raw) over (partition by ln0.id) as gross from ln0),
    r as (
      select ln.id, ln.at, ln.kind, max(ln.k) as k, sum(ln.p) as p, sum(ln.u) as u,
             round(sum(ln.raw * case when ln.gross <> 0 then ln.total / ln.gross else 1 end), 2) as v
        from ln where ln.n = btrim(p_item) group by ln.id, ln.at, ln.kind order by ln.at desc, ln.id desc limit 200)
    select coalesce(jsonb_agg(jsonb_build_object('at', r.at, 'kind', r.kind, 'p', r.p, 'u', r.u, 'k', r.k, 'v', r.v) order by r.at desc, r.id desc), '[]'::jsonb) into v_rows from r;
    return jsonb_build_object('ok', true, 'rows', v_rows);
  end if;

  with ln0 as (
    select m.id, m.at, m.kind, m.total, btrim(x.n) as n, greatest(coalesce(x.k, 1), 1) as k,
           coalesce(x.p, 0) + coalesce(x.u, 0) / greatest(coalesce(x.k, 1), 1) as q,
           coalesce(x.s, 0) * (coalesce(x.p, 0) + coalesce(x.u, 0) / greatest(coalesce(x.k, 1), 1)) - coalesce(x.d, 0) as raw
      from public.ar_customer_moves m
     cross join lateral jsonb_to_recordset(case when jsonb_typeof(m.items) = 'array' then m.items else '[]'::jsonb end) as x(n text, p numeric, u numeric, k numeric, s numeric, d numeric)
     where m.customer_id = v_id and m.kind in ('sale', 'return') and (v_from is null or m.at >= v_from)),
  ln as (select ln0.*, sum(ln0.raw) over (partition by ln0.id) as gross from ln0),
  it as (
    select ln.n, sum(ln.q) as q, coalesce(sum(-ln.q) filter (where ln.kind = 'return'), 0) as r,
           sum(ln.raw * case when ln.gross <> 0 then ln.total / ln.gross else 1 end) as v,
           count(distinct ln.id) filter (where ln.kind = 'sale') as c,
           coalesce(max(ln.at) filter (where ln.kind = 'sale'), max(ln.at)) as at,
           max(ln.k) as k   -- a card that was split or joined since: the finer count says every quantity
      from ln where ln.n <> '' group by ln.n)
  -- several cards may carry one name (the old «لاغى» ones): the one the store shows, else the newest card
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'n', it.n, 'q', round(it.q, 4), 'k', it.k, 'c', it.c, 'r', nullif(round(it.r, 4), 0), 'v', round(it.v, 2), 'at', it.at,
           'i', coalesce(s.item_id, b.id), 's', s.sec, 'ar', nullif(btrim(b.arabic_name), ''),
           'l', case when b.is_listed and not b.hidden then 1 end,
           'img', case when not e.img_off then e.img end, 'off', case when e.img_off then 1 end)) order by it.c desc, it.at desc, it.n), '[]'::jsonb)
    into v_items
    from it
    left join lateral (
      select z.item_id, z.sec from public.ar_item_secs z left join public.ar_store_items y on y.id = z.item_id
       where z.name = it.n order by coalesce(y.is_listed and not y.hidden, false) desc, z.item_id desc limit 1) s on true
    left join lateral (
      select y.id, y.arabic_name, y.is_listed, y.hidden from public.ar_store_items y where y.id = s.item_id) b on true
    left join public.ar_store_edits e on e.item_id = s.item_id;
  return jsonb_build_object('ok', true, 'items', v_items, 'from', v_from);
end $function$;
revoke all on function public.ar_customer_items(text, bigint, int, text) from public;
grant execute on function public.ar_customer_items(text, bigint, int, text) to anon, authenticated;
