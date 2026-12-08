-- 202612091200_agza_sale_subs — أجزا (2026-12-09): «بدايل الصنف» جوه شاشة البيع (Alt+B)، من «بدائل الأصناف» (ph.item_sci، الاسم العلمى).
--   البديل = صنف تاني شغال عليه رصيد، أسماؤه العلمية هي هي (نفس المجموعة بالظبط). «متأكد» = التركيز كمان هو هو؛ غير كده «اتأكد».
--   القرار للصيدلي: الشاشة بتعرض بس، والدوسة بتنزّل البديل مكان السطر.
-- الرجوع: drop function ph.pos_subs(bigint);

create function ph.pos_subs(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select x.sci_id, x.concentration from ph.item_sci x where x.item_id = p_item
  ), cand as (
    select x.item_id,
           count(*) as n,
           bool_and(m.sci_id is not null) as all_mine,
           bool_and(m.sci_id is not null and m.concentration is not distinct from x.concentration) as same_conc
    from ph.item_sci x
    left join mine m on m.sci_id = x.sci_id
    where x.item_id <> p_item and x.item_id in (select y.item_id from ph.item_sci y where y.sci_id in (select sci_id from mine))
    group by x.item_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price,
                            'pack_parts', i.pack_parts, 'onhand', o.units, 'sure', c.same_conc)
                            order by c.same_conc desc, o.units desc, i.id), '[]'::jsonb)
  from cand c
  join ph.items i on i.id = c.item_id and i.active
  join ph.v_onhand o on o.item_id = i.id and o.units > 0
  where c.all_mine and c.n = (select count(*) from mine)
    and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
revoke all on function ph.pos_subs(bigint) from public, anon;
grant execute on function ph.pos_subs(bigint) to authenticated;
