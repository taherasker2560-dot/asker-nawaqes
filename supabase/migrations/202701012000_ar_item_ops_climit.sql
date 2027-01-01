-- 202701012000_ar_item_ops_climit (owner 2027-01-01 «أيوه، ابدأ», on changing a customer's credit limit from «اسأل السيستم»; his first words on it 2026-11-22: «وانا هعلمك تعديل
-- الحد … عشان لو انا عدلت الحد اديلك الامر ان انت تخش تعدله»). Until now the new limit only waited in ar_limit_requests and he typed it in PharmaFly himself.
-- One more kind of ar_item_ops (202612312130), carried out by his robot on PharmaFly's own card of the customer, each made only by his press:
--   climit    item_id = the CUSTOMER's number (not an item), args {from, to}: from = the limit he saw, to = the new one, 0 = no limit
-- One waits for a customer: a new number takes the place of the one that waits or that stopped. It closes by itself when PharmaFly's card says it (he typed it by hand).
-- The requests of ar_limit_requests that still wait move here as «stopped»: nothing typed weeks ago is carried out before he presses «جرّب تاني» or «الغيه».
-- The function is the one of 202701010430 with this kind added; nothing else in it changed. Nothing here touches PharmaFly.
-- ar_limit_requests takes nothing any more: a page opened before this change says «ماتحفظش» instead of leaving a request nobody reads.
-- Rollback: drop trigger ar_customers_climit_new on public.ar_customers; drop trigger ar_customers_climit_close on public.ar_customers; drop function public.ar_climit_close();
--   drop function public.ar_climit_now(bigint); grant insert, update on public.ar_limit_requests to authenticated; delete from public.ar_item_ops where kind = 'climit';
--   then run the constraint and ar_item_op_request of 202701010430 again.

alter table public.ar_item_ops drop constraint if exists ar_item_ops_kind_check;
alter table public.ar_item_ops add constraint ar_item_ops_kind_check check (kind in ('barcode', 'short', 'unshort', 'invqty', 'invdisc', 'invexp', 'unreturn', 'climit'));
create index if not exists ar_item_ops_climit on public.ar_item_ops (item_id) where kind = 'climit';

-- a customer's limit as it is now. What the robot typed comes into ar_customers only with a copy of the pharmacy taken after it, so until the customers' sync went through half an hour
-- after it (at night there is none till the morning) the limit it typed is the one that holds; unless the card says a limit that is none of theirs: changed by hand since
create or replace function public.ar_climit_now(p_id bigint) returns numeric
language sql stable security definer set search_path to '' as $function$
  with w as (
    select o.id, o.done_at, (o.args->>'from')::numeric as f, (o.args->>'to')::numeric as t from public.ar_item_ops o
     where o.kind = 'climit' and o.item_id = p_id and o.status = 'done' and coalesce(o.result->>'by', '') <> 'hand'
       and o.done_at > coalesce((select s.synced_at from public.ar_customers_sync_state s where s.id = 1), '-infinity'::timestamptz) - interval '30 minutes')
  select case when exists (select 1 from w where coalesce(c.credit_limit, 0) in (w.f, w.t)) then (select w.t from w order by w.done_at desc, w.id desc limit 1) else coalesce(c.credit_limit, 0) end
    from public.ar_customers c where c.id = p_id;
$function$;
revoke all on function public.ar_climit_now(bigint) from public, anon, authenticated;

