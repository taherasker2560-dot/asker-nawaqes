-- 202612107200_agza_edit_move_names — أجزا (2026-12-10): أسماء حركات التعديل في «تقرير حركة الأصناف» وحركة الصنف زي فارما فلاي (البند 395).
--   فارما فلاي بيسمّي حركة تعديل الفاتورة باللي حصل: «تعديل فاتورة مشتريات - اضافة صنف جديد» / «- حذف الصنف» / «- تعديل الصنف»،
--   وحركة تعديل الاشعار «تعديل مرتجع مشتريات». أجزا كان بيسمّيهم «مشتريات» / «مرتجع مشتريات» زي الفاتورة نفسها.
--   حركات التعديل في أجزا بتتكتب على نفس الفاتورة (doc_type = purchase) في نفس اللحظة اللي التعديل اتسجل فيها في السجل
--   (ph.purchase_edits / ph.purchase_return_edits: نفس now() في نفس العملية)، فـ ph.move_edit_op بتعرفها من السجل:
--     • أول حركة على تشغيلة السطر في الفاتورة = «اضافة صنف جديد»
--     • آخر حركة على التشغيلة وبالسالب والسطر مابقاش في الفاتورة = «حذف الصنف» (وحذف الفاتورة كلها نفس الاسم لكل سطر)
--     • غير كده = «تعديل الصنف»
--   النوع في التقرير زي ما هو (حركة المشتريات)، والحركات المنقولة من فارما فلاي زي ما هي.
-- الرجوع: drop function ph.move_edit_op(text, bigint, bigint, timestamptz, numeric) بعد ph.report_moves من 202612095700
--   وph.item_moves من 202612094800.

create function ph.move_edit_op(p_doc text, p_doc_id bigint, p_batch bigint, p_at timestamptz, p_qty numeric) returns text
language sql stable set search_path = '' as $$
  select case
    when p_doc = 'purchase' and exists (select 1 from ph.purchase_edits e where e.purchase_id = p_doc_id and e.at = p_at) then
      'تعديل فاتورة مشتريات - ' || case
        when not exists (select 1 from ph.stock_moves s where s.doc_type = 'purchase' and s.doc_id = p_doc_id and s.batch_id = p_batch and s.at < p_at)
          then 'اضافة صنف جديد'
        when p_qty < 0
         and not exists (select 1 from ph.stock_moves s where s.doc_type = 'purchase' and s.doc_id = p_doc_id and s.batch_id = p_batch and s.at > p_at)
         and not exists (select 1 from ph.purchase_invoice_lines l where l.invoice_id = p_doc_id and l.batch_id = p_batch)
          then 'حذف الصنف'
        else 'تعديل الصنف' end
    when p_doc = 'purchase_return' and exists (select 1 from ph.purchase_return_edits e where e.return_id = p_doc_id and e.at = p_at) then
      'تعديل مرتجع مشتريات'
  end
$$;
comment on function ph.move_edit_op(text, bigint, bigint, timestamptz, numeric) is
  'اسم حركة التعديل زي فارما فلاي («تعديل فاتورة مشتريات - …» / «تعديل مرتجع مشتريات»)، أو null لو الحركة مش من تعديل';
revoke all on function ph.move_edit_op(text, bigint, bigint, timestamptz, numeric) from public, anon;
grant execute on function ph.move_edit_op(text, bigint, bigint, timestamptz, numeric) to authenticated;

