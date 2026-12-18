-- 202612182200_agza_transfer_dead_items — أجزا (2026-12-18): زرار «رواكد» في «تحويل بضائع من مخزن الى آخر» زي فارما فلاي.
--   فارما فلاي: «هل تريد بحث الأصناف التى لا يجب طلبها مرة اخرى لأنها من الرواكد؟»، وبيجمع لكل صنف الكمية المباعة في آخر 18 شهر، والشيل من
--   النواقص: ReorderVisible=0, ReOrderDifficult=0, ReorderStatus=Null, VendorIDBag=Null, ReOrderDateRank=دلوقتي.
--   الحد اللي بيخلي الصنف «راكد» جوه البرنامج نفسه ومش معروف، فمفيش حاجة بتتشال لوحدها: الشاشة بتعرض المباع وآخر بيع لأصناف التحويل،
--   والمالك بيعلّم، وبعد «نعم» المعلّم بس بيتشال. المباع = سطور البيع المرحّلة في آخر 18 شهر (المرتجع مابيتخصمش: صنف اتباع ورجع
--   مايتحسبش «ما اتباعش»)، و«آخر بيع» من كل التاريخ. الشيل نفس تحديث «التحويل للهالك» (202612122400)، وللمالك بس زي ph.shortage_remove.
-- الرجوع: drop function ph.dead_items_check(jsonb), ph.dead_items_remove(jsonb), ph.dead_items_ids(jsonb);

-- {"ids": [5, 9, …]} ← أرقام أصناف من غير تكرار. التحويل ممكن يبقى «كل محتويات المخزن»، فالحد أوسع من حد تقرير النواقص
create function ph.dead_items_ids(p jsonb) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare v bigint[];
begin
  if jsonb_typeof(p -> 'ids') is distinct from 'array' or jsonb_array_length(p -> 'ids') = 0 then raise exception 'علّم صنف واحد على الأقل'; end if;
  if jsonb_array_length(p -> 'ids') > 20000 then raise exception 'أصناف كتير في مرة واحدة (20000 بالكتير)'; end if;
  select array_agg(distinct x::bigint) into v from jsonb_array_elements_text(p -> 'ids') x;
  return v;
end $$;
revoke all on function ph.dead_items_ids(jsonb) from public, anon, authenticated;

-- ← {"since": "من يوم", "rows": [{item_id, parts, sold (بالوحدات), last_sale, listed (لسه في النواقص)}]}
create function ph.dead_items_check(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids   bigint[];
  v_since date := (ph.business_day() - interval '18 months')::date;
begin
  if not ph.has_role(array['owner']) then
    raise exception '«رواكد» للمالك بس' using errcode = '42501';
  end if;
  v_ids := ph.dead_items_ids(p);
  return jsonb_build_object('since', v_since, 'rows', coalesce((
    with sold as (
      select l.item_id, sum(l.qty_units) filter (where s.business_day >= v_since) as units, max(s.business_day) as last_day
      from ph.sale_lines l join ph.sales s on s.id = l.sale_id
      where l.item_id = any (v_ids) and s.status = 'posted'
      group by l.item_id
    )
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'parts', i.pack_parts, 'sold', coalesce(x.units, 0), 'last_sale', x.last_day,
                                        'listed', i.reorder_visible or i.reorder_general or i.bag_id is not null) order by i.id)
    from ph.items i left join sold x on x.item_id = i.id
    where i.id = any (v_ids)), '[]'::jsonb));
end $$;
revoke all on function ph.dead_items_check(jsonb) from public, anon;
grant execute on function ph.dead_items_check(jsonb) to authenticated;

-- الأصناف المعلّمة بس: من «نواقص كل الشركات» و«النواقص العامة» والشنطة، وملاحظة الطلب بتتمسح. n = اللي كان فعلا عليه حاجة واتشالت
create function ph.dead_items_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ids bigint[];
  v_n   integer;
begin
  if not ph.has_role(array['owner']) then
    raise exception 'شيل صنف من النواقص للمالك بس' using errcode = '42501';
  end if;
  v_ids := ph.dead_items_ids(p);
  update ph.items x set reorder_visible = false, reorder_general = false, bag_id = null, reorder_note = null, reorder_at = now(), updated_at = now()
  where x.id = any (v_ids) and (x.reorder_visible or x.reorder_general or x.bag_id is not null or x.reorder_note is not null);
  get diagnostics v_n = row_count;
  return jsonb_build_object('n', v_n);
end $$;
revoke all on function ph.dead_items_remove(jsonb) from public, anon;
grant execute on function ph.dead_items_remove(jsonb) to authenticated;
