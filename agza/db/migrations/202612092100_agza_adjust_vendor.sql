-- 202612092100_agza_adjust_vendor — أجزا (2026-12-09): «تعديل المخزون» (Ctrl+B) بيعرض فوق الجدول «سعر البيع» و«Primary Vendor» زي فارما فلاي
--   (form frmStockAdjustment lblSalesPrice / lblPrimeVendor)، فـph.adjust_item(q) بقى فيه «supplier» (المورد الأساسي للصنف).
-- الرجوع: ph.adjust_item من 202612072100 تاني.

-- نفس 202612072100 + المورد الأساسي
create or replace function ph.adjust_item(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select l.id from ph.locations l where l.is_default_sale order by l.id limit 1
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price, 'pack_parts', i.pack_parts,
    'active', i.active, 'track_stock', i.track_stock,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = (select id from loc)), 0),
    'has_expiry', case when exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = i.id) then false end,
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('expiry', x.expiry, 'qty', x.qty) order by x.expiry nulls last)
      from (select to_char(bt.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
            from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
            where sb.item_id = i.id and sb.location_id = (select id from loc)
            group by 1 having sum(sb.qty_units) <> 0) x), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager'])
$$;