-- 202612200200_agza_follow_wholesale — أجزا (2026-12-20): «متابعة مبيعات الجملة» (فارما فلاي): «متابعة المبيعات» بيختار «مبيعات الجملة» بس.
-- الرجوع: ph.sales_follow من 202612110600.
create or replace function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_boy  integer := nullif(p ->> 'boy_id', '')::integer;
  v_emp  integer := nullif(p ->> 'employee_id', '')::integer;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 2000), 1), 5000);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'open', 'delivery', 'return', 'wholesale') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.subtotal, s.total, s.paid + coalesce(o.got, 0) as paid, s.on_credit, s.discount, null::text as refund, s.by_user, s.note,
           s.open_name, case when s.open_kind = 'delivery' then 0 else s.unpaid - coalesce(o.got, 0) end as open_left,
           x.deliv, s.delivery_boy_id, s.delivered_at, case when s.open_kind = 'delivery' then s.unpaid - coalesce(o.got, 0) else 0 end as deliv_left,
           (select se.employee_id from ph.sale_employees se where se.sale_id = s.id) as employee_id
    from ph.sales s
    left join (select x.sale_id, sum(x.amount) as got from ph.sale_collections x group by 1) o on o.sale_id = s.id
    cross join lateral (select s.channel = 'delivery' or exists (select 1 from ph.delivery_sales ds where ds.sale_id = s.id) as deliv) x
    where s.status = 'posted' and v_kind <> 'return'
      and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or (not x.deliv and s.on_credit = 0 and s.unpaid - coalesce(o.got, 0) = 0))
      and (v_kind <> 'open' or (not x.deliv and s.unpaid - coalesce(o.got, 0) > 0))
      and (v_kind <> 'credit' or s.on_credit > 0)
      and (v_kind <> 'delivery' or x.deliv)
      and (v_kind <> 'wholesale' or exists (select 1 from ph.sale_wholesale w where w.sale_id = s.id))
      and (v_cust is null or s.customer_id = v_cust)
      and (v_boy is null or s.delivery_boy_id = v_boy)
      and (v_emp is null or exists (select 1 from ph.sale_employees se where se.sale_id = s.id and se.employee_id = v_emp))
      and (v_item is null or exists (select 1 from ph.sale_lines l where l.sale_id = s.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(s.no), v_q) > 0 or s.legacy_no = v_q)
    union all
    select 'return', r.id, r.no, r.legacy_no, r.at, r.business_day, r.customer_id,
           r.total, r.total, 0, 0, 0, r.refund, r.by_user, r.note, null, 0, false, null, null, 0,
           (select re.employee_id from ph.sale_return_employees re where re.return_id = r.id)
    from ph.sale_returns r
    where v_kind in ('all', 'return') and v_boy is null
      and r.business_day between v_from and v_to
      and (v_cust is null or r.customer_id = v_cust)
      and (v_emp is null or exists (select 1 from ph.sale_return_employees re where re.return_id = r.id and re.employee_id = v_emp))
      and (v_item is null or exists (select 1 from ph.sale_return_lines l where l.return_id = r.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(r.no), v_q) > 0 or r.legacy_no = v_q)
  ),
  cut as (
    select m.* from m order by m.at desc, m.id desc limit v_lim
  ),
  top as (
    select c.kind, c.id, c.no, c.legacy_no, c.at, c.day, c.customer_id, cu.name as customer, c.subtotal, c.total, c.paid, c.on_credit,
           c.discount, coalesce(x.items_discount, 0) as items_discount, c.refund, c.note, st.name as by_name, c.open_name, c.open_left,
           c.deliv as delivery, e.name as boy, c.delivered_at, c.deliv_left, em.name as emp
    from cut c
    left join ph.customers cu on cu.id = c.customer_id
    left join ph.staff st on st.user_id = c.by_user
    left join ph.employees e on e.id = c.delivery_boy_id
    left join ph.employees em on em.id = c.employee_id
    left join lateral (
      -- سعر السطر بعد العرض متخزن (unit_price = line_total / الكمية)، فقيمته قبل العرض = line_total / (1 − النسبة)
      select sum(greatest(round(l.line_total / (1 - l.offer_pct / 100), 2) - l.line_total, 0)) as items_discount
      from ph.sale_lines l
      where c.kind = 'sale' and l.sale_id = c.id and l.offer_pct > 0 and l.offer_pct < 100
    ) x on true
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_to, 'kind', v_kind, 'limit', v_lim,
    'n', count(*),
    'sales_n', count(*) filter (where m.kind = 'sale'),
    'sales_total', coalesce(sum(m.total) filter (where m.kind = 'sale'), 0),
    'on_credit', coalesce(sum(m.on_credit) filter (where m.kind = 'sale'), 0),
    'open_left', coalesce(sum(m.open_left) filter (where m.kind = 'sale'), 0),
    'deliv_left', coalesce(sum(m.deliv_left) filter (where m.kind = 'sale'), 0),
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at, t.id) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;
