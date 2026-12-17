-- 202612170400_agza_count_like_pf — أجزا (2026-12-17): «جرد المخزون» زي فارما فلاي بالظبط (طلب المالك 12-17).
--   قراية PharmaFly.exe (فورمات frmCountResults / frmCountUpdate واستعلاماتها) ونسخة الداتا (ItemCards Operation 11 وItems.LastCounted):
--   1) ph.count_item_sheet(p_item): «جرد الصنف [F6]» من الأصناف وU من المشتريات بالكود (مش بالاسم)، في كل مخازن الصنف حتى اللي رصيده فيها صفر
--      (فارما فلاي بيفتح النتيجة بالـ ID ومن غير شرط الرصيد). صنف مالوش ولا سطر رصيد: سطر بصفر في مخزن البيع الافتراضي.
--   2) ph.count_mark(p_items): ☐ في النتيجة = «اتعدّ ومطابق»: «آخر جرد» بس، والرصيد مايتلمسش (فارما فلاي بيكتب «آخر جرد» لأصناف كتير
--      في نفس الثانية حتى اللي مالهاش فرق). الحفظ بالكمية نفسها كان ممكن يرجّع بيع حصل بعد ما النتيجة اتفتحت.
--   3) ph.count_negative(): «قائمة بأصناف لها ارصدة سالبة» زي فارما فلاي: سطر لكل تاريخ صلاحية رصيده سالب، للأصناف اللي ليها صلاحية بس،
--      وبتفتح لأي حد بيجرد (الجرد المؤجل كمان).
-- الرجوع: drop function ph.count_item_sheet(bigint), ph.count_mark(bigint[]);
--   delete from ph.menu_rpcs where path in ('rpc/count_item_sheet', 'rpc/count_mark'); وph.count_negative من 202612092200_agza_count_details.sql.

create function ph.count_item_sheet(p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price,
             'location_id', l.id, 'store', l.name, 'units', coalesce(b.units, 0), 'x', coalesce(b.neg, false),
             'pending', exists (select 1 from ph.pending_counts pc where pc.item_id = i.id and pc.location_id = l.id),
             'last_counted', to_char(i.last_counted at time zone v_tz, 'YYYY/MM/DD HH24:MI')) order by l.id)
    from ph.items i
    join ph.locations l
      on l.id in (select sb.location_id from ph.stock_balances sb where sb.item_id = i.id)
      or (not exists (select 1 from ph.stock_balances sb where sb.item_id = i.id)
          and l.id = (select x.id from ph.locations x order by x.is_default_sale desc, x.id limit 1))
    left join (select sb.location_id, sum(sb.qty_units) as units, bool_or(sb.qty_units < 0) as neg
               from ph.stock_balances sb where sb.item_id = p_item group by 1) b on b.location_id = l.id
    where i.id = p_item and i.track_stock), '[]'::jsonb);
end $$;

create function ph.count_mark(p_items bigint[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform ph.require_count();
  if coalesce(cardinality(p_items), 0) = 0 then raise exception 'مفيش أصناف متعلّمة'; end if;
  update ph.items set last_counted = now() where id = any (p_items) and track_stock;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function ph.count_negative() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_count();
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'price', i.public_price, 'store', l.name,
             'cat', (select c.name_ar from ph.categories c where c.id = i.category_id), 'units', b.units, 'expiry', to_char(b.m, 'MM/YYYY'))
             order by upper(i.name_en), i.id, l.id, b.m)
    from (select sb.item_id, sb.location_id, date_trunc('month', bt.expiry) as m, sum(least(sb.qty_units, 0)) as units
          from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
          where bt.expiry is not null
          group by 1, 2, 3
          having bool_or(sb.qty_units < 0)) b
    join ph.items i on i.id = b.item_id
    join ph.locations l on l.id = b.location_id
    where i.track_stock and i.has_expiry is not false), '[]'::jsonb);
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/count_item_sheet', '{stockcount}'), ('rpc/count_mark', '{stockcount}');

revoke all on function ph.count_item_sheet(bigint) from public, anon;
grant execute on function ph.count_item_sheet(bigint) to authenticated;
revoke all on function ph.count_mark(bigint[]) from public, anon;
grant execute on function ph.count_mark(bigint[]) to authenticated;
