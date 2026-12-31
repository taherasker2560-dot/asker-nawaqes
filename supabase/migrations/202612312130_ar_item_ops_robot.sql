-- 202612312130_ar_item_ops_robot (owner 2026-12-31, on the five things «اسأل السيستم» could not do: «أيوه، ابنيهم»; the plan and the picture he approved)
-- ar_item_ops (202611202100) only RECORDED a barcode print. From now on HIS robot on the laptop carries the operations of this table out on PharmaFly's own screens,
-- and four kinds wait in it. Each row is made by HIS press on a card (or on the item's own page):
--   barcode   print qty stickers of the item. args.x = the expiry on the sticker («YYYY-MM»); not there = the robot takes the only one in stock, or stops
--   unshort   take the item off the shortages (its three marks on the item's card). Only his press makes one: nothing takes an item off by itself
--   invqty    correct the quantity of ONE line of a SAVED purchase invoice, from inside the invoice: args {move, x, from, to, total_from, total_to}
--   unreturn  take the return mark off a line of a saved purchase invoice: args {move, x, units}
-- status: pending (waits for the laptop), running, done, failed (why = the reason; only HIS «جرّب تاني» sends it again), cancelled.
-- client_id = the card's own id: the same card sent twice is one operation.
-- Who writes: he (ar_item_op_request / ar_item_op_act, and the insert the item's page already does). The laptop's key can only take one and report on it: it never
-- makes one and never changes what is asked. Nothing here touches PharmaFly.
-- Rollback: drop function public.ar_item_op_report(text, bigint, text, text, jsonb); drop function public.ar_item_op_claim(text);
--   drop function public.ar_item_op_act(bigint, text); drop function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb);
--   delete from public.ar_item_ops where kind <> 'barcode'; alter table public.ar_item_ops drop constraint ar_item_ops_kind_check;
--   alter table public.ar_item_ops add constraint ar_item_ops_kind_check check (kind in ('barcode'));
--   alter table public.ar_item_ops drop column args, drop column why, drop column client_id;

alter table public.ar_item_ops add column if not exists args jsonb not null default '{}'::jsonb;
alter table public.ar_item_ops add column if not exists why text;
alter table public.ar_item_ops add column if not exists client_id uuid;
alter table public.ar_item_ops drop constraint if exists ar_item_ops_kind_check;
alter table public.ar_item_ops add constraint ar_item_ops_kind_check check (kind in ('barcode', 'unshort', 'invqty', 'unreturn'));
alter table public.ar_item_ops drop constraint if exists ar_item_ops_args_check;
alter table public.ar_item_ops add constraint ar_item_ops_args_check check (jsonb_typeof(args) = 'object' and octet_length(args::text) <= 1000);
alter table public.ar_item_ops drop constraint if exists ar_item_ops_why_check;
alter table public.ar_item_ops add constraint ar_item_ops_why_check check (why is null or char_length(why) <= 300);
create unique index if not exists ar_item_ops_client on public.ar_item_ops (client_id) where client_id is not null;

-- ---------- his press ----------
create or replace function public.ar_item_op_request(p_client uuid, p_kind text, p_item bigint, p_name text default null, p_qty int default 1, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb); v_id bigint; v_st text; v_move bigint; v_x text; v_lines jsonb; v_total numeric; v_code text; v_vendor bigint; v_n int; v_p numeric; v_odd boolean; v_diff numeric; v_out jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_client is null or p_item is null or p_item <= 0 then return jsonb_build_object('ok', false, 'error', 'item'); end if;
  if p_kind is null or p_kind not in ('barcode', 'unshort', 'invqty', 'unreturn') then return jsonb_build_object('ok', false, 'error', 'kind'); end if;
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
  else
    -- a line of a saved purchase invoice: read here, as the system has it. A number that is not the one the card showed is refused
    if coalesce(a->>'move', '') !~ '^[0-9]{1,15}$' then return jsonb_build_object('ok', false, 'error', 'move'); end if;
    v_move := (a->>'move')::bigint;
    select v.lines, v.total, v.code, v.vendor_id into v_lines, v_total, v_code, v_vendor from public.ar_vendor_moves v where v.id = v_move and v.kind = 'purchase';
    if not found then return jsonb_build_object('ok', false, 'error', 'move'); end if;
    if exists (select 1 from public.ar_item_ops o where o.kind in ('invqty', 'unreturn') and o.status in ('pending', 'running') and o.args->>'move' = v_move::text) then
      return jsonb_build_object('ok', false, 'error', 'open');
    end if;
    select count(*), max(coalesce((e->>'p')::numeric, 0)), bool_or(coalesce((e->>'b')::numeric, 0) <> 0 or coalesce((e->>'u')::numeric, 0) <> 0), max(coalesce((e->>'c')::numeric, 0))
      into v_n, v_p, v_odd, v_diff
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
  values (p_kind, p_item, nullif(left(btrim(coalesce(p_name, '')), 200), ''), case when p_kind = 'barcode' then p_qty else 1 end, v_out, p_client)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'args', v_out);
end $function$;
revoke all on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) from public, anon;
grant execute on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) to authenticated;