create or replace function public.ar_item_op_request(p_client uuid, p_kind text, p_item bigint, p_name text default null, p_qty int default 1, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb); v_id bigint; v_st text; v_move bigint; v_x text; v_lines jsonb; v_total numeric; v_code text; v_vendor bigint; v_n int; v_p numeric; v_odd boolean; v_diff numeric; v_t numeric; v_name text := p_name; v_out jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_client is null or p_item is null or p_item <= 0 then return jsonb_build_object('ok', false, 'error', 'item'); end if;
  if p_kind is null or p_kind not in ('barcode', 'short', 'unshort', 'invqty', 'invdisc', 'invexp', 'unreturn', 'climit') then return jsonb_build_object('ok', false, 'error', 'kind'); end if;
  if jsonb_typeof(a) <> 'object' then return jsonb_build_object('ok', false, 'error', 'args'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_item_ops'));
  -- the same card again: a second press, or its answer was lost
  select o.id, o.status into v_id, v_st from public.ar_item_ops o where o.client_id = p_client;
  if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'status', v_st, 'dup', true); end if;
  v_x := nullif(a->>'x', '');
  if v_x is not null and v_x !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('ok', false, 'error', 'expiry'); end if;
  if v_x is not null then v_out := jsonb_build_object('x', v_x); end if;

  if p_kind = 'barcode' then
    if p_qty is null or p_qty not between 1 and 500 then return jsonb_build_object('ok', false, 'error', 'labels'); end if;
  elsif p_kind = 'unshort' then
    select o.id into v_id from public.ar_item_ops o where o.kind = 'unshort' and o.item_id = p_item and o.status in ('pending', 'running') limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'dup', true); end if;
    v_out := '{}'::jsonb;
  elsif p_kind = 'short' then
    -- the list is his choice on the card: pv = «اظهار بتقرير النواقص اليومية», gs = «اظهار بالنواقص العامة», a number = a supplier's bag
    if coalesce(a->>'to', '') !~ '^(pv|gs|[1-9][0-9]{0,11})$' then return jsonb_build_object('ok', false, 'error', 'to'); end if;
    select o.id, o.args->>'to' into v_id, v_st from public.ar_item_ops o where o.kind = 'short' and o.item_id = p_item and o.status in ('pending', 'running') limit 1;
    if v_id is not null and v_st = a->>'to' then return jsonb_build_object('ok', true, 'id', v_id, 'dup', true); end if;
    if v_id is not null then return jsonb_build_object('ok', false, 'error', 'open'); end if;
    v_out := jsonb_build_object('to', a->>'to');
  elsif p_kind = 'climit' then
    -- p_item is the CUSTOMER's number here. The limit he saw (from) must still be the one on the card; the name is the system's own
    select c.name, public.ar_climit_now(c.id) into v_name, v_total from public.ar_customers c where c.id = p_item and coalesce(c.kind, 'credit') = 'credit';
    if not found then return jsonb_build_object('ok', false, 'error', 'customer'); end if;
    if coalesce(a->>'to', '') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' or (a->>'to')::numeric > 100000000 then return jsonb_build_object('ok', false, 'error', 'limit'); end if;
    if coalesce(a->>'from', '') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' or (a->>'from')::numeric <> v_total then return jsonb_build_object('ok', false, 'error', 'limit_changed'); end if;
    if (a->>'to')::numeric = v_total then return jsonb_build_object('ok', false, 'error', 'limit_same'); end if;
    if exists (select 1 from public.ar_item_ops o where o.kind = 'climit' and o.item_id = p_item and o.status = 'running') then return jsonb_build_object('ok', false, 'error', 'limit_running'); end if;
    select o.id into v_id from public.ar_item_ops o where o.kind = 'climit' and o.item_id = p_item and o.status = 'pending' and (o.args->>'to')::numeric = (a->>'to')::numeric limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'dup', true); end if;
    -- he changed his mind: the new number takes the place of the one that waits, or that stopped
    update public.ar_item_ops set status = 'cancelled', updated_at = now() where kind = 'climit' and item_id = p_item and status in ('pending', 'failed');
    v_out := jsonb_build_object('from', v_total, 'to', (a->>'to')::numeric);
  else
    -- a line of a saved purchase invoice: read here, as the system has it. A number that is not the one the card showed is refused
    if coalesce(a->>'move', '') !~ '^[0-9]{1,15}$' then return jsonb_build_object('ok', false, 'error', 'move'); end if;
    v_move := (a->>'move')::bigint;
    select v.lines, v.total, v.code, v.vendor_id into v_lines, v_total, v_code, v_vendor from public.ar_vendor_moves v where v.id = v_move and v.kind = 'purchase';
    if not found then return jsonb_build_object('ok', false, 'error', 'move'); end if;
    if exists (select 1 from public.ar_item_ops o where o.kind in ('invqty', 'invdisc', 'invexp', 'unreturn') and o.status in ('pending', 'running') and o.args->>'move' = v_move::text) then
      return jsonb_build_object('ok', false, 'error', 'open');
    end if;
    select count(*), max(coalesce((e->>'p')::numeric, 0)), bool_or(coalesce((e->>'b')::numeric, 0) <> 0 or coalesce((e->>'u')::numeric, 0) <> 0), max(coalesce((e->>'c')::numeric, 0)), max((e->>'t')::numeric)
      into v_n, v_p, v_odd, v_diff, v_t
      from jsonb_array_elements(case when jsonb_typeof(v_lines) = 'array' then v_lines else '[]'::jsonb end) e
     where (e->>'i')::bigint = p_item and (v_x is null or left(coalesce(e->>'x', ''), 7) = v_x);
    if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'line'); end if;
    if v_n > 1 then return jsonb_build_object('ok', false, 'error', 'two_lines'); end if;
    v_out := v_out || jsonb_build_object('move', v_move);
    if p_kind = 'invqty' then
      if coalesce(a->>'from', '') !~ '^[0-9]{1,5}(\.[0-9]{1,3})?$' or coalesce(a->>'to', '') !~ '^[0-9]{1,4}$' or (a->>'to')::int < 1 then return jsonb_build_object('ok', false, 'error', 'qty'); end if;
      if v_odd then return jsonb_build_object('ok', false, 'error', 'bonus'); end if;
      if (a->>'from')::numeric <> v_p then return jsonb_build_object('ok', false, 'error', 'changed'); end if;
      if (a->>'to')::numeric = v_p then return jsonb_build_object('ok', false, 'error', 'same'); end if;
      -- the invoice's new total is worked out on the laptop from PharmaFly's own discount; this one is only what he was shown
      v_out := v_out || jsonb_build_object('from', v_p, 'to', (a->>'to')::int, 'total_from', v_total, 'total_to', round(v_total + ((a->>'to')::numeric - v_p) * v_diff, 2));
    elsif p_kind = 'invdisc' then
      if coalesce(a->>'from', '') !~ '^-?[0-9]{1,4}(\.[0-9]{1,4})?$' or coalesce(a->>'to', '') !~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' or (a->>'to')::numeric > 100 then return jsonb_build_object('ok', false, 'error', 'disc'); end if;
      if v_odd then return jsonb_build_object('ok', false, 'error', 'bonus'); end if;
      if v_t is null or abs((a->>'from')::numeric - v_t) > 0.005 then return jsonb_build_object('ok', false, 'error', 'changed'); end if;
      if (a->>'to')::numeric = v_t then return jsonb_build_object('ok', false, 'error', 'same'); end if;
      v_out := v_out || jsonb_build_object('from', v_t, 'to', (a->>'to')::numeric, 'total_from', v_total);
    elsif p_kind = 'invexp' then
      if v_x is null then return jsonb_build_object('ok', false, 'error', 'noexp'); end if;
      if coalesce(a->>'to', '') !~ '^20[2-4][0-9]-(0[1-9]|1[0-2])$' then return jsonb_build_object('ok', false, 'error', 'expiry'); end if;
      if v_odd then return jsonb_build_object('ok', false, 'error', 'bonus'); end if;
      if a->>'to' = v_x then return jsonb_build_object('ok', false, 'error', 'same'); end if;
      if exists (select 1 from public.ar_return_marks m where m.move_id = v_move and m.item_id = p_item and m.status in ('marked', 'prepared') and to_char(m.expiry, 'YYYY-MM') = v_x) then
        return jsonb_build_object('ok', false, 'error', 'marked');
      end if;
      v_out := v_out || jsonb_build_object('to', a->>'to');
    else
      -- the return PharmaFly made of this line: «~<the invoice's number>» from the same supplier, with the item on it
      select sum(coalesce((e->>'p')::numeric, 0) * greatest(coalesce((e->>'k')::numeric, 1), 1) + coalesce((e->>'u')::numeric, 0)) into v_diff
        from public.ar_vendor_moves r, jsonb_array_elements(case when jsonb_typeof(r.lines) = 'array' then r.lines else '[]'::jsonb end) e
       where r.kind = 'return' and r.vendor_id = v_vendor and r.code = '~' || v_code and (e->>'i')::bigint = p_item and (v_x is null or left(coalesce(e->>'x', ''), 7) = v_x);
      if coalesce(v_diff, 0) <= 0 then return jsonb_build_object('ok', false, 'error', 'no_return'); end if;
      v_out := v_out || jsonb_build_object('units', v_diff);
    end if;
  end if;

  insert into public.ar_item_ops (kind, item_id, item_name, qty, args, client_id)
  values (p_kind, p_item, nullif(left(btrim(coalesce(v_name, '')), 200), ''), case when p_kind = 'barcode' then p_qty else 1 end, v_out, p_client)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'args', v_out);
