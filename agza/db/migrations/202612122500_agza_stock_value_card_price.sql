-- 202612122500_agza_stock_value_card_price — أجزا (2026-12-12): قيمة البيع في تقارير المخزون = سعر الكارت × الكمية.
-- المطلوب: «تقرير المخزون» كان بيحسب «القيمة سعر البيع» بسعر التشغيلة. فارما فلاي مالوش سعر للرصيد (جدول الرصيد Work فيه
--   الصلاحية والكمية بس) وبيبيع بسعر الكارت، والبيع في أجزا كمان بسعر الكارت (post_sale). النقل بيدي التشغيلة سعر آخر سطر شرا
--   بنفس الصلاحية، وده ممكن يكون من سنين: صنف رصيده كله على صلاحية قديمة خد سعر أول فاتورة بيها، فقيمته البيعية طلعت أقل من
--   نصها وطلع في تحذير «سعر تكلفتها أعلى من سعر بيعها» وهو مش كده. سعر التشغيلة بيفضل زي ما هو في سطور الشرا (سعر الفاتورة).
--   الدوال: report_stock، report_unsold، report_expiry، store_value، item_stock_cost. سعر الكارت الأول، ولو فاضي سعر التشغيلة.
-- الرجوع: نسخ report_expiry / report_unsold / report_stock من 202612093200_agza_report_columns_like_pf، وstore_value من
--   202612081000_agza_item_groups، وitem_stock_cost من 202612106400_agza_item_stock_cost.

