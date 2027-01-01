-- 202701012300_ar_card_edit (owner 2027-01-01 «انا عاوزة يتعلم تعديل اسماء العملا و الموردين و تعديل كروتهم و تعديل اسماء لاصناف و كل اللى ممكن يتعدل فى الاصناف», then «اه» on the drawing):
-- a customer's, a supplier's or an item's card of PharmaFly changed from the system. He sees each field as it is now and as it will be, presses once, and his robot types it on
-- PharmaFly's own card (Hub\purchase_entry\CARD_EDIT.ps1). Nothing here touches PharmaFly.
--   1) ar_card_fields: the cards as PharmaFly has them, sent by the laptop (Store\SYNC_CARD_FIELDS.ps1, only what changed). Every value is a text: numbers without useless zeros, ticks 1,
--      lists one in a line; what is empty or 0 is not there. who = cust | vendor | item, and two lists to choose from: cat (the items' categories), gen (active ingredients).
--      It is the owner's only: phones and discounts are in it. gen = the active ingredients of an item, «<number of the name> <strength>» in a line; comp = what it is made of,
--      «<item> <packs> <units>» in a line, under one of two marks: made (it has a stock of its own) or kit (it has none: they go out with each sale). cost is there only for an item whose
--      cost is typed, disc and extra only where it is worked out from the discount. lock = 1: a supplier whose papers the purchase robot knows by the short name.
--   2) ar_card_request: one more kind of ar_item_ops, «card»: item_id = the card's number, args {who, set: {field: [from, to]}, mode}. The fields, their lengths and what each may hold
--      are written here once. «from» must be what he saw: what the card says now, or what waits on it for the robot (ar_card_waits). A field asked again while it waits takes the new value, and back to what the card says = it does not wait any more; what else waited goes on in the same operation.
--      mode, for the price of an item that has stock: card = this card's price, copy = a new card at the new price and the old one marked «قديم» (his rule: asked, never guessed). It is kept in
--      the operation: a price without it was asked when there was no stock, and the robot looks at the stock again before it types it.
--   3) ar_card_now: a card as it is now: what the robot typed counts until a copy of the pharmacy newer than it came in.
--   4) ar_item_name_moved: a renamed item keeps its Arabic name, its place in the shortages with the quantity he wrote, its orders, its answers and its matches in the suppliers' lists. Also
--      when the rename was typed by hand. Nothing leaves a shortages list by it. A name another card still has (the «قديم» pair) is not taken from that card.
-- Rollback: drop function public.ar_card_request(uuid, text, bigint, jsonb, text); drop function public.ar_card_get(text, bigint); drop function public.ar_card_fields_sync(text, jsonb, jsonb, timestamptz);
--   drop function public.ar_item_name_moved(bigint, text, text); drop function public.ar_card_now(text, bigint); drop function public.ar_card_waits(text, bigint); drop function public.ar_card_value(text, text, text); drop table public.ar_card_fields;
--   ar_item_op_claim as it is in 202612312130; drop table public.ar_card_state; delete from public.ar_item_ops where kind = 'card'; then the two constraints of 202701012000 and 202612312130 again.

create table if not exists public.ar_card_fields (
  who text not null check (who in ('cust', 'vendor', 'item', 'cat', 'gen')),
  id bigint not null,
  f jsonb not null check (jsonb_typeof(f) = 'object'),
  at timestamptz not null default now(),
  primary key (who, id)
);
create table if not exists public.ar_card_state (id int primary key check (id = 1), data_at timestamptz not null, synced_at timestamptz not null default now());
alter table public.ar_card_fields enable row level security;
alter table public.ar_card_state enable row level security;
revoke all on public.ar_card_fields, public.ar_card_state from public, anon, authenticated;
grant select on public.ar_card_fields to authenticated;
drop policy if exists "Owner reads ar card fields" on public.ar_card_fields;
create policy "Owner reads ar card fields" on public.ar_card_fields for select to authenticated using ((select auth.uid()) = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid);

alter table public.ar_item_ops drop constraint if exists ar_item_ops_kind_check;
alter table public.ar_item_ops add constraint ar_item_ops_kind_check check (kind in ('barcode', 'short', 'unshort', 'invqty', 'invdisc', 'invexp', 'unreturn', 'climit', 'card'));
alter table public.ar_item_ops drop constraint if exists ar_item_ops_args_check;
alter table public.ar_item_ops add constraint ar_item_ops_args_check check (jsonb_typeof(args) = 'object' and octet_length(args::text) <= case when kind = 'card' then 8000 else 1000 end);
create index if not exists ar_item_ops_card on public.ar_item_ops (item_id) where kind = 'card';

