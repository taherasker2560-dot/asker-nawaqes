-- أجزا (2026-12-09): «تقرير أرباح المبيعات» و«تقرير المصروفات والإيرادات» بأعمدة فارما فلاي (من استعلاماتهم في البرنامج):
--   ph.report_profit: «بالأصناف» زي «تقرير ارباح المبيعات بالاصناف»: سطر لكل بند فاتورة (رقم الفاتورة، النوع نقدية/آجلة، العميل، الصنف،
--     السعر بعد الخصم، التكلفة، العبوات والوحدات، قيمة البيع، اجمالي التكلفة، الربح، التصنيفين، المورد)، الأحدث فوق.
--     التكلفة لسه بقانون التكلفة (آخر فاتورة شرا). المجمّع على الصنف (اللي كان) بقى by = 'item_sum'.
--   ph.report_money: «طرف العملية» عمود لوحده (العميل أو المورد أو اسم عملية التبادل)، والبيان مابقاش بياخد اسمه.
-- الرجوع: نسخ report_profit من 202612072500_agza_report_screens و report_money من 202612080100_agza_cash_screens.

create or replace function ph.report_profit(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r      record;
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_by   text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_by not in ('ticket', 'item', 'item_sum') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost,
           sl.id as lid,
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' else 'نقدية' end as type, s.customer_id
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -rl.value,
           -case when i.pass_through then rl.value
                 else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end,
           rl.id,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end, x.customer_id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  d as (   -- خصم الفاتورة بينزل من ربحها
    select l.kind, l.id, l.no, l.at, sum(l.value) - coalesce(max(s.discount), 0) as value, sum(l.cost) as cost,
           coalesce(max(s.discount), 0) as discount
    from l left join ph.sales s on l.kind = 'sale' and s.id = l.id
    group by l.kind, l.id, l.no, l.at
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to,
    'discount', (select coalesce(sum(d.discount), 0) from d),
    'rows', coalesce(
      case v_by
        when 'ticket' then (
          select jsonb_agg(jsonb_build_object(
                   'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                   'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                   'total', d.value, 'cost', d.cost, 'profit', d.value - d.cost) order by d.at, d.id)
          from d)
        when 'item' then (   -- زي فارما فلاي: بند الفاتورة في السطر
          select jsonb_agg(jsonb_build_object(
                   'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', l.type, 'customer', c.name,
                   'day', (l.at at time zone v_tz)::date, 'code', i.id, 'name', i.name_en,
                   'price', round(l.value / nullif(l.qty, 0) * i.pack_parts, 2), 'unit_cost', round(l.cost / nullif(l.qty, 0) * i.pack_parts, 2),
                   'packs', trunc(l.qty / i.pack_parts), 'units', l.qty - trunc(l.qty / i.pack_parts) * i.pack_parts,
                   'total', l.value, 'cost', l.cost, 'profit', l.value - l.cost,
                   'main_category', mc.name, 'category', ct.name_ar, 'supplier', su.name) order by l.at desc, l.id desc, l.lid)
          from l
          join ph.items i on i.id = l.item_id
          left join ph.customers c on c.id = l.customer_id
          left join ph.main_categories mc on mc.id = i.main_category_id
          left join ph.categories ct on ct.id = i.category_id
          left join ph.suppliers su on su.id = i.supplier_id)
        else (
          select jsonb_agg(to_jsonb(g) order by g.profit desc, g.code)
          from (select i.id as code, i.name_en as name, round(sum(l.qty) / i.pack_parts, 2) as packs, sum(l.value) as total,
                       sum(l.cost) as cost, sum(l.value) - sum(l.cost) as profit
                from l join ph.items i on i.id = l.item_id group by i.id, i.name_en, i.pack_parts) g)
      end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

create or replace function ph.report_money(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r     record;
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into r from ph.report_range(p);
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'head', case m.doc_type when 'sale' then 'مبيعات' when 'sale_return' then 'مرتجع مبيعات' when 'payment' then
                     case y.kind when 'from_customer' then 'استلام من عميل' when 'to_customer' then 'رد فلوس لعميل' else 'سداد مورد' end
                     when 'expense' then coalesce(ec.name, 'مصروف') when 'purchase' then 'مشتريات نقدي'
                     when 'transfer' then 'تحويل نقدية' when 'shift' then 'تسليم خزينة النقدية' when 'exchange' then 'تبادل بضائع'
                     when 'other' then case o.kind when 'owner_out' then 'سحب من صاحب المنشأة' when 'owner_in' then 'تمويل من صاحب المنشأة'
                                         else coalesce(oc.name, 'مقبوضات') end
                     else coalesce(nullif(regexp_replace(coalesce(m.note, ''), ' · .*$', ''), ''), 'خزينة') end,
           'party', case m.doc_type
                      when 'payment' then case when y.kind = 'to_supplier' then (select u.name from ph.suppliers u where u.id = y.party_id)
                                               else (select c.name from ph.customers c where c.id = y.party_id) end
                      when 'sale' then (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                      when 'sale_return' then (select c.name from ph.sale_returns s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                      when 'purchase' then (select u.name from ph.purchase_invoices v join ph.suppliers u on u.id = v.supplier_id where v.id = m.doc_id)
                      when 'exchange' then (select x.name from ph.exchanges x where x.id = m.doc_id)
                    end,
           'note', case when m.doc_type = 'import' then substring(m.note from ' · من فارما فلاي · (.*)$')
                        when m.doc_type = 'exchange' then null
                        else coalesce(m.note, e.note, y.note, o.note) end,
           'in', case when m.amount > 0 then m.amount else 0 end, 'out', case when m.amount < 0 then -m.amount else 0 end,
           'account', a.name, 'by', st.name) order by m.at, m.id), '[]'::jsonb))
  into v_res
  from ph.money_moves m
  join ph.cash_accounts a on a.id = m.account_id
  left join ph.payments y on m.doc_type = 'payment' and y.id = m.doc_id
  left join ph.expenses e on m.doc_type = 'expense' and e.id = m.doc_id
  left join ph.expense_categories ec on ec.id = e.category_id
  left join ph.cash_others o on m.doc_type = 'other' and o.id = m.doc_id
  left join ph.expense_categories oc on oc.id = o.category_id
  left join ph.staff st on st.user_id = m.by_user
  where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to;
  return v_res;
end $$;