create or replace function ph.report_expiry(p_before date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_before is null then raise exception 'اختار السنة والشهر'; end if;
  select jsonb_build_object('before', p_before, 'rows', coalesce(jsonb_agg(to_jsonb(g) order by g.name, g.expiry, g.store), '[]'::jsonb))
  into v_res
  from (
    select i.id as code, i.name_en as name, i.name_ar as name_ar, coalesce(i.public_price, b.public_price) as price, b.expiry,
           floor(sum(sb.qty_units) / i.pack_parts) as packs,
           sum(sb.qty_units) - floor(sum(sb.qty_units) / i.pack_parts) * i.pack_parts as units,
           round(sum(sb.qty_units) / i.pack_parts * coalesce(i.public_price, b.public_price, 0), 2) as value, s.name as supplier,
           coalesce(c.name_ar, 'غير مخصص') as category, lo.name as store,
           (b.expiry - make_interval(months => coalesce(i.expiry_alert_months, 0)))::date as alert_expiry
    from ph.stock_balances sb
    join ph.batches b on b.id = sb.batch_id
    join ph.items i on i.id = sb.item_id
    join ph.locations lo on lo.id = sb.location_id
    left join ph.suppliers s on s.id = i.supplier_id
    left join ph.categories c on c.id = i.category_id
    where sb.qty_units > 0 and (b.expiry - make_interval(months => coalesce(i.expiry_alert_months, 0)))::date < p_before
    group by i.id, i.name_en, i.name_ar, i.pack_parts, i.public_price, i.expiry_alert_months, b.public_price, b.expiry, s.name, c.name_ar, lo.id, lo.name
  ) g;
  return v_res;
end $$;

create or replace function ph.report_unsold(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb; v_since date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_days is null or p_days < 1 or p_days > 3650 then raise exception 'عدد الأيام من 1 لـ 3650'; end if;
  v_since := ph.business_day() - p_days;
  with o as (
    select sb.item_id, sum(sb.qty_units) as units,
           sum(sb.qty_units * coalesce(it.public_price, b.public_price, 0)) as pub_units, sum(sb.qty_units * coalesce(b.unit_cost, 0)) as cost
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id join ph.items it on it.id = sb.item_id
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  sold as (
    select distinct sl.item_id from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    where s.status = 'posted' and s.business_day > v_since
  )
  select jsonb_build_object('days', p_days, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'price', i.public_price,
           'packs', trunc(o.units / i.pack_parts), 'units', o.units - trunc(o.units / i.pack_parts) * i.pack_parts,
           'value', round(o.pub_units / i.pack_parts, 2),
           'cost', round(coalesce(ph.law_unit_cost(i.id, ph.business_day()) * o.units, o.cost), 2),
           'avg_cost', (select round(sum(l.cost_total) / nullif(sum(l.packs + l.bonus_packs), 0), 2)
                        from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
                        where l.item_id = i.id),
           'last_supplier', (select su.name from ph.purchase_invoice_lines l
                             join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
                             join ph.suppliers su on su.id = v.supplier_id
                             where l.item_id = i.id order by v.invoice_date desc, l.id desc limit 1),
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص'), 'main_category', mc.name) order by i.name_en), '[]'::jsonb))
  into v_res
  from o join ph.items i on i.id = o.item_id
  left join sold on sold.item_id = o.item_id
  left join ph.suppliers s on s.id = i.supplier_id
  left join ph.categories c on c.id = i.category_id
  left join ph.main_categories mc on mc.id = i.main_category_id
  where sold.item_id is null and i.track_stock;
  return v_res;
end $$;

create or replace function ph.report_stock(p_method text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_method not in ('card', 'average', 'invoices') then raise exception 'طريقة الحساب مش معروفة: %', p_method; end if;

  with o as (
    select sb.item_id, sum(sb.qty_units) as units,
           sum(case when b.unit_cost > 0 then sb.qty_units * b.unit_cost else 0 end) as batch_cost,
           sum(case when b.unit_cost > 0 then 0 else sb.qty_units end) as no_cost_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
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
  cover as (   -- الكمية الموجودة بتتقيّم من آخر فاتورة لورا لحد ما تتغطى
    select b.item_id,
           sum(b.cost_total / nullif(b.units, 0) * least(b.units, o.units - (b.upto - b.units))) as value,
           sum(least(b.units, o.units - (b.upto - b.units))) as covered
    from buys b join o on o.item_id = b.item_id
    where p_method = 'invoices' and b.upto - b.units < o.units
    group by b.item_id
  ),
  v as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.supplier_id, i.category_id, o.units,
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
  ),
  -- المخازن: كمية الصنف وقيمته البيعية (سعر الكارت، وسعر التشغيلة لو الكارت من غير سعر) في كل مخزن عليه رصيد، والتكلفة بنسبة الكمية
  loc as (
    select sb.item_id, sb.location_id, sum(sb.qty_units) as units, sum(sb.qty_units * coalesce(it.public_price, b.public_price, 0)) as pub_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id join ph.items it on it.id = sb.item_id
    where sb.item_id in (select v.id from v)
    group by sb.item_id, sb.location_id having sum(sb.qty_units) > 0
  ),
  r as (
    select v.id, v.name_en, v.public_price, v.pack_parts, v.supplier_id, v.category_id, lo.name as store, l.units, l.pub_units,
           v.cost * l.units / nullif(sum(l.units) over (partition by v.id), 0) as cost
    from v join loc l on l.item_id = v.id join ph.locations lo on lo.id = l.location_id
  )
  select jsonb_build_object('method', p_method, 'rows', coalesce(jsonb_agg(jsonb_build_object(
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
           'store', r.store) order by r.name_en, r.store), '[]'::jsonb))
  into v_res
  from r left join ph.suppliers s on s.id = r.supplier_id left join ph.categories c on c.id = r.category_id;
  return v_res;
end $$;

-- «تقرير قيمة المخزون»: لكل مخزن الموجود بس (الرصيد السالب مايطرحش)، بسعر الكارت وبقانون التكلفة (من غير شرا: تكلفة التشغيلة)
create or replace function ph.store_value() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := ph.business_day();
  v     jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  with b as (
    select sb.location_id, sb.item_id, sum(sb.qty_units) as units,
           sum(sb.qty_units * coalesce(it.public_price, bt.public_price, 0)) as pub_units,
           sum(sb.qty_units * coalesce(bt.unit_cost, 0)) as batch_cost
    from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id join ph.items it on it.id = sb.item_id
    where sb.qty_units <> 0
    group by 1, 2
    having sum(sb.qty_units) > 0
  ), r as (
    select b.location_id, count(*) as items,
           sum(greatest(b.pub_units, 0) / i.pack_parts) as sales,
           sum(greatest(coalesce(b.units * c.unit_cost, b.batch_cost), 0)) as cost
    from b join ph.items i on i.id = b.item_id
    left join lateral (select p.unit_cost from ph.item_cost_points p where p.item_id = b.item_id and p.day <= v_day
                       order by p.day desc, p.id desc limit 1) c on true
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'no', case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, 'name', l.name,
           'expired', l.kind = 'damaged', 'items', r.items, 'sales', round(r.sales, 2), 'cost', round(r.cost, 2))
           order by case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, l.id), '[]'::jsonb)
  into v
  from r join ph.locations l on l.id = r.location_id;
  return v;
end $$;

-- «تكلفة مخزون الصنف» (كارت الصنف): البيع بسعر الكارت لكل التواريخ، زي ما البيع بيحصل
create or replace function ph.item_stock_cost(p_item bigint) returns jsonb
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
             sb.qty_units * coalesce(i.public_price, b.public_price, 0) / i.pack_parts as sale,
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