-- cancel: while the laptop has not taken it, or after it stopped. retry: after it stopped
create or replace function public.ar_item_op_act(p_id bigint, p_action text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_st text;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('cancel', 'retry') then return jsonb_build_object('ok', false, 'error', 'action'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_item_ops'));
  select o.status into v_st from public.ar_item_ops o where o.id = p_id for update;
  if v_st is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if v_st = 'running' then return jsonb_build_object('ok', false, 'error', 'running'); end if;
  if v_st = 'done' then return jsonb_build_object('ok', false, 'error', 'entered'); end if;
  if v_st = 'cancelled' then return jsonb_build_object('ok', p_action = 'cancel', 'error', case when p_action = 'cancel' then null else 'closed' end, 'status', v_st); end if;
  if p_action = 'retry' and v_st <> 'failed' then return jsonb_build_object('ok', true, 'status', v_st); end if;
  update public.ar_item_ops set status = case when p_action = 'cancel' then 'cancelled' else 'pending' end, why = null, created_at = case when p_action = 'retry' then now() else created_at end, updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'status', case when p_action = 'cancel' then 'cancelled' else 'pending' end);
end $function$;
revoke all on function public.ar_item_op_act(bigint, text) from public, anon;
grant execute on function public.ar_item_op_act(bigint, text) to authenticated;

-- ---------- the laptop: take one, report on it (with the laptop key) ----------
-- one at a time: a «running» one first (a run that ended half way is looked at again), then the oldest. One that waited three days is not carried out by surprise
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
  select o.id into v_id from public.ar_item_ops o where o.status in ('running', 'pending') order by (o.status = 'running') desc, o.created_at, o.id limit 1;
  if v_id is null then return jsonb_build_object('ok', true, 'row', null); end if;
  select to_jsonb(o) || jsonb_build_object('was', o.status) into v_row from public.ar_item_ops o where o.id = v_id;
  update public.ar_item_ops set status = 'running', updated_at = now() where id = v_id;
  return jsonb_build_object('ok', true, 'row', v_row);
end $function$;
revoke all on function public.ar_item_op_claim(text) from public;
grant execute on function public.ar_item_op_claim(text) to anon, authenticated;

-- done = carried out in PharmaFly; failed = the reason goes on his card; pending = PharmaFly was busy before anything was typed: it waits its turn again
create or replace function public.ar_item_op_report(p_key text, p_id bigint, p_status text, p_why text default null, p_result jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare v_hash text; v_st text; v_kind text; v_item bigint; v_args jsonb;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'bad key' using errcode = '28000'; end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  update public.ar_sync_keys set last_used_at = now() where key_hash = v_hash;
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  if p_status is null or p_status not in ('done', 'failed', 'pending') then return jsonb_build_object('ok', false, 'error', 'status'); end if;
  if p_result is not null and (jsonb_typeof(p_result) <> 'object' or octet_length(p_result::text) > 2000) then return jsonb_build_object('ok', false, 'error', 'result'); end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_item_ops'));
  select o.status, o.kind, o.item_id, o.args into v_st, v_kind, v_item, v_args from public.ar_item_ops o where o.id = p_id for update;
  if v_st is null then return jsonb_build_object('ok', false, 'error', 'no_request'); end if;
  if v_st <> 'running' and not (v_st = 'failed' and p_status = 'done') then return jsonb_build_object('ok', false, 'error', 'closed', 'status', v_st); end if;
  update public.ar_item_ops set status = p_status, why = case when p_status = 'failed' then nullif(left(btrim(coalesce(p_why, '')), 300), '') end,
         result = coalesce(p_result, result), done_at = case when p_status = 'done' then now() end, updated_at = now() where id = p_id;
  -- the return is off the invoice: his «↩️» on that line, if it was one, is not «returned» any more
  if p_status = 'done' and v_kind = 'unreturn' then
    update public.ar_return_marks set status = 'cancelled', cancelled_at = now()
     where move_id = (v_args->>'move')::bigint and item_id = v_item and status = 'returned' and (v_args->>'x' is null or to_char(expiry, 'YYYY-MM') = v_args->>'x');
  end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $function$;
revoke all on function public.ar_item_op_report(text, bigint, text, text, jsonb) from public;
grant execute on function public.ar_item_op_report(text, bigint, text, text, jsonb) to anon, authenticated;
