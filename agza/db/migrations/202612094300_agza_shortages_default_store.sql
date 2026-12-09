-- 202612094300_agza_shortages_default_store — أجزا (2026-12-09): «تقرير نواقص المخزن الأفتراضى ولها رصيد فى مخازن اخرى» زي فارما فلاي
--   (مربع OnlyDefault في «مولد تقرير النواقص»): الموجود = رصيد المخزن الافتراضى بس، والصنف بيطلع لو عليه رصيد في مخزن تاني
--   (غير مخزن منتهى الصلاحية)، و«other» = رصيده هناك بالعلب. من غير المربع التقرير زي ما هو.
-- الرجوع: نفس ph.shortages من 202612082000_agza_shortages_pf.sql
create or replace function ph.shortages(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_list text := coalesce(nullif(p ->> 'list', ''), 'all');
  v_id   integer := nullif(p ->> 'id', '')::integer;
  v_cat  smallint := nullif(p ->> 'category_id', '')::smallint;
  v_main smallint := nullif(p ->> 'main_category_id', '')::smallint;
  v_only boolean := coalesce((p ->> 'only_default')::boolean, false);
  v_def  smallint := (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1);
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_day  date;
  v_from timestamptz;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_list not in ('all', 'vendor', 'bag', 'general') then raise exception 'نوع التقرير مش معروف'; end if;
  if v_list = 'vendor' and v_id is null then raise exception 'اختار الشركة'; end if;
  if v_list = 'bag' and v_id is null then raise exception 'اختار الحقيبة'; end if;
  if v_only and v_def is null then raise exception 'مفيش مخزن افتراضى'; end if;
  v_day := (coalesce((select max(at) from ph.sales where status = 'posted'), now()) at time zone v_tz)::date;
  v_from := (v_day - 29)::timestamp at time zone v_tz;
  with f as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.min_stock, i.supplier_id, i.reorder_note, i.reorder_general,
           i.reorder_visible, i.bag_id
    from ph.items i
    where i.id <> 1
      and case v_list when 'general' then i.reorder_general
                      when 'bag' then i.bag_id = v_id and not i.reorder_general
                      when 'vendor' then i.reorder_visible and not i.reorder_general and i.supplier_id = v_id
                      else i.reorder_visible and not i.reorder_general end
      and (v_cat is null or i.category_id = v_cat) and (v_main is null or i.main_category_id = v_main)
  ),
  have as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id
    where not v_only or b.location_id = v_def group by 1
  ),
  -- رصيد المخازن التانية (غير الافتراضى والمنتهى الصلاحية): «ولها رصيد فى مخازن اخرى»
  other as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id join ph.locations l on l.id = b.location_id
    where v_only and b.location_id <> v_def and l.kind <> 'damaged' and b.qty_units > 0 group by 1
  ),
  sold as (
    select x.item_id, sum(x.units) as units from (
      select l.item_id, l.qty_units as units from ph.sales s join ph.sale_lines l on l.sale_id = s.id
      where s.business_day >= v_day - 31 and s.status = 'posted' and s.at >= v_from and l.item_id in (select id from f)
      union all
      select rl.item_id, -rl.qty_units from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id
      where r.business_day >= v_day - 31 and r.at >= v_from and rl.item_id in (select id from f)
    ) x group by 1
  ),
  c as (
    select f.*, round(coalesce(h.units, 0) / f.pack_parts, 1) as have, coalesce(so.units, 0) / f.pack_parts as sold,
           round(coalesce(o.units, 0) / f.pack_parts, 1) as other
    from f left join have h on h.item_id = f.id left join sold so on so.item_id = f.id left join other o on o.item_id = f.id
  ),
  s as (
    select c.* from c
    where (not v_only or c.other > 0)
      and case when v_list = 'general' then c.have <= 0 or c.have < c.min_stock or c.have < round(c.sold)
               else c.have < 1 or (c.min_stock > 0 and c.have <= c.min_stock) or c.have < c.sold / 2 end
  )
  select jsonb_build_object('day', v_day, 'list', v_list, 'only_default', v_only, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', s.id, 'name', s.name_en, 'need', round(greatest(1, round(s.sold / 2) - s.have), 1), 'price', s.public_price,
           'have', s.have, 'avg', round(s.sold), 'min', s.min_stock, 'supplier', sup.short, 'supplier_name', sup.name,
           'note', s.reorder_note, 'general', s.reorder_general, 'postponed', s.reorder_visible and s.bag_id is not null,
           'last_supplier', lb.short, 'last_discount', lb.pct)
           || case when v_only then jsonb_build_object('other', s.other) else '{}'::jsonb end
           order by s.name_en, s.id), '[]'::jsonb))
  into v_res
  from s
  left join ph.suppliers sup on sup.id = s.supplier_id
  left join lateral (
    select su.short, round(pl.real_discount * 100, 1) as pct
    from ph.purchase_invoice_lines pl join ph.purchase_invoices pi on pi.id = pl.invoice_id
    join ph.suppliers su on su.id = pi.supplier_id
    where pl.item_id = s.id and pi.status = 'posted'
    order by pi.invoice_date desc, pi.id desc, pl.id desc limit 1
  ) lb on true;
  return v_res;
end $$;
revoke all on function ph.shortages(jsonb) from public, anon;
grant execute on function ph.shortages(jsonb) to authenticated;