-- the value of a field as it is kept: null = this field cannot hold it, or there is no such field on this card
create or replace function public.ar_card_value(p_who text, p_field text, p_value text) returns text
language plpgsql immutable set search_path to '' as $function$
declare v text := coalesce(p_value, ''); k text; n int := 0; d int := 0; t text[]; x text;
begin
  -- what each field is: text:<the longest>, num:<digits after the point>, pct, tick, pick, list:<what one may be>
  k := case p_who
    when 'cust' then case p_field when 'name' then 'text:120' when 'disc' then 'pct' when 'before' then 'pct' when 'after' then 'pct' when 'fixed' then 'num:2' when 'max' then 'num:2'
      when 'address' then 'text:200' when 'terms' then 'text:300' when 'sub' then 'tick' when 'varp' then 'tick' when 'tel' then 'tel' end
    when 'vendor' then case p_field when 'name' then 'text:120' when 'short' then 'short' when 'cheque' then 'text:120' when 'bld' then 'text:6' when 'street' then 'text:120'
      when 'area' then 'text:25' when 'floor' then 'text:12' when 'flat' then 'text:12' when 'tel' then 'tel' end
    when 'item' then case when p_field = 'name' then 'text:60' when p_field = 'descr' then 'text:200' when p_field = 'memo' then 'text:300' when p_field in ('price', 'weight') then 'num:2' when p_field = 'cost' then 'num:3'
      when p_field in ('disc', 'extra') then 'pct' when p_field in ('units', 'min', 'max', 'size', 'months') then 'num:0' when p_field in ('cat', 'ven') then 'pick'
      when p_field in ('lab', 'exp', 'vat', 'serv', 'varp', 'arch', 'ban', 'ser', 'guar', 'made', 'kit') then 'tick' when p_field in ('refs', 'gen', 'comp') then p_field end
  end;
  if k is null then return null; end if;
  if k in ('tel', 'refs', 'gen', 'comp') then
    -- once each, sorted letter by letter as the laptop sorts them; a strength without useless zeros
    select array_agg(distinct z.u order by z.u) into t from (select case when k = 'gen' and y.u ~ '^[0-9]+ [0-9]{1,6}(\.[0-9]{1,3})?$' then btrim(split_part(y.u, ' ', 1) || ' ' || coalesce(nullif(trim_scale(split_part(y.u, ' ', 2)::numeric)::text, '0'), ''))
      else y.u end collate "C" as u from (select btrim(regexp_replace(x0, '[ \t\r]+', ' ', 'g')) as u from unnest(string_to_array(v, E'\n')) x0) y where y.u <> '') z;
    if t is null then return ''; end if;
    if array_length(t, 1) > (case when k in ('gen', 'comp') then 9 else 20 end) then return null; end if;
    foreach x in array t loop
      if x !~ (case k when 'tel' then '^[0-9]{3,13}$' when 'refs' then '^[0-9A-Z-]{4,20}$' when 'gen' then '^[1-9][0-9]{0,5}( [0-9]{1,6}(\.[0-9]{1,3})?)?$' else '^[1-9][0-9]{0,8} [0-9]{1,4} [0-9]{1,4}$' end) then return null; end if;
      if k = 'comp' and x ~ ' 0+ 0+$' then return null; end if;
    end loop;
    -- one name, one line
    if k in ('gen', 'comp') and (select count(distinct split_part(u, ' ', 1)) from unnest(t) u) < array_length(t, 1) then return null; end if;
    return array_to_string(t, E'\n');
  end if;
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  if k = 'short' then v := upper(v); return case when v ~ '^[A-Z0-9]{1,5}$' then v end; end if;
  if k like 'text:%' then
    -- only what the two keyboards give: a letter typed wrong in a name is worse than a name refused
    if char_length(v) > substr(k, 6)::int or v ~ '[^A-Za-z0-9ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي .,/\\*()+&%_!:''"=#-]' then return null; end if;
    if p_who = 'item' and p_field = 'name' then v := upper(v); end if;
    return case when p_field = 'name' and char_length(v) < 3 then null else v end;
  end if;
  if v = '' then v := '0'; end if;
  if k = 'tick' then return case v when '1' then '1' when '0' then '' end; end if;
  if k = 'pick' then return case when v ~ '^[1-9][0-9]{0,8}$' then v when v = '0' then '' end; end if;
  if v !~ '^[0-9]{1,8}(\.[0-9]{1,4})?$' then return null; end if;
  if k = 'pct' and v::numeric > 100 then return null; end if;
  if k = 'num:0' and v::numeric <> trunc(v::numeric) or k in ('num:2', 'num:3') and v::numeric <> round(v::numeric, substr(k, 5)::int) then return null; end if;
  if p_who = 'item' and p_field = 'units' and v::numeric not between 1 and 1000 then return null; end if;
  return case when v::numeric = 0 then '' else trim_scale(v::numeric)::text end;
