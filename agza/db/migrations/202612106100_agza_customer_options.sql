-- 202612106100_agza_customer_options — أجزا (2026-12-10): «خيارات عميل آجل» زي فارما فلاي (شباك CreditCustomerOption).
--   ph.customer_money: لوحة «المديونية» = «مبيعات غير مسددة» (فواتير الآجل والمرتجع الآجل اللي لسه ماتحصّلتش) و«رصيد بالحساب»
--     (اللي دفعه زيادة عن الفواتير دي) و«المديونية» (رصيده)، زي «خيارات مورد». للمالك والمدير بس.
--   ph.customer_lines: سطور مبيعات العميل بالأصناف: الآجلة الغير مسددة (unsettled = true) أو في فترة (from / to)،
--     للتقارير «مجمع بالأصناف» و«الحركة بالأصناف» و«تقرير الارباح». التكلفة بقانون التكلفة (آخر فاتورة شرا، زي ph.report_profit)
--     وبتظهر للمالك والمدير بس.
-- الرجوع: delete from ph.menu_rpcs where path in ('rpc/customer_money', 'rpc/customer_lines');
--         drop function ph.customer_money(bigint), ph.customer_lines(jsonb);

create function ph.customer_money(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager']) then (
    select jsonb_build_object('unsettled', u.v, 'balance', b.v, 'account', u.v - b.v)
    from (select coalesce(sum(l.amount), 0) as v from ph.party_ledger l
           where l.party_type = 'customer' and l.party_id = p_id and l.doc_type in ('sale', 'sale_return')
             and not exists (select 1 from ph.settled_sales x where x.doc_type = l.doc_type and x.doc_id = l.doc_id)) u,
         (select coalesce((select pb.balance from ph.party_balances pb where pb.party_type = 'customer' and pb.party_id = p_id), 0) as v) b)
  end
$$;

-- {"customer_id": 7, "unsettled": true}  أو  {"customer_id": 7, "from": "2026-12-01", "to": "2026-12-10"}  (أقصاه 5000 سطر، الأحدث الأول)
create function ph.customer_lines(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cust   bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_open   boolean := coalesce((p ->> 'unsettled')::boolean, false);
  v_tz     text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cost   boolean := ph.has_role(array['owner', 'manager']);
  r        record;
  v_res    jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if not exists (select 1 from ph.customers c where c.id = v_cust) then raise exception 'اختار العميل'; end if;
  select * into r from ph.report_range(p);
  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost, sl.id as lid
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.customer_id = v_cust and s.status = 'posted'
      and case when v_open then s.on_credit > 0 and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
               else s.at >= r.t_from and s.at < r.t_to end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -rl.value,
           -case when i.pass_through then rl.value
                 else round(rl.qty_units * case when rl.sale_line_id is not null then coalesce(slc.law_cost, sl.unit_cost, b.unit_cost, 0)
                                                else coalesce(ph.law_unit_cost(rl.item_id, x.business_day), b.unit_cost, 0) end, 2) end,
           rl.id
    from ph.sale_returns x
    join ph.sale_return_lines rl on rl.return_id = x.id
    join ph.items i on i.id = rl.item_id
    join ph.batches b on b.id = rl.batch_id
    left join ph.sale_lines sl on sl.id = rl.sale_line_id
    left join ph.sale_line_costs slc on slc.sale_line_id = rl.sale_line_id
    where x.customer_id = v_cust
      and case when v_open then x.refund = 'credit' and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale_return' and z.doc_id = x.id)
               else x.at >= r.t_from and x.at < r.t_to end
  ),
  t as (select * from l order by l.at desc, l.id desc, l.lid limit 5000)
  select jsonb_build_object('from', case when v_open then null else r.d_from end, 'to', case when v_open then null else r.d_to end,
    'n', (select count(*) from l), 'cost', v_cost,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
              'kind', case t.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'no', t.no,
              'day', (t.at at time zone v_tz)::date, 'time', to_char(t.at at time zone v_tz, 'HH24:MI'),
              'item_id', i.id, 'code', i.id, 'name', i.name_en, 'parts', i.pack_parts, 'qty', t.qty,
              'packs', trunc(t.qty / i.pack_parts), 'units', t.qty - trunc(t.qty / i.pack_parts) * i.pack_parts,
              'price', round(t.value / nullif(t.qty, 0) * i.pack_parts, 2), 'total', t.value,
              'cost', case when v_cost then t.cost end, 'profit', case when v_cost then t.value - t.cost end)
              order by t.at desc, t.id desc, t.lid)
            from t join ph.items i on i.id = t.item_id), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- بتتفتح من شاشة كروت العملاء بس، فمقفولة على اللي معاه القايمة دي (زي «تقرير كل المدينين»)
insert into ph.menu_rpcs (path, keys) values ('rpc/customer_money', '{creditcards,hdcards}'), ('rpc/customer_lines', '{creditcards,hdcards}');

revoke all on function ph.customer_money(bigint), ph.customer_lines(jsonb) from public, anon;
grant execute on function ph.customer_money(bigint), ph.customer_lines(jsonb) to authenticated;
