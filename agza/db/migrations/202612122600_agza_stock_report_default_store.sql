-- 202612122600_agza_stock_report_default_store — أجزا (2026-12-12): «تقرير المخزون» (F7) = المخزن الافتراضى بس، زي فارما فلاي.
-- المطلوب (كلام المالك 2026-12-12): «تقرير المخزون بيجيب الاصناف في المخزون الحقيقي مش في المخازن التانية. المخازن التانية دي مش
--   هتظهر فيها الاصناف غير لما افتحها من المخازن التانية نفسها»، و«المخزن بتاع التقرير الرئيسي ده مخزن الافتراضي بس، الاصناف اللي في
--   المخزن الافتراضي بس زي فارما فلاي». التقرير كان بيجمع كل المخازن (الانتظار والهالك ومنتهى الصلاحية) في سطور، والتكلفة «حسب اخر
--   فواتير» كانت بتغطي رصيد كل المخازن مع بعض. دلوقتي: p_store فاضي = المخزن الافتراضى (is_default_sale)، ورقم مخزن = المخزن ده
--   لوحده (من «بيانات المخازن»). الكمية والقيمة والتكلفة كلها من رصيد المخزن ده بس.
-- الرجوع: drop function ph.report_stock(text, integer); وترجيع ph.report_stock(text) زي 202612122500_agza_stock_value_card_price
--   (بصلاحية authenticated بس).

drop function ph.report_stock(text);

create function ph.report_stock(p_method text, p_store integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb; v_loc integer; v_name text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_method not in ('card', 'average', 'invoices') then raise exception 'طريقة الحساب مش معروفة: %', p_method; end if;
  if p_store is null then
    select l.id, l.name into v_loc, v_name from ph.locations l where l.is_default_sale order by l.id limit 1;
    if v_loc is null then raise exception 'مفيش مخزن افتراضى: اختاره من «بيانات المخازن»'; end if;
  else
    select l.id, l.name into v_loc, v_name from ph.locations l where l.id = p_store;
    if v_loc is null then raise exception 'المخزن مش موجود'; end if;
  end if;

  with o as (   -- رصيد المخزن ده بس
    select sb.item_id, sum(sb.qty_units) as units,
           sum(case when b.unit_cost > 0 then sb.qty_units * b.unit_cost else 0 end) as batch_cost,
           sum(case when b.unit_cost > 0 then 0 else sb.qty_units end) as no_cost_units,
           sum(sb.qty_units * coalesce(it.public_price, b.public_price, 0)) as pub_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id join ph.items it on it.id = sb.item_id
    where sb.location_id = v_loc
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  buys as (   -- سطور الشرا من الأحدث، وكام وحدة اتغطت قبل السطر ده
    select l.item_id, l.cost_total, (l.packs + l.bonus_packs) * i.pack_parts as units,
           sum((l.packs + l.bonus_packs) * i.pack_parts) over (partition by l.item_id order by v.invoice_date desc, l.id desc) as upto
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    join ph.items i on i.id = l.item_id
    join o on o.item_id = l.item_id
    where p_method <> 'card'
  ),
  avg_c as (select item_id, sum(cost_total) / nullif(sum(units), 0) as unit_cost from buys where p_method = 'average' group by item_id),
  cover as (   -- الكمية الموجودة في المخزن بتتقيّم من آخر فاتورة لورا لحد ما تتغطى
    select b.item_id,
           sum(b.cost_total / nullif(b.units, 0) * least(b.units, o.units - (b.upto - b.units))) as value,
           sum(least(b.units, o.units - (b.upto - b.units))) as covered
    from buys b join o on o.item_id = b.item_id
    where p_method = 'invoices' and b.upto - b.units < o.units
    group by b.item_id
  ),
  r as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.supplier_id, i.category_id, o.units, o.pub_units,
           case p_method
             when 'card' then o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0)
             when 'average' then coalesce(a.unit_cost * o.units, o.batch_cost + o.no_cost_units * coalesce(ph.law_unit_cost(i.id, ph.business_day()), 0))
             else coalesce(c.value, 0) + (o.units - coalesce(c.covered, 0))
                    * coalesce(ph.law_unit_cost(i.id, ph.business_day()), o.batch_cost / nullif(o.units - o.no_cost_units, 0), 0)
           end as cost
    from o join ph.items i on i.id = o.item_id
    left join avg_c a on a.item_id = o.item_id
    left join cover c on c.item_id = o.item_id
    where i.track_stock
  )
  select jsonb_build_object('method', p_method, 'store_id', v_loc, 'store', v_name, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', r.id, 'name', r.name_en, 'price', r.public_price,
           'packs', trunc(r.units / r.pack_parts), 'units', r.units - trunc(r.units / r.pack_parts) * r.pack_parts,
           'value', round(r.pub_units / r.pack_parts, 2), 'cost', round(r.cost, 2),
           'profit', round(r.pub_units / r.pack_parts - r.cost, 2),
           'margin', case when r.pub_units > 0 then round((r.pub_units / r.pack_parts - r.cost) / (r.pub_units / r.pack_parts) * 100, 2) end,
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص'),
           'last_supplier', (select su.name from ph.purchase_invoice_lines pl
                             join ph.purchase_invoices pv on pv.id = pl.invoice_id and pv.status = 'posted'
                             join ph.suppliers su on su.id = pv.supplier_id
                             where pl.item_id = r.id order by pv.invoice_date desc, pl.id desc limit 1),
           'store', v_name) order by r.name_en), '[]'::jsonb))
  into v_res
  from r left join ph.suppliers s on s.id = r.supplier_id left join ph.categories c on c.id = r.category_id;
  return v_res;
end $$;

revoke all on function ph.report_stock(text, integer) from public, anon;
grant execute on function ph.report_stock(text, integer) to authenticated;