create or replace function ph.report_moves(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_kinds text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'kinds') x), '{}');
  v_item  bigint := nullif(p ->> 'item_id', '')::bigint;
  v_res   jsonb;
  v_n     bigint;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select * into r from ph.report_range(p);
  if not (v_kinds && '{sales,purchases,counts,adjust,waste,transfers,exchange,other,negative,manufacture}'::text[]) then
    raise exception 'علّم على نوع حركة واحد على الأقل';
  end if;

  select count(*) into v_n
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
   where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to and (v_item is null or m.item_id = v_item)
     and ph.move_kind(m.doc_type, a.reason, a.legacy_no) = any (v_kinds);
  if v_n > 20000 then raise exception 'الفترة دي فيها % حركة: صغّر الفترة أو شيل «حركة المبيعات»', v_n; end if;
  -- لكل صنف ليه حركة من الأنواع المطلوبة: كل حركاته من أول الفترة (بفهرس الصنف) في سلسلة واحدة، فالرصيد بعد كل حركة =
  -- رصيده دلوقتي ناقص اللي حصل بعدها (للصنف كله، وللمخزن بتاع الحركة لوحده)
  with picked as materialized (
    select x.item_id, coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = x.item_id), 0) as now_units
    from (select distinct s.item_id
          from ph.stock_moves s left join ph.stock_adjustments a on s.doc_type = 'adjust' and a.id = s.doc_id
          where s.business_day between r.d_from - 1 and r.d_to + 1 and s.at >= r.t_from and s.at < r.t_to
            and (v_item is null or s.item_id = v_item) and ph.move_kind(s.doc_type, a.reason, a.legacy_no) = any (v_kinds)) x
  ),
  loc_now as materialized (
    select sb.item_id, sb.location_id, sum(sb.qty_units) as units
    from ph.stock_balances sb where sb.item_id in (select picked.item_id from picked)
    group by sb.item_id, sb.location_id
  ),
  chain as materialized (
    select c.*, p.now_units - (sum(c.qty_units) over (partition by c.item_id order by c.at desc, c.id desc
                                                      rows between unbounded preceding and current row) - c.qty_units) as balance,
           coalesce(ln.units, 0) - (sum(c.qty_units) over (partition by c.item_id, c.location_id order by c.at desc, c.id desc
                                                          rows between unbounded preceding and current row) - c.qty_units) as loc_balance
    from picked p
    cross join lateral (select s.id, s.at, s.business_day, s.item_id, s.batch_id, s.location_id, s.qty_units, s.doc_type, s.doc_id, s.by_user
                        from ph.stock_moves s where s.item_id = p.item_id and s.at >= r.t_from) c
    left join loc_now ln on ln.item_id = c.item_id and ln.location_id = c.location_id
  ),
  m as (
    select c.*, ph.move_kind(c.doc_type, a.reason, a.legacy_no) as kind, coalesce(ph.move_edit_op(c.doc_type, c.doc_id, c.batch_id, c.at, c.qty_units), ph.move_op(c.doc_type, a.reason, a.legacy_no, c.qty_units)) as op
    from chain c left join ph.stock_adjustments a on c.doc_type = 'adjust' and a.id = c.doc_id
    where c.business_day between r.d_from - 1 and r.d_to + 1 and c.at < r.t_to
      and ph.move_kind(c.doc_type, a.reason, a.legacy_no) = any (v_kinds)
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'packs', trunc(m.qty_units / i.pack_parts), 'units', m.qty_units - trunc(m.qty_units / i.pack_parts) * i.pack_parts,
           'price', pr.price,
           'total', round(m.qty_units / i.pack_parts * coalesce(pr.price, 0), 2), 'expiry', b.expiry,
           'op', m.op,
           'balance_packs', trunc(m.balance / i.pack_parts),
           'balance_units', m.balance - trunc(m.balance / i.pack_parts) * i.pack_parts,
           'store_packs', trunc(m.loc_balance / i.pack_parts),
           'store_units', m.loc_balance - trunc(m.loc_balance / i.pack_parts) * i.pack_parts,
           'party', case when m.doc_type = 'sale' then (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'sale_return' then (select c.name from ph.sale_returns s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase' then (select u.name from ph.purchase_invoices s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase_return' then (select u.name from ph.purchase_returns s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'exchange' then (select e.name from ph.exchange_docs d join ph.exchanges e on e.id = d.exchange_id where d.id = m.doc_id)
                    end,
           'seller', st.name,
           'store', lo.name) order by m.at desc, m.id desc), '[]'::jsonb))
  into v_res
  from m
  join ph.items i on i.id = m.item_id
  join ph.locations lo on lo.id = m.location_id
  left join ph.batches b on b.id = m.batch_id
  -- سعر الصنف وقت الحركة: آخر تغيير سعر قبلها، وإلا سعر الدفعة ثم سعر الصنف
  cross join lateral (select coalesce((select pc.new_price from ph.price_changes pc
                                       where pc.item_id = m.item_id and pc.changed_at <= m.at and pc.new_price is not null
                                       order by pc.changed_at desc, pc.id desc limit 1),
                                      b.public_price, i.public_price) as price) pr
  left join ph.staff st on st.user_id = m.by_user;
  return v_res;
end $$;

create or replace function ph.item_moves(p_item bigint, p_limit integer default 300) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (
    select m.id, m.at, m.business_day, m.doc_type, m.doc_id, m.location_id, m.qty_units, m.by_user,
           coalesce(ph.move_edit_op(m.doc_type, m.doc_id, m.batch_id, m.at, m.qty_units), ph.move_op(m.doc_type, a.reason, a.legacy_no, m.qty_units)) as op,
           sum(m.qty_units) over (order by m.at, m.id) as bal,
           sum(m.qty_units) over (partition by m.location_id order by m.at, m.id) as loc_bal
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
    where m.item_id = p_item
  ),
  l as (
    select * from m order by at desc, id desc limit least(greatest(coalesce(p_limit, 300), 1), 2000)
  ),
  z as (
    select coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo') as tz
  )
  select case when ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier']) then coalesce(jsonb_agg(jsonb_build_object(
           'at', to_char(l.at at time zone z.tz, 'YYYY-MM-DD HH24:MI'), 'day', l.business_day, 'type', l.doc_type, 'op', l.op,
           'qty', l.qty_units, 'balance', l.bal, 'store_balance', l.loc_bal, 'store', loc.name,
           'no', d.no, 'party', d.party, 'user', st.name)
           order by l.at desc, l.id desc), '[]'::jsonb) end
  from l
  cross join z
  left join ph.locations loc on loc.id = l.location_id
  left join ph.staff st on st.user_id = l.by_user
  left join lateral (
    select coalesce(s.legacy_no, s.no) as no, c.name as party from ph.sales s left join ph.customers c on c.id = s.customer_id
    where l.doc_type = 'sale' and s.id = l.doc_id
    union all
    select coalesce(r.legacy_no, r.no), c.name from ph.sale_returns r left join ph.customers c on c.id = r.customer_id
    where l.doc_type = 'sale_return' and r.id = l.doc_id
    union all
    select coalesce(pi.legacy_no, pi.no), su.name from ph.purchase_invoices pi join ph.suppliers su on su.id = pi.supplier_id
    where l.doc_type = 'purchase' and pi.id = l.doc_id
    union all
    select pr.no, su.name from ph.purchase_returns pr join ph.suppliers su on su.id = pr.supplier_id
    where l.doc_type = 'purchase_return' and pr.id = l.doc_id
    union all
    select t.no, null from ph.transfers t where l.doc_type = 'transfer' and t.id = l.doc_id
    union all
    select k.no, null from ph.stock_counts k where l.doc_type = 'count' and k.id = l.doc_id
    limit 1
  ) d on true
$$;
