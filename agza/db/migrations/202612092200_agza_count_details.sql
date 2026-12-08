-- 202612092200_agza_count_details — أجزا (2026-12-09): «جرد المخزون» (Ctrl+U) أقرب لفارما فلاي.
--   1) الأصناف اللي ليها رصيد بس: سطر الصنف × المخزن بيظهر لو فيه صلاحية رصيدها مش صفر (فارما فلاي: not (Packs = 0 and Units = 0)).
--   2) «اخر جرد مسجل تم لهذا الصنف» / «لم يتم تسجيل تاريخ للجرد من قبل لهذا الصنف»: count_sheet بيرجّع last_counted (YYYY/MM/DD HH24:MI بتوقيت الصيدلية).
--   3) «قائمة بأصناف لها ارصدة سالبة» فيها سعر البيع والفئة كمان.
-- الرجوع: ph.count_names / ph.count_sheet / ph.count_negative من 202612081400 تاني.

create or replace function ph.count_names(p_since date, p_cats integer[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_en) order by upper(i.name_en), i.id)
    from ph.items i
    where i.track_stock
      and exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units <> 0)
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')), '[]'::jsonb);
end $$;

create or replace function ph.count_sheet(p_since date, p_cats integer[], p_from text, p_to text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price,
             'location_id', b.location_id, 'store', l.name, 'units', b.units, 'x', b.neg,
             'last_counted', to_char(i.last_counted at time zone v_tz, 'YYYY/MM/DD HH24:MI')) order by upper(i.name_en), i.id, b.location_id)
    from ph.items i
    join (select sb.item_id, sb.location_id, sum(sb.qty_units) as units, bool_or(sb.qty_units < 0) as neg
          from ph.stock_balances sb group by 1, 2 having bool_or(sb.qty_units <> 0)) b on b.item_id = i.id
    join ph.locations l on l.id = b.location_id
    where i.track_stock
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')
      and (nullif(p_from, '') is null or upper(i.name_en) >= upper(p_from))
      and (nullif(p_to, '') is null or upper(i.name_en) <= upper(p_to))), '[]'::jsonb);
end $$;

create or replace function ph.count_negative() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price, 'store', l.name,
             'cat', (select c.name_ar from ph.categories c where c.id = i.category_id), 'units', b.units, 'neg', b.neg_list) order by upper(i.name_en), i.id, l.id)
    from (select sb.item_id, sb.location_id, sum(sb.qty_units) as units,
                 string_agg(case when sb.qty_units < 0 then coalesce(to_char(bt.expiry, 'MM/YYYY'), '—') || ': ' || sb.qty_units end, '، '
                            order by bt.expiry nulls last) as neg_list
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          group by 1, 2
          having bool_or(sb.qty_units < 0)) b
    join ph.items i on i.id = b.item_id
    join ph.locations l on l.id = b.location_id
    where i.track_stock), '[]'::jsonb);
end $$;