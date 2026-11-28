-- 202611281950: a return mark keeps the supplier's NAME («رضا عطية», «مخزن الفتح للادوية»), not its short code («SKY», «ELFT»).
-- The owner, 2026-11-28, on the returns list the staff prepare from: «ينفع المرتجعات من غير اسم الشركة؟ الراجل يجي يحضر يقول لي اسم الشركة ايه؟».
-- ar_return_mark (202611191200) took coalesce(short, name); the staff with «returns» cannot read ar_vendors, so the name must be on the mark itself.
-- Rollback: the same function with coalesce(nullif(v.short, ''), v.name) (202611191200_ar_return_marks.sql); the rows' old values were the short codes of ar_vendors.

CREATE OR REPLACE FUNCTION public.ar_return_mark(p_move bigint, p_item bigint, p_x date, p_units numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m record;
  v_units numeric := round(coalesce(p_units, 0), 2);
  v_bought numeric; v_k numeric; v_en text; v_ar text; v_vname text; v_id bigint;
begin
  perform public.ar_return_owner();
  select v.vendor_id, v.code, v.at, v.lines into m from public.ar_vendor_moves v where v.id = p_move and v.kind = 'purchase';
  if not found then return jsonb_build_object('ok', false, 'error', 'move'); end if;
  -- the lot on that invoice (the same item and expiry on two lines adds up)
  select coalesce(sum((abs(coalesce((e->>'p')::numeric, 0)) + abs(coalesce((e->>'b')::numeric, 0))) * greatest(coalesce((e->>'k')::numeric, 1), 1) + abs(coalesce((e->>'u')::numeric, 0))), 0),
         coalesce(max(greatest(coalesce((e->>'k')::numeric, 1), 1)), 1)
    into v_bought, v_k
    from jsonb_array_elements(case when jsonb_typeof(m.lines) = 'array' then m.lines else '[]'::jsonb end) e
   where (e->>'i')::bigint = p_item and nullif(e->>'x', '')::date is not distinct from p_x;
  if v_bought <= 0 then return jsonb_build_object('ok', false, 'error', 'line'); end if;
  if v_units <= 0 or v_units > v_bought then return jsonb_build_object('ok', false, 'error', 'units'); end if;
  select i.name, nullif(i.arabic_name, '') into v_en, v_ar from public.ar_store_items i where i.id = p_item;
  if v_en is null then v_en := '#' || p_item::text; end if;
  select coalesce(nullif(v.name, ''), v.short) into v_vname from public.ar_vendors v where v.id = m.vendor_id;   -- the company's NAME (owner 2026-11-28)
  select r.id into v_id from public.ar_return_marks r
   where r.move_id = p_move and r.item_id = p_item and r.expiry is not distinct from p_x and r.status in ('marked', 'prepared');
  if v_id is not null then
    update public.ar_return_marks set units = v_units, k = v_k::int where id = v_id;
    return jsonb_build_object('ok', true, 'id', v_id, 'dup', true);
  end if;
  insert into public.ar_return_marks (move_id, vendor_id, vendor_name, code, invoiced_at, item_id, item_name, item_ar, expiry, k, units)
  values (p_move, m.vendor_id, v_vname, m.code, m.at, p_item, v_en, v_ar, p_x, v_k::int, v_units)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;

revoke all on function public.ar_return_mark(bigint, bigint, date, numeric) from public;
revoke all on function public.ar_return_mark(bigint, bigint, date, numeric) from anon;
grant execute on function public.ar_return_mark(bigint, bigint, date, numeric) to authenticated;

-- the marks already made (open and closed): the name from the suppliers' table
update public.ar_return_marks m
   set vendor_name = v.name
  from public.ar_vendors v
 where v.id = m.vendor_id and nullif(v.name, '') is not null and m.vendor_name is distinct from v.name;