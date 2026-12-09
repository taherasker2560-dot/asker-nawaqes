-- أجزا (2026-12-09): «جرد المخزون» (Ctrl+U): أول خطوة فيها «كل المخازن» أو «مخزن واحد .. اختيار مخزن» زي فارما فلاي
--   (frmCountInventory: myCheckBox1 / myCheckBox2 / cmdSelectStore). ph.count_names و ph.count_sheet بياخدوا p_store (فاضي = كل المخازن):
--   الأسامي = الأصناف اللي ليها رصيد في المخزن ده، والسطور = سطور المخزن ده بس.
-- الرجوع: drop function ph.count_names(date, integer[], integer), ph.count_sheet(date, integer[], text, text, integer);
--   وبعدها ph.count_names و ph.count_sheet يرجعوا زي 202612092200 (بنفس الصلاحيات: authenticated بس).

drop function ph.count_names(date, integer[]);
drop function ph.count_sheet(date, integer[], text, text);

create function ph.count_names(p_since date, p_cats integer[], p_store integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name_en) order by upper(i.name_en), i.id)
    from ph.items i
    where i.track_stock
      and exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units <> 0 and (p_store is null or sb.location_id = p_store))
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')), '[]'::jsonb);
end $$;

create function ph.count_sheet(p_since date, p_cats integer[], p_from text, p_to text, p_store integer default null) returns jsonb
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
          from ph.stock_balances sb
          where p_store is null or sb.location_id = p_store
          group by 1, 2 having bool_or(sb.qty_units <> 0)) b on b.item_id = i.id
    join ph.locations l on l.id = b.location_id
    where i.track_stock
      and (p_cats is null or i.category_id = any (p_cats))
      and (p_since is null or i.last_counted is null or i.last_counted < p_since::timestamp at time zone 'Africa/Cairo')
      and (nullif(p_from, '') is null or upper(i.name_en) >= upper(p_from))
      and (nullif(p_to, '') is null or upper(i.name_en) <= upper(p_to))), '[]'::jsonb);
end $$;

revoke all on function ph.count_names(date, integer[], integer) from public, anon;
grant execute on function ph.count_names(date, integer[], integer) to authenticated;
revoke all on function ph.count_sheet(date, integer[], text, text, integer) from public, anon;
grant execute on function ph.count_sheet(date, integer[], text, text, integer) to authenticated;
