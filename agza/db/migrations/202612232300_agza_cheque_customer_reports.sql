-- 202612232300_agza_cheque_customer_reports — أجزا (2026-12-23)، من تجربة شاشات العملاء والخزنة:
--   1) ph.cheque_cancel: الفواتير اللي الشيك صفّاها ترجع «لسه» مع رجوع المديونية (العميل والمورد). الخصم اللي اتعمل مع التصفية بيفضل على الحساب زي ما كان.
--   2) ph.customer_lines: خصم الفاتورة موزع على سطورها في «discount»، و«profit» بعده (كان الربح من غير خصم الفاتورة). «total» و«price» زي ما هما للكشوف.
--   3) ph.debtors_report: العميل المحذوف اللي لسه عليه فلوس بيفضل في «كل المدينين» ("off": true) وفي مجموعهم.
-- الرجوع: الدوال التلاتة من 202612108200 و202612106100 و202612071900.

CREATE OR REPLACE FUNCTION ph.cheque_cancel(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c ph.cheques;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into c from ph.cheques where id = p_id for update;
  if not found then raise exception 'الشيك ده مش موجود'; end if;
  if c.status = 'cancelled' then raise exception 'الشيك ده اتلغى قبل كده'; end if;
  if c.status = 'collected' then raise exception 'الشيك ده اتصرف يوم %: مايتلغيش', to_char(c.collected_at at time zone 'Africa/Cairo', 'DD/MM/YYYY'); end if;
  insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id, note)
  values (case when c.direction = 'out' then 'supplier' else 'customer' end, c.party_id, c.amount, 'adjust', c.id, 'الغاء الشيك رقم ' || c.cheque_no);
  -- الفواتير اللي الشيك ده صفّاها ترجع «لسه»: كانت بتفضل مسددة والمديونية راجعة، ومابتظهرش في التصفية تاني (2026-12-23)
  if c.direction = 'out' then
    delete from ph.settled_purchases z using ph.settlements st
    where st.payment_id = c.payment_id and st.party_type = 'supplier' and z.at = st.at
      and case z.doc_type when 'purchase' then exists (select 1 from ph.purchase_invoices i where i.id = z.doc_id and i.supplier_id = c.party_id)
                          else exists (select 1 from ph.purchase_returns r where r.id = z.doc_id and r.supplier_id = c.party_id) end;
  else
    delete from ph.settled_sales z using ph.settlements st
    where st.payment_id = c.payment_id and st.party_type = 'customer' and z.settlement_id = st.id;
  end if;
  update ph.cheques set status = 'cancelled', cancelled_at = now() where id = c.id returning * into c;
  return ph.cheque_json(c);
end $function$;

CREATE OR REPLACE FUNCTION ph.customer_lines(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
           coalesce(round(sl.line_total * s.discount / nullif(s.subtotal, 0), 2), 0) as disc,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost, sl.id as lid
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.customer_id = v_cust and s.status = 'posted'
      and case when v_open then s.on_credit > 0 and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)
               else s.at >= r.t_from and s.at < r.t_to end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, rl.item_id, -rl.qty_units, -rl.value, 0,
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
              'discount', t.disc, 'cost', case when v_cost then t.cost end, 'profit', case when v_cost then t.value - t.disc - t.cost end)
              order by t.at desc, t.id desc, t.lid)
            from t join ph.items i on i.id = t.item_id), '[]'::jsonb))
  into v_res;
  return v_res;
end $function$;

CREATE OR REPLACE FUNCTION ph.debtors_report()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (
    select jsonb_build_object('rows', coalesce(jsonb_agg(to_jsonb(x) order by x.name, x.id), '[]'::jsonb),
                              'n', count(*), 'total', coalesce(sum(x.balance), 0))
    from (select c.id, coalesce(c.legacy_id, c.id::text) as code, c.name, ph.show_phone(c.phone) as phone, coalesce(b.balance, 0) as balance, not c.active as off
          from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
          where c.is_credit and (c.active or coalesce(b.balance, 0) <> 0)) x);
end $function$;
