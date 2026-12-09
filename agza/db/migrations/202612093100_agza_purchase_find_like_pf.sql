-- أجزا (2026-12-09): «بحث» في «فواتير مشتريات» و«مرتجع مشتريات» زي فارما فلاي (cmdFind ← frmPurchaseInvoiceResult)، و«طباعة الفاتورة».
--   ph.purchase_find(p): بكود الفاتورة (رقم فاتورة المورد / رقم الاشعار) بالظبط زي فارما فلاي («Select id from PurchaseInvoices Where inv_code =»)
--     أو برقمنا؛ لو مفيش: اللي فيها جزء من الكود؛ ولو الكود فاضي: آخر الفواتير. النتيجة زي «Invoice ID / Vendor Name / Date / Value».
--   ph.purchase_view(p_kind, p_id): رأس الفاتورة وسطورها للعرض والطباعة (السطر اللي رجع على الفاتورة «−» متعلّم).
--   الصلاحية زي الشاشات: الفواتير للمالك والمدير والصيدلي، والمرتجع للمالك والمدير.
-- الرجوع: drop function ph.purchase_view(text, bigint), ph.purchase_find(jsonb);

create function ph.purchase_find(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind  text := coalesce(nullif(p ->> 'kind', ''), 'purchase');
  v_q     text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_sup   integer := nullif(p ->> 'supplier_id', '')::integer;
  v_like  text;
  v_how   text;
  v_rows  jsonb;
begin
  if v_kind = 'purchase' then perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  elsif v_kind = 'purchase_return' then perform ph.require_role(array['owner', 'manager']);
  else raise exception 'نوع مش معروف: %', v_kind;
  end if;
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';

  for v_how in select unnest(case when v_q is null then array['last'] else array['exact', 'part'] end) loop
    with d as (
      select i.id, coalesce(i.supplier_doc_no, i.legacy_no, i.no) as code, i.no as our_no, i.invoice_date as day,
             i.supplier_id, coalesce(i.total, 0) as value
      from ph.purchase_invoices i
      where v_kind = 'purchase' and i.status = 'posted' and (v_sup is null or i.supplier_id = v_sup)
      union all
      select x.id, coalesce(x.credit_note_no, x.legacy_no, x.no), x.no,
             coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date), x.supplier_id, coalesce(x.total, 0)
      from ph.purchase_returns x
      where v_kind = 'purchase_return' and x.status = 'posted' and (v_sup is null or x.supplier_id = v_sup)
    ), hit as (
      select d.* from d
      where v_how = 'last'
         or (v_how = 'exact' and (lower(d.code) = lower(v_q) or lower(coalesce(d.our_no, '')) = lower(v_q)))
         or (v_how = 'part' and (d.code ilike v_like escape '\' or coalesce(d.our_no, '') ilike v_like escape '\'))
      order by d.day desc, d.id desc
      limit 50
    )
    select jsonb_agg(jsonb_build_object('id', h.id, 'code', h.code, 'our_no', h.our_no, 'day', h.day,
                                        'supplier_id', h.supplier_id, 'supplier', s.name, 'value', h.value) order by h.day desc, h.id desc)
      into v_rows
    from hit h join ph.suppliers s on s.id = h.supplier_id;
    exit when v_rows is not null;
  end loop;
  return jsonb_build_object('how', case when v_rows is null then 'none' else v_how end, 'rows', coalesce(v_rows, '[]'::jsonb));
end $$;
comment on function ph.purchase_find(jsonb) is '«بحث» في شاشة الشرا والمرتجع: بكود الفاتورة بالظبط زي فارما فلاي، وبعدين جزء منه، وفاضي = آخر الفواتير';

create function ph.purchase_view(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if p_kind = 'purchase' then
    perform ph.require_role(array['owner', 'manager', 'pharmacist']);
    select jsonb_build_object(
      'kind', 'purchase', 'id', i.id, 'code', coalesce(i.supplier_doc_no, i.legacy_no, i.no), 'our_no', i.no, 'day', i.invoice_date,
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'note', i.note, 'by', st.name,
      'at', to_char(i.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(i.total, 0), 'adjust', i.header_adjust, 'paid', i.paid_amount,
      'settled', exists (select 1 from ph.settled_purchases x where x.doc_type = 'purchase' and x.doc_id = i.id),
      'return_no', (select coalesce(r.credit_note_no, r.no) from ph.purchase_returns r where r.purchase_id = i.id and r.status = 'posted' order by r.id limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'packs', l.packs, 'bonus', l.bonus_packs, 'price', l.public_price,
                 'disc', case when l.packs * l.public_price > 0 then round(100 * (1 - l.cost_total / (l.packs * l.public_price)), 4) end,
                 'cost', round(l.cost_total / l.packs, 3), 'total', l.cost_total, 'expiry', l.expiry,
                 'returned', exists (select 1 from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                     where r.purchase_id = i.id and rl.batch_id = l.batch_id)) order by l.id)
        from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id
        where l.invoice_id = i.id), '[]'::jsonb))
      into v
    from ph.purchase_invoices i
    join ph.suppliers s on s.id = i.supplier_id
    left join ph.locations lo on lo.id = i.location_id
    left join ph.staff st on st.user_id = i.by_user
    where i.id = p_id and i.status = 'posted';
  elsif p_kind = 'purchase_return' then
    perform ph.require_role(array['owner', 'manager']);
    select jsonb_build_object(
      'kind', 'purchase_return', 'id', x.id, 'code', coalesce(x.credit_note_no, x.legacy_no, x.no), 'our_no', x.no,
      'day', coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date),
      'supplier', s.name, 'supplier_no', s.legacy_id, 'location', lo.name, 'by', st.name,
      'at', to_char(x.created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
      'total', coalesce(x.total, 0), 'adjust', x.header_adjust,
      'settled', exists (select 1 from ph.settled_purchases y where y.doc_type = 'purchase_return' and y.doc_id = x.id),
      'purchase_no', (select coalesce(pi.supplier_doc_no, pi.no) from ph.purchase_invoices pi where pi.id = x.purchase_id),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'expiry', b.expiry, 'units', l.qty_units, 'parts', it.pack_parts, 'unit_name', it.unit_name,
                 'packs', round(l.qty_units / it.pack_parts, 2), 'price', b.public_price,
                 'disc', case when l.qty_units * b.public_price > 0
                              then round(100 * (1 - coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) / (l.qty_units / it.pack_parts * b.public_price)), 4) end,
                 'total', coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2))) order by it.name_en, b.expiry)
        from ph.purchase_return_lines l join ph.batches b on b.id = l.batch_id join ph.items it on it.id = b.item_id
        where l.return_id = x.id), '[]'::jsonb))
      into v
    from ph.purchase_returns x
    join ph.suppliers s on s.id = x.supplier_id
    left join ph.locations lo on lo.id = x.location_id
    left join ph.staff st on st.user_id = x.by_user
    where x.id = p_id and x.status = 'posted';
  else
    raise exception 'نوع مش معروف: %', p_kind;
  end if;
  return v;
end $$;
comment on function ph.purchase_view(text, bigint) is 'فاتورة شرا أو اشعار مرتجع محفوظ بسطوره: للعرض و«طباعة الفاتورة»';

revoke all on function ph.purchase_find(jsonb) from public, anon;
revoke all on function ph.purchase_view(text, bigint) from public, anon;
grant execute on function ph.purchase_find(jsonb) to authenticated;
grant execute on function ph.purchase_view(text, bigint) to authenticated;
