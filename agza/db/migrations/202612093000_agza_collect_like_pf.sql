-- 202612093000_agza_collect_like_pf — أجزا (2026-12-09): «تصفية مبيعات أجلة» زي فارما فلاي (frmCashCreditSalesEnd، قراية بس من البرنامج).
-- 1) «كشف حساب»: كل فواتير العميل ومرتجعاته (المسددة واللي لسه) من الأقدم للأحدث، وكل سطر «مسددة / غير مسددة»
--    (فارما فلاي: POSTickets where CustomerID = … order by ID ASC، و Collected). آخر 3000 زي customer_unsettled.
-- 2) «اظهار تقرير المبالغ المخصومة لهذا العميل»: خصومات التحصيل (فارما فلاي: CashFlow Operation 15 للعميل، الأحدث الأول)،
--    بالتاريخ والوقت والمبلغ والعميل والمستخدم والبيان. المنقول من فارما فلاي «خصم تحصيل (…)» واللي في أجزا «خصم تصفية ST-…».
-- الرجوع: drop function ph.customer_tickets(bigint), ph.customer_discounts(bigint);

create function ph.customer_tickets(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if not exists (select 1 from ph.customers where id = p_customer) then raise exception 'اختار العميل'; end if;
  with d as (
    select 'sale'::text as doc_type, s.id as doc_id, coalesce(s.legacy_no, s.no) as no, s.at,
           s.subtotal as value, s.discount, s.paid, s.on_credit as rest,
           exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id) as settled
    from ph.sales s
    where s.customer_id = p_customer and s.status = 'posted'
    union all
    select 'sale_return', r.id, coalesce(r.legacy_no, r.no), r.at, -r.total, 0,
           case when r.refund = 'credit' then 0 else -r.total end, case when r.refund = 'credit' then -r.total else 0 end,
           exists (select 1 from ph.settled_sales z where z.doc_type = 'sale_return' and z.doc_id = r.id)
    from ph.sale_returns r
    where r.customer_id = p_customer
  ),
  l as (select * from d order by at desc, doc_id desc limit 3000)
  select jsonb_build_object(
    'n', (select count(*) from d),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('doc_type', l.doc_type, 'doc_id', l.doc_id, 'no', l.no, 'day', (l.at at time zone v_tz)::date,
                                                          'time', to_char(l.at at time zone v_tz, 'HH24:MI'), 'value', l.value, 'discount', l.discount,
                                                          'paid', l.paid, 'rest', l.rest, 'settled', l.settled) order by l.at, l.doc_id) from l), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

create function ph.customer_discounts(p_customer bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if not exists (select 1 from ph.customers where id = p_customer) then raise exception 'اختار العميل'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('day', (g.at at time zone v_tz)::date, 'time', to_char(g.at at time zone v_tz, 'HH24:MI'),
                                                 'amount', -g.amount, 'customer', c.name, 'by', sf.name,
                                                 'note', coalesce(st.note, g.note)) order by g.at desc, g.id desc), '[]'::jsonb)
    from ph.party_ledger g
    join ph.customers c on c.id = g.party_id
    left join ph.settlements st on g.note like 'خصم تصفية %' and st.id = g.doc_id and st.party_type = 'customer'
    left join ph.staff sf on sf.user_id = coalesce(st.by_user, g.by_user)
    where g.party_type = 'customer' and g.party_id = p_customer and g.doc_type = 'adjust'
      and (g.note like 'خصم تصفية %' or g.note like 'خصم تحصيل%'));
end $$;

revoke all on function ph.customer_tickets(bigint), ph.customer_discounts(bigint) from public, anon;
grant execute on function ph.customer_tickets(bigint), ph.customer_discounts(bigint) to authenticated;
