-- 202612092000_agza_item_history — أجزا (2026-12-09): شاشتين في كارت الصنف زي فارما فلاي (ItemData، المراجعة AGZA_GAPS_PF.md):
--   ph.item_moves(item, limit)  = «كارت الصنف لـــ…» [F8]: التاريخ والوقت، نوع العملية، رقم المستند، الكمية، الرصيد الكلى الجديد،
--                                 الرصيد الجديد للمخزن، المخزن، العميل / المورد، المستخدم. الأحدث فوق، 300 بالكتير (2000 لو طلب).
--   ph.item_purchases(item)     = «حركة مشتريات هذا الصنف» [F9]: رقم الفاتورة ورقمها عند المورد، التاريخ، المورد، العبوات، البونص،
--                                 سعر البيع، سعر التكلفة (للعلبة)، صافي التكلفة (بعد البونص)، صافي الخصم، الصلاحية. الفواتير المرحّلة بس.
--     التكاليف: المالك والمدير والصيدلي (الشاشة كمان بتشوف «الاطلاع على تكاليف الاصناف» في برنامج المستخدمين).
--   ph.adjust_item(q) بقى فيه «supplier» (المورد الأساسي): «تعديل المخزون» بيعرض فوق الجدول «سعر البيع» و«Primary Vendor» زي فارما فلاي.
-- الرجوع: drop function ph.item_moves(bigint, integer), ph.item_purchases(bigint); وph.adjust_item من 202612072100 تاني.

create function ph.item_moves(p_item bigint, p_limit integer default 300) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (
    select m.id, m.at, m.business_day, m.doc_type, m.doc_id, m.location_id, m.qty_units, m.by_user,
           sum(m.qty_units) over (order by m.at, m.id) as bal,
           sum(m.qty_units) over (partition by m.location_id order by m.at, m.id) as loc_bal
    from ph.stock_moves m
    where m.item_id = p_item
  ),
  l as (
    select * from m order by at desc, id desc limit least(greatest(coalesce(p_limit, 300), 1), 2000)
  ),
  z as (
    select coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo') as tz
  )
  select case when ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier']) then coalesce(jsonb_agg(jsonb_build_object(
           'at', to_char(l.at at time zone z.tz, 'YYYY-MM-DD HH24:MI'), 'day', l.business_day, 'type', l.doc_type,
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
comment on function ph.item_moves(bigint, integer) is 'كارت الصنف [F8] زي فارما فلاي: كل حركة بوقتها ومستندها ومخزنها والعميل أو المورد والمستخدم والرصيد بعدها (الكلى والمخزن)';
revoke all on function ph.item_moves(bigint, integer) from public, anon;
grant execute on function ph.item_moves(bigint, integer) to authenticated;

create function ph.item_purchases(p_item bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then coalesce((
    select jsonb_agg(x.j order by x.d desc, x.i desc, x.k desc)
    from (
      select pi.invoice_date as d, pi.id as i, pl.id as k, jsonb_build_object(
               'no', coalesce(pi.legacy_no, pi.no), 'doc_no', pi.supplier_doc_no, 'date', pi.invoice_date, 'supplier', su.name,
               'packs', pl.packs, 'bonus', pl.bonus_packs, 'price', pl.public_price,
               'cost', round(pl.cost_total / pl.packs, 2), 'net_cost', round(pl.cost_total / (pl.packs + pl.bonus_packs), 2),
               'discount', round(pl.real_discount * 100, 1), 'expiry', pl.expiry) as j
      from ph.purchase_invoice_lines pl
      join ph.purchase_invoices pi on pi.id = pl.invoice_id
      join ph.suppliers su on su.id = pi.supplier_id
      where pl.item_id = p_item and pi.status = 'posted'
      order by pi.invoice_date desc, pi.id desc, pl.id desc
      limit 300
    ) x), '[]'::jsonb) end
$$;
comment on function ph.item_purchases(bigint) is 'حركة مشتريات هذا الصنف [F9] زي فارما فلاي: آخر 300 سطر شرا مرحّل بالتكلفة والخصم والبونص والصلاحية';
revoke all on function ph.item_purchases(bigint) from public, anon;
grant execute on function ph.item_purchases(bigint) to authenticated;

-- «تعديل المخزون»: نفس 202612072100 + المورد الأساسي
create or replace function ph.adjust_item(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  ), loc as (
    select l.id from ph.locations l where l.is_default_sale order by l.id limit 1
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price, 'pack_parts', i.pack_parts,
    'active', i.active, 'track_stock', i.track_stock,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'onhand', coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = i.id and sb.location_id = (select id from loc)), 0),
    'has_expiry', case when exists (select 1 from ph.batches b where b.item_id = i.id and b.expiry is not null) then true
                       when exists (select 1 from ph.batches b where b.item_id = i.id) then false end,
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('expiry', x.expiry, 'qty', x.qty) order by x.expiry nulls last)
      from (select to_char(bt.expiry, 'YYYY-MM') as expiry, sum(sb.qty_units) as qty
            from ph.stock_balances sb join ph.batches bt on bt.id = sb.batch_id
            where sb.item_id = i.id and sb.location_id = (select id from loc)
            group by 1 having sum(sb.qty_units) <> 0) x), '[]'::jsonb))
  from hit h
  join ph.items i on i.id = h.id
  where ph.has_role(array['owner', 'manager'])
$$;