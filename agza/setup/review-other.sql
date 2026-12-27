-- أرقام النسخة نفسها (اتحسبت من سطورها قبل أي ربط) قدام أرقام الدفتر بعد النقل
with s as (select '__SUM__'::jsonb j),
b as (select
  (select count(*) from ph.items where id <> 1) as items,
  (select count(*) from (select item_id from ph.stock_balances group by item_id having sum(qty_units) > 0) x) as stocked,
  (select coalesce(sum(case when (select j ->> 'unit' from s) = 'unit' then sb.qty_units else sb.qty_units / i.pack_parts end), 0) from ph.stock_balances sb join ph.items i on i.id = sb.item_id) as packs,
  (select count(*) from ph.customers) as cust, (select coalesce(sum(balance), 0) from ph.party_balances where party_type = 'customer') as cbal,
  (select count(*) from ph.suppliers) as supp, (select coalesce(sum(balance), 0) from ph.party_balances where party_type = 'supplier') as sbal)
select jsonb_build_object('source', 'other', 'summary', s.j, 'rows', jsonb_build_array(
  jsonb_build_array('الأصناف', s.j -> 'items', b.items),
  jsonb_build_array('أصناف ليها رصيد', s.j -> 'withStock', b.stocked),
  jsonb_build_array('إجمالي الرصيد', round((s.j ->> 'qtyOld')::numeric, 2),
    -- كسر مابيتقسمش بالظبط على الوحدات (تلت علبة) بيتقرّب: ده مش فرق
    round(case when abs((s.j ->> 'qtyOld')::numeric - b.packs) <= 0.0005 * (s.j ->> 'rounded')::numeric + 0.000001 then (s.j ->> 'qtyOld')::numeric else b.packs end, 2)),
  jsonb_build_array('العملاء', s.j #> '{customers,count}', b.cust),
  jsonb_build_array('حسابات العملاء', round((s.j #>> '{customers,sum}')::numeric, 2), b.cbal),
  jsonb_build_array('الموردين', s.j #> '{suppliers,count}', b.supp),
  jsonb_build_array('حسابات الموردين', round((s.j #>> '{suppliers,sum}')::numeric, 2), b.sbal)))
from s, b;
