-- 202701010430_ar_item_ops_fix_line (owner 2027-01-01 «أيوه، ابنيه», on the cards he was shown): a line of a SAVED purchase invoice whose discount or expiry was typed wrong.
-- Two more kinds of ar_item_ops (202612312130), corrected from inside the invoice by the robot, like the quantity (invqty); each is made only by his press on its card:
--   invdisc   the line's discount:  args {move, x, from, to, total_from}   (from = as the system has it, two decimals; the laptop compares it with PharmaFly's own and works out the new total)
--   invexp    the line's expiry:    args {move, x, to}                     (x = the one on the invoice now, 'YYYY-MM')
-- One correction of an invoice at a time, as before. A line he marked as a return that the robot has not entered yet keeps its expiry: the mark is found by it.
-- The function is the one of 202701010300 with these kinds added; nothing else in it changed. Nothing here touches PharmaFly.
-- Rollback: delete from public.ar_item_ops where kind in ('invdisc', 'invexp'); then run the constraint and ar_item_op_request of 202701010300 again.

alter table public.ar_item_ops drop constraint if exists ar_item_ops_kind_check;
alter table public.ar_item_ops add constraint ar_item_ops_kind_check check (kind in ('barcode', 'short', 'unshort', 'invqty', 'invdisc', 'invexp', 'unreturn'));

create or replace function public.ar_item_op_request(p_client uuid, p_kind text, p_item bigint, p_name text default null, p_qty int default 1, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb); v_id bigint; v_st text; v_move bigint; v_x text; v_lines jsonb; v_total numeric; v_code text; v_vendor bigint; v_n int; v_p numeric; v_odd boolean; v_diff numeric; v_t numeric; v_out jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is distinct from 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c'::uuid then
    raise exception 'owner only' using errcode = '42501';
  end if;
  if p_client is null or p_item is null or p_item <= 0 then return jsonb_build_object('ok', false, 'error', 'item'); end if;
  if p_kind is null or p_kind not in ('barcode', 'short', 'unshort', 'invqty', 'invdisc', 'invexp', 'unreturn') then return jsonb_build_object('ok', false, 'error', 'kind'); end if;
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
  values (p_kind, p_item, nullif(left(btrim(coalesce(p_name, '')), 200), ''), case when p_kind = 'barcode' then p_qty else 1 end, v_out, p_client)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'status', 'pending', 'args', v_out);
end $function$;
revoke all on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) from public, anon;
grant execute on function public.ar_item_op_request(uuid, text, bigint, text, int, jsonb) to authenticated;
