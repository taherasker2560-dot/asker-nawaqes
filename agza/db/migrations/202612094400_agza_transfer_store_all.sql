-- 202612094400_agza_transfer_store_all — أجزا (2026-12-09): «بيانات المخازن» ← «تحويل بضائع المخزن الى آخر» زي فارما فلاي:
--   «متأكد من نقل محتويات هذا المخزن الى مخزن آخر؟» ← المخزن المنقول اليه ← كل أصناف المخزن بصلاحياتها بتنزل سطور في شاشة التحويل
--   (والتشغيلات اللي مالهاش تاريخ كمان)، والحفظ هو نفس ph.save_transfer. نفس شكل ph.transfer_expiring.
-- الرجوع: drop function ph.transfer_store_all(integer);
create function ph.transfer_store_all(p_from integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_from is null then raise exception 'اختار المخزن'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('item_id', x.item_id, 'name_en', i.name_en, 'price', i.public_price, 'pack_parts', i.pack_parts,
             'expiry', x.expiry, 'units', x.qty, 'have', x.qty) order by upper(i.name_en), x.expiry nulls first)
    from (select sb.item_id, to_char(b.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
          from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
          where sb.location_id = p_from and sb.qty_units > 0
          group by 1, 2) x
    join ph.items i on i.id = x.item_id
    where i.track_stock), '[]'::jsonb);
end $$;

revoke all on function ph.transfer_store_all(integer) from public, anon;
grant execute on function ph.transfer_store_all(integer) to authenticated;
