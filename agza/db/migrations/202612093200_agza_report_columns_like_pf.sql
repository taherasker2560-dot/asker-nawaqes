-- أجزا (2026-12-09): أعمدة فارما فلاي الناقصة في 3 تقارير (من استعلاماتهم في البرنامج):
--   «تقرير انتهاء الصلاحية»: سطر لكل صلاحية في كل مخزن، و«التصنيف» و«المخزن» و«الصلاحية الافتراضية» (= الصلاحية − «اظهار هذا الصنف
--     بتقرير انتهاء الصلاحية قبل تاريخه بكام شهر؟» من كارت الصنف). والصنف بيظهر في التقرير من بدري بالشهور دي، زي ما الكارت بيقول.
--   «تقرير المخزون» (F7): سطر لكل صنف في كل مخزن، العبوات والأجزاء لوحدهم، «الربح المتوقع» و«نسبة المكسب» و«اخر مورد» و«المخزن».
--     التكلفة بنفس الطرق التلاتة (بتتحسب للصنف كله وبتتقسم على المخازن بالكمية).
--   «أصناف لم تباع منذ…؟»: العبوات والأجزاء، «اخر شراء من»، التصنيفين، «متوسط التكلفة» (للعلبة من سطور الشرا).
-- الرجوع: نسخ report_expiry / report_stock / report_unsold من 202612072500_agza_report_screens.

create or replace function ph.report_expiry(p_before date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_before is null then raise exception 'اختار السنة والشهر'; end if;
  select jsonb_build_object('before', p_before, 'rows', coalesce(jsonb_agg(to_jsonb(g) order by g.name, g.expiry, g.store), '[]'::jsonb))
  into v_res
  from (
    select i.id as code, i.name_en as name, i.name_ar as name_ar, coalesce(b.public_price, i.public_price) as price, b.expiry,
           floor(sum(sb.qty_units) / i.pack_parts) as packs,
           sum(sb.qty_units) - floor(sum(sb.qty_units) / i.pack_parts) * i.pack_parts as units,
           round(sum(sb.qty_units) / i.pack_parts * coalesce(b.public_price, i.public_price, 0), 2) as value, s.name as supplier,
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
           sum(sb.qty_units * coalesce(b.public_price, 0)) as pub_units, sum(sb.qty_units * coalesce(b.unit_cost, 0)) as cost
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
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
    select sb.item_id, sum(sb.qty_units) as units, sum(sb.qty_units * coalesce(b.public_price, 0)) as pub_units,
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
  ),
  -- المخازن: كمية الصنف وقيمته البيعية في كل مخزن عليه رصيد، والتكلفة بنسبة الكمية
  loc as (
    select sb.item_id, sb.location_id, sum(sb.qty_units) as units, sum(sb.qty_units * coalesce(b.public_price, 0)) as pub_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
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