end $function$;
revoke all on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) from public, anon;
grant execute on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) to authenticated;

-- PharmaFly's card says the new limit (the laptop's customers sync): typed by hand, so what waits or stopped is done. Not within half an hour of the robot's own change: an older
-- copy of the pharmacy may still come in and say the limit of before it
create or replace function public.ar_climit_close() returns trigger
language plpgsql security definer set search_path to '' as $function$
begin
  update public.ar_item_ops o set status = 'done', why = null, done_at = now(), updated_at = now(), result = jsonb_build_object('by', 'hand')
   where o.kind = 'climit' and o.item_id = new.id and o.status in ('pending', 'failed') and (o.args->>'to')::numeric = coalesce(new.credit_limit, 0)
     and not exists (select 1 from public.ar_item_ops d where d.kind = 'climit' and d.item_id = new.id and d.status = 'done' and coalesce(d.result->>'by', '') <> 'hand'
        and d.done_at > now() - interval '30 minutes');
  return new;
end $function$;
revoke all on function public.ar_climit_close() from public, anon, authenticated;
drop trigger if exists ar_customers_climit_close on public.ar_customers;
create trigger ar_customers_climit_close after update of credit_limit on public.ar_customers
  for each row when (old.credit_limit is distinct from new.credit_limit) execute function public.ar_climit_close();   -- (a sync that only moves the balance says nothing about the limit)
drop trigger if exists ar_customers_climit_new on public.ar_customers;
create trigger ar_customers_climit_new after insert on public.ar_customers
  for each row execute function public.ar_climit_close();

revoke insert, update on public.ar_limit_requests from authenticated;
-- the old requests that still wait
with old as (
  update public.ar_limit_requests set status = 'cancelled' where status = 'pending' returning customer_id, old_limit, new_limit, requested_at
)
insert into public.ar_item_ops (kind, item_id, item_name, qty, args, status, why, created_at)
select 'climit', r.customer_id, left(c.name, 200), 1, jsonb_build_object('from', coalesce(c.credit_limit, 0), 'to', r.new_limit), 'failed', 'طلب قديم من قبل ما الروبوت يتعلّمها. دوس «جرّب تاني» لو لسه عاوزه', r.requested_at
  from old r join public.ar_customers c on c.id = r.customer_id
 where r.new_limit <> coalesce(c.credit_limit, 0)
   and not exists (select 1 from public.ar_item_ops o where o.kind = 'climit' and o.item_id = r.customer_id and o.status in ('pending', 'running', 'failed'));
