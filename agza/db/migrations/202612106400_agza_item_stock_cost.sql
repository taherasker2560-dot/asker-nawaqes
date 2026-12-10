-- 202612106400_agza_item_stock_cost — أجزا (2026-12-10): زرار «تكلفة مخزون الصنف» في كارت الصنف زي فارما فلاي (ItemData Cost).
--   رصيد الصنف في كل مخزن وتاريخ صلاحية، وقيمته بقانون التكلفة (تكلفة آخر فاتورة شرا، زي «تقرير المخزون» F7) الأول،
--   وبعدها بمتوسط التكلفة (من سطور الشرا المرحّلة، نفس «متوسط سعر التكلفة» في الكارت) وبسعر البيع، والربح المتوقع.
--   الصنف اللي مالوش شرا خالص: القيمة من تكلفة الرصيد في الدفتر (law_missing = true والشاشة بتقول كده).
--   قراية بس، ولمين بيشوف التكاليف (المالك والمدير والصيدلي، زي item_costs و item_purchases)؛ غيرهم بياخد null.
-- الرجوع: drop function ph.item_stock_cost(bigint);
create function ph.item_stock_cost(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then (
    with i as (
      select x.id, x.name_en, x.public_price, greatest(x.pack_parts, 1) as pack_parts,
             ph.law_unit_cost(x.id, ph.business_day()) as law_u
      from ph.items x where x.id = p_item
    ),
    avg_c as (   -- متوسط تكلفة الوحدة من كل سطور الشرا المرحّلة (العبوات + البونص)
      select sum(l.cost_total) / nullif(sum((l.packs + l.bonus_packs) * i.pack_parts), 0) as u
      from ph.purchase_invoice_lines l
      join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
      join i on i.id = l.item_id
    ),
    r as (
      select lo.name as store, b.expiry, sb.qty_units as units,
             sb.qty_units * coalesce(b.public_price, i.public_price, 0) / i.pack_parts as sale,
             sb.qty_units * coalesce(i.law_u, case when b.unit_cost > 0 then b.unit_cost end, 0) as cost,
             sb.location_id, b.id as batch_id
      from ph.stock_balances sb
      join ph.batches b on b.id = sb.batch_id
      join ph.locations lo on lo.id = sb.location_id
      join i on i.id = sb.item_id
      where sb.qty_units <> 0
    )
    select jsonb_build_object(
             'name', i.name_en, 'pack_parts', i.pack_parts, 'price', i.public_price,
             'units', coalesce((select sum(r.units) from r), 0),
             'sale', round(coalesce((select sum(r.sale) from r), 0), 2),
             'cost', round(coalesce((select sum(r.cost) from r), 0), 2),
             'average', round((select sum(r.units) from r) * (select a.u from avg_c a), 2),
             'last_cost', round(i.law_u * i.pack_parts, 2),
             'avg_cost', round((select a.u from avg_c a) * i.pack_parts, 2),
             'law_missing', i.law_u is null,
             'rows', coalesce((select jsonb_agg(jsonb_build_object('store', r.store, 'expiry', r.expiry, 'units', r.units,
                                                                   'sale', round(r.sale, 2), 'cost', round(r.cost, 2))
                                                order by r.location_id, r.expiry nulls first, r.batch_id) from r), '[]'::jsonb))
    from i) end
$$;
comment on function ph.item_stock_cost(bigint) is '«تكلفة مخزون الصنف» في كارت الصنف: الرصيد بكل مخزن وتاريخ، وقيمته بقانون التكلفة ومتوسط التكلفة وسعر البيع';
revoke all on function ph.item_stock_cost(bigint) from public, anon;
grant execute on function ph.item_stock_cost(bigint) to authenticated;