end $function$;
revoke all on function public.ar_card_value(text, text, text) from public, anon, authenticated;

-- a card as it is now: the copy's, and over it, in order, what the robot typed and the copy does not show yet (a field that says something else than «from» was changed by hand since)
create or replace function public.ar_card_now(p_who text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb; r record; e record;
begin
  select c.f into v from public.ar_card_fields c where c.who = p_who and c.id = p_id;
  if v is null then return null; end if;
  for r in select o.args->'set' as s, coalesce(o.args->>'mode', '') = 'copy' as copied from public.ar_item_ops o
            where o.kind = 'card' and o.item_id = p_id and o.args->>'who' = p_who and o.status = 'done' and coalesce(o.result->>'by', '') <> 'hand'
              and o.done_at > coalesce((select s.data_at from public.ar_card_state s where s.id = 1), '-infinity'::timestamptz) - interval '5 minutes'
            order by o.done_at, o.id loop
    -- the new price went to a new card: this one only took the word «قديم» (the robot's Get-OldName)
    if r.copied then v := v || jsonb_build_object('name', regexp_replace(coalesce(v->>'name', ''), '( ?قديم)+$', '') || ' قديم'); continue; end if;
    for e in select j.key as k, j.value->>0 as a, j.value->>1 as b from jsonb_each(r.s) j loop
      if coalesce(v->>e.k, '') = e.a then v := case when e.b = '' then v - e.k else v || jsonb_build_object(e.k, e.b) end; end if;
    end loop;
  end loop;
  return v;
end $function$;
revoke all on function public.ar_card_now(text, bigint) from public, anon, authenticated;

-- what waits for the robot on this card: {field: what it will say}. He sees it in the form and changes it from there, so a second number beside one that waits is both, and another one in its
-- place is that one only. Not a copy at a new price (another card), and not a price that was asked when nothing was on the shelf and now there is: that one is asked again
create or replace function public.ar_card_waits(p_who text, p_id bigint) returns jsonb
language sql stable security definer set search_path to '' as $function$
  select coalesce(jsonb_object_agg(q.key, q.b), '{}'::jsonb) from (
    select distinct on (j.key) j.key, j.value->>1 as b
      from public.ar_item_ops i, jsonb_each(i.args->'set') j
     where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who and i.status in ('pending', 'running') and coalesce(i.args->>'mode', '') <> 'copy'
       and not (j.key = 'price' and not i.args ? 'mode' and exists (select 1 from public.ar_stock s where s.item_id = p_id and (s.packs > 0 or s.units > 0)))
     order by j.key, i.id desc) q;
$function$;
revoke all on function public.ar_card_waits(text, bigint) from public, anon, authenticated;

-- what the form opens with
create or replace function public.ar_card_get(p_who text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb; o jsonb;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then raise exception 'owner only' using errcode = '42501'; end if;
  if p_who is null or p_who not in ('cust', 'vendor', 'item') then return jsonb_build_object('ok', false, 'error', 'card'); end if;
  v := public.ar_card_now(p_who, p_id);
  if v is null then return jsonb_build_object('ok', false, 'error', 'card'); end if;
  select jsonb_agg(jsonb_build_object('id', q.id, 'status', q.status, 'set', q.args->'set', 'mode', q.args->>'mode', 'why', q.why, 'done_at', q.done_at) order by q.id desc) into o
    from (select * from public.ar_item_ops i where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who
             and (i.status in ('pending', 'running', 'failed') or i.status = 'done' and i.done_at > now() - interval '12 hours') order by i.id desc limit 6) q;
  return jsonb_build_object('ok', true, 'f', v, 'w', public.ar_card_waits(p_who, p_id), 'ops', coalesce(o, '[]'::jsonb), 'at', (select s.data_at from public.ar_card_state s where s.id = 1),
    'stock', p_who = 'item' and exists (select 1 from public.ar_stock s where s.item_id = p_id and (s.packs > 0 or s.units > 0)));
end $function$;
revoke all on function public.ar_card_get(text, bigint) from public, anon;
grant execute on function public.ar_card_get(text, bigint) to authenticated;

create or replace function public.ar_card_request(p_client uuid, p_who text, p_id bigint, p_set jsonb, p_mode text default null) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_now jsonb; v_set jsonb := '{}'::jsonb; e record; a text; b text; v_id bigint; v_st text; o record; v_stock boolean := false; v_out jsonb; v_end jsonb; g jsonb; ln text; v_old jsonb; v_mode text; v_ask jsonb := '{}'::jsonb; v_w jsonb; w text; v_there boolean := false; v_done bigint[] := '{}'; v_in bigint[] := '{}';
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then raise exception 'owner only' using errcode = '42501'; end if;
  if p_client is null or p_id is null or p_who is null or p_who not in ('cust', 'vendor', 'item') then return jsonb_build_object('ok', false, 'error', 'card'); end if;
  if p_set is null or jsonb_typeof(p_set) <> 'object' or p_set = '{}'::jsonb then return jsonb_build_object('ok', false, 'error', 'same'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_item_ops'));
  select i.id, i.status into v_id, v_st from public.ar_item_ops i where i.client_id = p_client;
  if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'status', v_st, 'dup', true); end if;
  v_now := public.ar_card_now(p_who, p_id);
  if v_now is null then return jsonb_build_object('ok', false, 'error', 'card'); end if;
  if exists (select 1 from public.ar_item_ops i where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who and i.status = 'running') then return jsonb_build_object('ok', false, 'error', 'running'); end if;
  -- a new card at a new price that stopped may be there and may be not: the robot knows with the next data, when he sends it again. Until then, or until he cancels it, no other price
  if p_set ? 'price' and exists (select 1 from public.ar_item_ops i where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who and i.status = 'failed' and i.args->>'mode' = 'copy') then
    return jsonb_build_object('ok', false, 'error', 'copy_waits');
  end if;
  v_w := public.ar_card_waits(p_who, p_id);
  for e in select j.key as k, j.value as v from jsonb_each(p_set) j loop
    if jsonb_typeof(e.v) <> 'array' or jsonb_array_length(e.v) <> 2 then return jsonb_build_object('ok', false, 'error', 'args'); end if;
    b := public.ar_card_value(p_who, e.k, e.v->>1);
    if b is null then return jsonb_build_object('ok', false, 'error', 'value', 'field', e.k); end if;
    a := coalesce(v_now->>e.k, ''); w := coalesce(v_w->>e.k, a);
    if b = w and (w = a or not (e.k = 'price' and p_mode = 'copy')) then v_there := v_there or w <> a; continue; end if;   -- the card says it, or it waits for the robot already (the same price on a new card is another order)
    -- «from» is what he saw (the card, or what waits on it): compared as it is kept, or as it reads (a name with two spaces in PharmaFly). A list must be the one that waits: a line he did not see is not undone
    if coalesce(e.v->>0, '') <> w and not (coalesce(e.v->>0, '') = a and e.k not in ('tel', 'refs', 'gen', 'comp')) and (public.ar_card_value(p_who, e.k, e.v->>0) is null or public.ar_card_value(p_who, e.k, e.v->>0) is distinct from public.ar_card_value(p_who, e.k, w)) then
      return jsonb_build_object('ok', false, 'error', 'changed', 'field', e.k, 'now', w);
    end if;
    v_ask := v_ask || jsonb_build_object(e.k, jsonb_build_array(a, b));
    if b = a then continue; end if;   -- back to what the card says: what waited of it goes
    if e.k = 'cat' and not exists (select 1 from public.ar_card_fields c where c.who = 'cat' and c.id = nullif(b, '')::bigint)
       or e.k = 'ven' and not exists (select 1 from public.ar_card_fields c where c.who = 'vendor' and c.id = nullif(b, '')::bigint and coalesce(c.f->>'off', '') = '') then
      return jsonb_build_object('ok', false, 'error', 'value', 'field', e.k);
    end if;
    if e.k = 'gen' then
      foreach ln in array string_to_array(b, E'\n') loop
        if not exists (select 1 from public.ar_card_fields c where c.who = 'gen' and c.id = split_part(ln, ' ', 1)::bigint) then return jsonb_build_object('ok', false, 'error', 'value', 'field', 'gen'); end if;
      end loop;
    end if;
    if e.k = 'comp' then
      foreach ln in array string_to_array(b, E'\n') loop
        if ln = any (string_to_array(a, E'\n')) then continue; end if;
        select c.f into g from public.ar_card_fields c where c.who = 'item' and c.id = split_part(ln, ' ', 1)::bigint;
        if g is null or split_part(ln, ' ', 1)::bigint = p_id or coalesce(g->>'off', '') <> '' then return jsonb_build_object('ok', false, 'error', 'value', 'field', 'comp'); end if;
        -- PharmaFly takes no component that has an expiry
        if coalesce(g->>'exp', '') <> '' then return jsonb_build_object('ok', false, 'error', 'comp_exp', 'field', 'comp', 'by', split_part(ln, ' ', 1)::bigint); end if;
      end loop;
    end if;
    -- one name on two cards: the next search would not know which one is meant
    if e.k in ('name', 'short') then
      select c.id into v_id from public.ar_card_fields c where c.who = p_who and c.id <> p_id and coalesce(c.f->>'off', '') = '' and upper(c.f->>e.k) = upper(b) limit 1;
      if v_id is null then   -- or another card is on its way to it, and the copy does not show it yet
        select i.item_id into v_id from public.ar_item_ops i where i.kind = 'card' and i.item_id <> p_id and i.args->>'who' = p_who and upper(i.args->'set'->e.k->>1) = upper(b)
           and (i.status in ('pending', 'running') or i.status = 'done' and i.done_at > coalesce((select s.data_at from public.ar_card_state s where s.id = 1), '-infinity'::timestamptz) - interval '5 minutes') limit 1;
      end if;
      if v_id is not null then return jsonb_build_object('ok', false, 'error', 'taken', 'field', e.k, 'by', v_id); end if;
    end if;
    v_set := v_set || jsonb_build_object(e.k, jsonb_build_array(a, b));
  end loop;
  if v_ask = '{}'::jsonb then
    if not v_there then return jsonb_build_object('ok', false, 'error', 'same'); end if;
    select i.id into v_id from public.ar_item_ops i where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who and i.status = 'pending' and coalesce(i.args->>'mode', '') <> 'copy' order by i.id desc limit 1;
    return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'dup', true);
  end if;
  if coalesce(v_now->>'off', '') <> '' then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  if p_who = 'vendor' and v_set ? 'short' and coalesce(v_now->>'lock', '') <> '' then return jsonb_build_object('ok', false, 'error', 'short_used', 'field', 'short'); end if;
  if p_who = 'item' then
    if v_set ? 'cost' and not v_now ? 'cost' then return jsonb_build_object('ok', false, 'error', 'by_disc', 'field', 'cost'); end if;
    if (v_set ? 'disc' or v_set ? 'extra') and v_now ? 'cost' then return jsonb_build_object('ok', false, 'error', 'by_cost', 'field', 'disc'); end if;
    if v_set->'cost'->>1 = '' then return jsonb_build_object('ok', false, 'error', 'value', 'field', 'cost'); end if;
    v_stock := exists (select 1 from public.ar_stock s where s.item_id = p_id and (s.packs > 0 or s.units > 0));
    -- what is held is counted in the units of the card: other units would make another stock of it
    if v_set ? 'units' and v_stock then return jsonb_build_object('ok', false, 'error', 'units_stock'); end if;
    select v_now || v_w || jsonb_object_agg(j.key, j.value->>1) into v_end from jsonb_each(v_ask) j;   -- the card as it will be
    if v_ask ?| array['made', 'kit', 'comp'] then
      -- its two marks are one choice, and a mark without components (or the other way) is half a card
      if coalesce(v_end->>'made', '') <> '' and coalesce(v_end->>'kit', '') <> '' or (coalesce(v_end->>'made', '') <> '' or coalesce(v_end->>'kit', '') <> '') <> (coalesce(v_end->>'comp', '') <> '') then
        return jsonb_build_object('ok', false, 'error', 'comp_mark', 'field', 'comp');
      end if;
      -- «ليس له رصيد»: not what is on the shelf now
      if v_set->'kit'->>1 = '1' and v_stock then return jsonb_build_object('ok', false, 'error', 'kit_stock', 'field', 'kit'); end if;
    end if;
    if v_set ? 'price' then
      if v_set->'price'->>1 = '' then return jsonb_build_object('ok', false, 'error', 'value', 'field', 'price'); end if;
      if v_stock and coalesce(p_mode, '') not in ('card', 'copy') then return jsonb_build_object('ok', false, 'error', 'price_way'); end if;
      if p_mode = 'copy' and (select count(*) from jsonb_object_keys(v_ask)) > 1 then return jsonb_build_object('ok', false, 'error', 'copy_alone'); end if;
      -- one card has the new price already, or this one is the old of a pair: a second copy would be «… قديم» at the new price
      if p_mode = 'copy' and v_now->>'name' ~ 'قديم\s*$' then return jsonb_build_object('ok', false, 'error', 'copy_old'); end if;
    end if;
    -- a typed cost over the selling price is a slip of the hand in one of the two (PharmaFly only asks, and the robot does not answer that for him)
    if v_ask ?| array['price', 'cost'] and nullif(v_end->>'cost', '')::numeric > nullif(v_end->>'price', '')::numeric then
      return jsonb_build_object('ok', false, 'error', 'cost_over');
    end if;
  end if;
  v_out := jsonb_build_object('who', p_who); v_mode := case when v_set ? 'price' and p_mode in ('card', 'copy') then p_mode end;
  if v_mode is not null then v_out := v_out || jsonb_build_object('mode', v_mode); end if;
  for o in select i.id, i.status, i.args from public.ar_item_ops i where i.kind = 'card' and i.item_id = p_id and i.args->>'who' = p_who and i.status in ('pending', 'failed') order by i.id for update loop
    select coalesce(jsonb_object_agg(j.key, j.value), '{}'::jsonb) into v_old from jsonb_each(o.args->'set') j where not v_ask ? j.key   -- a field asked again takes the newest value
      -- a number that stopped is not in the list he sees: a list without it does not take it back
      or o.status = 'failed' and j.key in ('tel', 'refs') and exists (select 1 from unnest(string_to_array(j.value->>1, E'\n')) x
           where x <> all (string_to_array(j.value->>0, E'\n')) and x <> all (string_to_array(v_ask->j.key->>1, E'\n')));
    -- (its marks and its components are one thing: what stopped of them is not tried again over newer ones)
    if o.status = 'failed' and v_ask ?| array['made', 'kit', 'comp'] then v_old := v_old - array['made', 'kit', 'comp']; end if;
    -- what waited goes on with this one in one operation. Not a copy; not what stopped (he sees why, and it stays his to try again); not a price of when there was no stock, if there is now: the robot asks him
    if o.status = 'pending' and coalesce(o.args->>'mode', '') <> 'copy' and coalesce(v_mode, '') <> 'copy' and (v_old <> '{}'::jsonb or o.args->'set' ?| array['tel', 'refs', 'gen', 'comp']) then v_in := v_in || o.id; end if;   -- something of it goes on, not only newer values in its place
    if o.status = 'pending' and coalesce(o.args->>'mode', '') <> 'copy' and coalesce(v_mode, '') <> 'copy' and not (v_old ? 'price' and not o.args ? 'mode' and v_stock) then
      v_set := v_old || v_set; if v_old ? 'price' and o.args ? 'mode' then v_out := v_out || jsonb_build_object('mode', o.args->>'mode'); end if; v_old := '{}'::jsonb;
    end if;
    if v_old = '{}'::jsonb then update public.ar_item_ops set status = 'cancelled', updated_at = now() where id = o.id; if o.status = 'pending' then v_done := v_done || o.id; end if;
    elsif v_old <> o.args->'set' then
      update public.ar_item_ops set args = case when v_old ? 'price' then args else args - 'mode' end || jsonb_build_object('set', v_old), updated_at = now() where id = o.id;
    end if;
  end loop;
  if v_set = '{}'::jsonb then return jsonb_build_object('ok', true, 'id', v_done[1], 'status', 'cancelled', 'set', v_set); end if;   -- all of it went back to what the card says
  insert into public.ar_item_ops (kind, item_id, item_name, qty, args, client_id)
  values ('card', p_id, left(coalesce(v_now->>'name', ''), 200), 1, v_out || jsonb_build_object('set', v_set), p_client) returning id into v_id;
  update public.ar_item_ops set result = jsonb_build_object('in', v_id) where id = any (v_in) and status = 'cancelled';   -- its screen follows it there
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'set', v_set);
end $function$;
revoke all on function public.ar_card_request(uuid, text, bigint, jsonb, text) from public, anon;
grant execute on function public.ar_card_request(uuid, text, bigint, jsonb, text) to authenticated;

-- the laptop takes one (as in 202612312130): one that it has just put back («pending» again: PharmaFly was busy, or it waits for the pharmacy's next data) lets the others pass
create or replace function public.ar_item_op_claim(p_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_hash text; v_id bigint; v_row jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_item_ops'));
  update public.ar_item_ops set status = 'failed', why = 'عدّى عليها 3 أيام من غير ما تتنفذ. دوس «جرّب تاني» لو لسه عاوزها', updated_at = now()
   where status = 'pending' and created_at < now() - interval '3 days';
  select o.id into v_id from public.ar_item_ops o where o.status in ('running', 'pending') 
   order by (o.status = 'running') desc, (o.updated_at > o.created_at + interval '2 seconds' and o.updated_at > now() - interval '3 minutes'), o.created_at, o.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  select to_jsonb(o) || jsonb_build_object('was', o.status) into v_row from public.ar_item_ops o where o.id = v_id;
  update public.ar_item_ops set status = 'running', updated_at = now() where id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_item_op_claim(text) from public;
grant execute on function public.ar_item_op_claim(text) to anon, authenticated;

-- an item's card took a new name: what our side keeps by the name goes with it
create or replace function public.ar_item_name_moved(p_id bigint, p_old text, p_new text) returns void
language plpgsql security definer set search_path to '' as $function$
declare v_new text := left(btrim(regexp_replace(p_new, '\s+', ' ', 'g')), 250); k_new text; k text; keys text[]; v_still boolean; r record;
begin
  k_new := upper(v_new); k := upper(left(btrim(regexp_replace(p_old, '\s+', ' ', 'g')), 250));
  if char_length(k_new) < 2 or char_length(k) < 2 then return; end if;
  update public.ar_supplier_aliases set pharmafly_name = v_new where item_id = p_id and pharmafly_name <> v_new;
  update public.ar_supplier_items set pharmafly_name = v_new where item_id = p_id and pharmafly_name is distinct from v_new;
  update public.ar_po_items set item_name = v_new where item_id = p_id and status = 'open' and item_name is distinct from v_new;
  update public.ar_waitlist set item_name = v_new where item_id = p_id and status not in ('delivered', 'cancelled') and item_name <> v_new;
  update public.ar_customer_regular set name = v_new where item_id = p_id and name <> v_new;
  update public.ar_photo_wanted set name = v_new where item_id = p_id and name <> v_new;
  if k_new = k then return; end if;
  -- another card has the old name still (the pair of an item whose price went up): it keeps its own, this one only learns the Arabic of it
  v_still := exists (select 1 from public.ar_card_fields c where c.who = 'item' and c.id <> p_id and upper(btrim(regexp_replace(c.f->>'name', '\s+', ' ', 'g'))) = k);
  keys := array[k];
  -- the name as an old report cut it at 25 letters, when it is this item's only
  if char_length(k) > 25 and not exists (select 1 from public.ar_card_fields c where c.who = 'item' and c.id <> p_id and starts_with(upper(btrim(regexp_replace(c.f->>'name', '\s+', ' ', 'g'))), btrim(left(k, 25)))) then
    keys := keys || btrim(left(k, 25));
  end if;
  foreach k in array keys loop
    continue when k = k_new;   -- cut at 25 letters the old name is the new one: its rows are in their place
    if v_still then
      insert into public.ar_names (name_key, english_name, arabic_name, status, created_by, spoken_name)
      select k_new, v_new, n.arabic_name, n.status, n.created_by, n.spoken_name from public.ar_names n where n.name_key = k on conflict (name_key) do nothing;
      continue;
    end if;
    if exists (select 1 from public.ar_names n where n.name_key = k_new) then null;
    else update public.ar_names set name_key = k_new, english_name = v_new where name_key = k; end if;
    select * into r from public.ar_shortages s where s.name_key = k;
    if found then
      if exists (select 1 from public.ar_shortages s where s.name_key = k_new) then
        update public.ar_shortages s set is_active = s.is_active or r.is_active, order_qty = coalesce(s.order_qty, r.order_qty), suggested_qty = coalesce(s.suggested_qty, r.suggested_qty) where s.name_key = k_new;
        update public.ar_shortages s set is_active = false, order_qty = null where s.name_key = k;   -- (the same item: its place is the line above)
      else
        update public.ar_shortages set name_key = k_new, product_name = v_new where name_key = k;
      end if;
    end if;
    delete from public.ar_answers x using public.ar_answers y where x.name_key = k and y.name_key = k_new and y.alias_key = x.alias_key;
    update public.ar_answers set name_key = k_new where name_key = k;
    update public.ar_orders set name_key = k_new, product_name = v_new where name_key = k;
  end loop;
end $function$;
revoke all on function public.ar_item_name_moved(bigint, text, text) from public, anon, authenticated;

-- the laptop sends the cards that are new or changed [{w, i, f}], those that are gone [{w, i}], and when the copy of the pharmacy they were read from was taken
create or replace function public.ar_card_fields_sync(p_key text, p_rows jsonb, p_gone jsonb, p_data_at timestamptz) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_n int; v_up int := 0; v_gone int := 0; v_hand int := 0; r record; v_ren jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  update public.ar_sync_keys set last_used_at = now() where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_gone, '[]'::jsonb)) <> 'array' or p_data_at is null then raise exception 'rows and gone must be arrays, with the time of the copy'; end if;
  v_n := jsonb_array_length(coalesce(p_rows, '[]'::jsonb));
  if v_n > 4000 or jsonb_array_length(coalesce(p_gone, '[]'::jsonb)) > 1000 then raise exception 'batch too big'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_card_fields'));
  -- an older copy never writes over a newer one; a copy from the future (a clock gone wrong) would stop every one after it
  if p_data_at > now() + interval '15 minutes' then raise exception 'the time of the copy is in the future'; end if;
  if p_data_at < (select s.data_at from public.ar_card_state s where s.id = 1) then return jsonb_build_object('ok', true, 'old', true); end if;
  select jsonb_agg(jsonb_build_object('i', c.id, 'a', c.f->>'name', 'b', e->'f'->>'name')) into v_ren
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e join public.ar_card_fields c on c.who = 'item' and c.id = (e->>'i')::bigint
   where e->>'w' = 'item' and c.f->>'name' <> e->'f'->>'name';
  insert into public.ar_card_fields as t (who, id, f)
  select distinct on (1, 2) e->>'w', (e->>'i')::bigint, e->'f' from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e order by 1, 2
  on conflict (who, id) do update set f = excluded.f, at = now() where t.f is distinct from excluded.f;
  get diagnostics v_up = row_count;
  delete from public.ar_card_fields t using jsonb_array_elements(coalesce(p_gone, '[]'::jsonb)) g where t.who = g->>'w' and t.id = (g->>'i')::bigint;
  get diagnostics v_gone = row_count;
  for r in select (x->>'i')::bigint as i, x->>'a' as a, x->>'b' as b from jsonb_array_elements(coalesce(v_ren, '[]'::jsonb)) x loop perform public.ar_item_name_moved(r.i, r.a, r.b); end loop;
  -- typed by hand in PharmaFly after he asked for it: what waits or stopped is done
  update public.ar_item_ops o set status = 'done', why = null, done_at = now(), updated_at = now(), result = jsonb_build_object('by', 'hand')
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e
   where o.kind = 'card' and o.status in ('pending', 'failed') and coalesce(o.args->>'mode', '') <> 'copy' and o.item_id = (e->>'i')::bigint and o.args->>'who' = e->>'w' and p_data_at > o.created_at + interval '1 minute'
     and not exists (select 1 from jsonb_each(o.args->'set') j where coalesce(e->'f'->>j.key, '') <> j.value->>1);
  get diagnostics v_hand = row_count;
  insert into public.ar_card_state as s (id, data_at) values (1, p_data_at) on conflict (id) do update set data_at = excluded.data_at, synced_at = now();
  return jsonb_build_object('ok', true, 'sent', v_n, 'changed', v_up, 'gone', v_gone, 'renamed', coalesce(jsonb_array_length(v_ren), 0), 'by_hand', v_hand);
end $function$;
revoke all on function public.ar_card_fields_sync(text, jsonb, jsonb, timestamptz) from public;
grant execute on function public.ar_card_fields_sync(text, jsonb, jsonb, timestamptz) to anon, authenticated;
