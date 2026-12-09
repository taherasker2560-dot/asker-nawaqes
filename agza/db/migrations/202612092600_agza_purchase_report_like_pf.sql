-- أجزا (2026-12-09): «تقرير المشتريات» زي فارما فلاي (ReportPurchases):
--   «بالأصناف»: العبوات والوحدات كل واحدة لوحدها، «تكلفة القطعة»، «القيمة البيعية»، «الربحية»، «الرصيد الحالى»
--   «مجمعة للاصناف» (by = item_sum): سطر لكل صنف بمجموعه وعدد فواتيره
-- نفس الدالة بتاعة 202612072500 بالظبط (الفواتير، الشركات)، والإضافة في الأصناف بس.
create or replace function ph.report_purchases(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_sup   integer := nullif(p ->> 'supplier_id', '')::integer;
  v_unp   boolean := coalesce((p ->> 'unpaid')::boolean, true);
  v_paid  boolean := coalesce((p ->> 'paid')::boolean, true);
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'invoice');
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_by not in ('invoice', 'supplier', 'item', 'item_sum') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with d as (
    select 'purchase'::text as kind, i.id, coalesce(i.supplier_doc_no, i.legacy_no, i.no) as no, i.invoice_date as day,
           i.supplier_id, coalesce(i.total, 0) as total, i.by_user,
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase' and s.doc_id = i.id) as settled
    from ph.purchase_invoices i
    where i.status = 'posted' and i.invoice_date between r.d_from and r.d_to and (v_sup is null or i.supplier_id = v_sup)
    union all
    select 'purchase_return', x.id, coalesce(x.credit_note_no, x.legacy_no, x.no),
           coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date),
           x.supplier_id, -coalesce(x.total, 0), x.by_user,
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase_return' and s.doc_id = x.id)
    from ph.purchase_returns x
    where x.status = 'posted' and (v_sup is null or x.supplier_id = v_sup)
      and coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date) between r.d_from and r.d_to
  ),
  f as (select d.* from d where case when d.settled then v_paid else v_unp end),
  -- سطور الأصناف (المرتجع بالسالب). q = الكمية بالعلبة (بالكسر)، cost = التكلفة، sale = الكمية + البونص × سعر البيع
  li as (
    select f.kind, f.id as doc, f.no, f.day, f.supplier_id, i.id as item_id, i.name_en, i.pack_parts as pp, l.packs as q, l.bonus_packs as bonus,
           l.public_price as price, round(coalesce(b.unit_cost * i.pack_parts, l.cost_total / nullif(l.packs + l.bonus_packs, 0)), 2) as unit_cost,
           l.cost_total as cost, round((l.packs + l.bonus_packs) * l.public_price, 2) as sale, l.expiry, l.id as lid
    from f join ph.purchase_invoice_lines l on f.kind = 'purchase' and l.invoice_id = f.id
    join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
    union all
    select f.kind, f.id, f.no, f.day, f.supplier_id, i.id, i.name_en, i.pack_parts, -(l.qty_units / i.pack_parts), 0,
           b.public_price, round(coalesce(b.unit_cost, 0) * i.pack_parts, 2),
           -coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)), -round(l.qty_units / i.pack_parts * b.public_price, 2), b.expiry, l.batch_id
    from f join ph.purchase_return_lines l on f.kind = 'purchase_return' and l.return_id = f.id
    join ph.batches b on b.id = l.batch_id join ph.items i on i.id = b.item_id
  ),
  sb as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb where sb.item_id in (select li.item_id from li) group by sb.item_id)
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(
    case v_by
      when 'invoice' then (
        select jsonb_agg(jsonb_build_object(
                 'no', f.no, 'day', f.day, 'kind', case f.kind when 'purchase' then 'مشتريات' else 'مرتجعات' end,
                 'supplier', s.name, 'total', f.total, 'settled', case when f.settled then 'مسددة' else 'غير مسددة' end, 'by', st.name)
               order by f.day, f.kind, f.id)
        from f join ph.suppliers s on s.id = f.supplier_id left join ph.staff st on st.user_id = f.by_user)
      when 'supplier' then (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select s.name as supplier, count(*) filter (where f.kind = 'purchase') as invoices,
                     count(*) filter (where f.kind = 'purchase_return') as returns, sum(f.total) as total
              from f join ph.suppliers s on s.id = f.supplier_id group by s.id, s.name) g)
      when 'item' then (
        select jsonb_agg(jsonb_build_object(
                 'no', li.no, 'day', li.day, 'kind', case li.kind when 'purchase' then 'مشتريات' else 'مرتجعات' end, 'supplier', s.name,
                 'code', li.item_id, 'name', li.name_en, 'packs', trunc(li.q), 'units', round((li.q - trunc(li.q)) * li.pp), 'bonus', li.bonus,
                 'price', li.price, 'unit_cost', li.unit_cost, 'total', li.cost, 'sale_value', li.sale,
                 'profit', case when li.sale <> 0 then round((li.sale - li.cost) / li.sale * 100, 2) end,
                 'balance_packs', trunc(coalesce(sb.units, 0) / li.pp), 'balance_units', coalesce(sb.units, 0) - trunc(coalesce(sb.units, 0) / li.pp) * li.pp,
                 'expiry', li.expiry)
               order by li.day, li.no, li.lid)
        from li join ph.suppliers s on s.id = li.supplier_id left join sb on sb.item_id = li.item_id)
      else (
        select jsonb_agg(jsonb_build_object(
                 'code', g.item_id, 'name', g.name_en, 'packs', trunc(g.q), 'units', round((g.q - trunc(g.q)) * g.pp), 'bonus', g.bonus,
                 'total', g.cost, 'sale_value', g.sale, 'profit', case when g.sale <> 0 then round((g.sale - g.cost) / g.sale * 100, 2) end,
                 'balance_packs', trunc(coalesce(sb.units, 0) / g.pp), 'balance_units', coalesce(sb.units, 0) - trunc(coalesce(sb.units, 0) / g.pp) * g.pp,
                 'invoices', g.docs)
               order by g.name_en, g.item_id)
        from (select li.item_id, li.name_en, li.pp, sum(li.q) as q, sum(li.bonus) as bonus, sum(li.cost) as cost, sum(li.sale) as sale,
                     count(distinct li.doc) filter (where li.kind = 'purchase') as docs
              from li group by li.item_id, li.name_en, li.pp) g
        left join sb on sb.item_id = g.item_id)
    end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

revoke all on function ph.report_purchases(jsonb) from public, anon;
grant execute on function ph.report_purchases(jsonb) to authenticated;
