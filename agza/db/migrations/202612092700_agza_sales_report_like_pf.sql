-- أجزا (2026-12-09): «تقرير المبيعات» زي فارما فلاي (ReportSales):
--   «بالأصناف»: العبوات والوحدات كل واحدة لوحدها، سعر الوحدة، الصلاحية، التصنيفين، نوع البيع، العميل، المستخدم، المخزن
--   «بالأصناف» + «مجمعة» (by = item_sum): سطر لكل صنف في كل مخزن: الكمية والإجمالى والرصيد الحالى والمورد والتصنيفين
--   «مجمع للعملاء» (by = customer): سطر لكل عميل ونوع بيع: المجموع، الخصم، المدفوع، الباقى، الحي
--   «بفئة التصنيف» متجمّع على المخزن كمان
-- نفس الدالة بتاعة 202612072500 في الفواتير (ticket) وشروط الاختيار بالظبط.
create or replace function ph.report_sales(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cash  boolean := coalesce((p ->> 'cash')::boolean, true);
  v_deliv boolean := coalesce((p ->> 'delivery')::boolean, true);
  v_cred  boolean := coalesce((p ->> 'credit')::boolean, true);
  v_sales boolean := coalesce((p ->> 'sales')::boolean, true);
  v_ret   boolean := coalesce((p ->> 'returns')::boolean, true);
  v_paid  boolean := coalesce((p ->> 'paid')::boolean, true);
  v_unp   boolean := coalesce((p ->> 'unpaid')::boolean, true);
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_by not in ('ticket', 'item', 'item_sum', 'category', 'customer') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with d as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, s.customer_id, s.by_user, s.location_id,
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' else 'نقدية' end as type,
           s.subtotal as total, s.discount, s.paid, s.on_credit as remaining
    from ph.sales s
    where v_sales and s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
      and (v_cust is null or s.customer_id = v_cust)
      and case when s.channel = 'delivery' then v_deliv when s.on_credit > 0 then v_cred else v_cash end
      and case when s.on_credit > 0 then v_unp else v_paid end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, x.customer_id, x.by_user, x.location_id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end,
           -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total),   -- المرتجع اللي عليه خصم: زي البيع، الإجمالي وبعده الخصم
           case when x.refund = 'cash' then -x.total else 0 end, case when x.refund = 'credit' then -x.total else 0 end
    from ph.sale_returns x
    left join lateral (select sum(rl.value) as gross from ph.sale_return_lines rl where rl.return_id = x.id) g on true
    where v_ret and x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
      and (v_cust is null or x.customer_id = v_cust)
      and case when x.refund = 'credit' then v_cred and v_unp else v_cash and v_paid end
  ),
  l as (   -- السطور (للعرض بالأصناف أو بالفئة). price = سعر الوحدة
    select d.kind, d.id, d.no, d.at, d.type, d.customer_id, d.by_user, d.location_id,
           sl.item_id, sl.batch_id, sl.qty_units as qty, sl.unit_price as price, sl.line_total as value, sl.id as lid
    from d join ph.sale_lines sl on d.kind = 'sale' and sl.sale_id = d.id
    where v_by in ('item', 'item_sum', 'category')
    union all
    select d.kind, d.id, d.no, d.at, d.type, d.customer_id, d.by_user, d.location_id,
           rl.item_id, rl.batch_id, -rl.qty_units, case when rl.qty_units <> 0 then round(rl.value / rl.qty_units, 2) end, -rl.value, rl.id
    from d join ph.sale_return_lines rl on d.kind = 'return' and rl.return_id = d.id
    where v_by in ('item', 'item_sum', 'category')
  ),
  sb as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb
         where v_by = 'item_sum' and sb.item_id in (select l.item_id from l) group by sb.item_id)
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(
    case v_by
      when 'ticket' then (
        select jsonb_agg(jsonb_build_object(
                 'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', d.type,
                 'customer_code', coalesce(c.legacy_id, c.id::text), 'customer', c.name,
                 'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                 'total', d.total, 'discount', d.discount, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name, 'store', lo.name)
               order by d.at, d.id)
        from d left join ph.customers c on c.id = d.customer_id left join ph.staff st on st.user_id = d.by_user
        left join ph.locations lo on lo.id = d.location_id)
      when 'item' then (
        select jsonb_agg(jsonb_build_object(
                 'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                 'day', (l.at at time zone v_tz)::date, 'time', to_char(l.at at time zone v_tz, 'HH24:MI'),
                 'code', i.id, 'name', i.name_en, 'packs', trunc(l.qty / i.pack_parts), 'units', l.qty - trunc(l.qty / i.pack_parts) * i.pack_parts,
                 'price', l.price, 'total', l.value, 'expiry', b.expiry, 'category', c.name_ar, 'main_category', mc.name,
                 'type', l.type, 'customer', cu.name, 'by', st.name, 'store', lo.name)
               order by l.at, l.id, l.lid)
        from l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
        left join ph.categories c on c.id = i.category_id left join ph.main_categories mc on mc.id = i.main_category_id
        left join ph.customers cu on cu.id = l.customer_id left join ph.staff st on st.user_id = l.by_user
        left join ph.locations lo on lo.id = l.location_id)
      when 'item_sum' then (
        select jsonb_agg(jsonb_build_object(
                 'code', i.id, 'name', i.name_en, 'packs', trunc(g.qty / i.pack_parts), 'units', g.qty - trunc(g.qty / i.pack_parts) * i.pack_parts,
                 'price', i.public_price, 'total', g.value,
                 'balance_packs', trunc(coalesce(sb.units, 0) / i.pack_parts), 'balance_units', coalesce(sb.units, 0) - trunc(coalesce(sb.units, 0) / i.pack_parts) * i.pack_parts,
                 'supplier', su.name, 'category', c.name_ar, 'main_category', mc.name, 'store', lo.name)
               order by i.name_en, i.id, lo.name)
        from (select l.item_id, l.location_id, sum(l.qty) as qty, sum(l.value) as value from l group by l.item_id, l.location_id) g
        join ph.items i on i.id = g.item_id left join sb on sb.item_id = g.item_id
        left join ph.suppliers su on su.id = i.supplier_id left join ph.categories c on c.id = i.category_id
        left join ph.main_categories mc on mc.id = i.main_category_id left join ph.locations lo on lo.id = g.location_id)
      when 'customer' then (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select d.type, coalesce(c.legacy_id, c.id::text) as customer_code, coalesce(c.name, 'بدون عميل') as customer,
                     count(*) as tickets, sum(d.total) as total, sum(d.discount) as discount, sum(d.paid) as paid, sum(d.remaining) as remaining, c.area
              from d left join ph.customers c on c.id = d.customer_id
              group by d.type, c.id, c.legacy_id, c.name, c.area) g)
      else (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select coalesce(c.name_ar, 'غير مخصص') as category, lo.name as store, round(sum(l.qty / i.pack_parts), 2) as packs, sum(l.value) as total,
                     count(distinct (l.kind, l.id)) as tickets
              from l join ph.items i on i.id = l.item_id left join ph.categories c on c.id = i.category_id
              left join ph.locations lo on lo.id = l.location_id
              group by 1, 2) g)
    end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

revoke all on function ph.report_sales(jsonb) from public, anon;
grant execute on function ph.report_sales(jsonb) to authenticated;
