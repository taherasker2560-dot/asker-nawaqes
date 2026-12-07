-- 202612071500_agza_sales_follow — أجزا المرحلة 3 (2026-12-07): شاشة «متابعة المبيعات» (Ctrl+M): قراية بس، مفيش كتابة.
-- sales_follow: فواتير البيع والمرتجعات في فترة (بيوم الصيدلية)، بفلتر النوع (نقدي / آجل / مرتجع) والعميل والصنف ورقم الفاتورة،
--   وإجمالي كل اللي طابق الفلتر + أحدث الصفوف (لحد 500). sale_follow_detail: سطور فاتورة أو مرتجع واحد وطرق الدفع.
-- المسموح: المالك والمدير والصيدلي (الكاشير مايشوفش مبيعات اليوم كلها).
-- الرجوع: drop function ph.sales_follow(jsonb); drop function ph.sale_follow_detail(text, bigint);

create function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 200), 1), 500);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'return') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.total, s.paid, s.on_credit, s.discount, null::text as refund, s.by_user
    from ph.sales s
    where s.status = 'posted' and v_kind <> 'return'
      and s.business_day between v_from and v_to
      and (v_kind <> 'cash' or s.on_credit = 0)
      and (v_kind <> 'credit' or s.on_credit > 0)
      and (v_cust is null or s.customer_id = v_cust)
      and (v_item is null or exists (select 1 from ph.sale_lines l where l.sale_id = s.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(s.no), v_q) > 0 or s.legacy_no = v_q)
    union all
    select 'return', r.id, r.no, r.legacy_no, r.at, r.business_day, r.customer_id,
           r.total, 0, 0, 0, r.refund, r.by_user
    from ph.sale_returns r
    where v_kind in ('all', 'return')
      and r.business_day between v_from and v_to
      and (v_cust is null or r.customer_id = v_cust)
      and (v_item is null or exists (select 1 from ph.sale_return_lines l where l.return_id = r.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(r.no), v_q) > 0 or r.legacy_no = v_q)
  ),
  top as (
    select m.kind, m.id, m.no, m.legacy_no, m.at, m.day, m.customer_id, c.name as customer, m.total, m.paid, m.on_credit,
           m.discount, m.refund, st.name as by_name
    from m
    left join ph.customers c on c.id = m.customer_id
    left join ph.staff st on st.user_id = m.by_user
    order by m.at desc, m.id desc
    limit v_lim
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_to, 'kind', v_kind, 'limit', v_lim,
    'n', count(*),
    'sales_n', count(*) filter (where m.kind = 'sale'),
    'sales_total', coalesce(sum(m.total) filter (where m.kind = 'sale'), 0),
    'on_credit', coalesce(sum(m.on_credit) filter (where m.kind = 'sale'), 0),
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at desc, t.id desc) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;
comment on function ph.sales_follow(jsonb) is 'شاشة متابعة المبيعات: الفواتير والمرتجعات في فترة بفلتر النوع والعميل والصنف والرقم، وإجماليها';
revoke all on function ph.sales_follow(jsonb) from public, anon;
grant execute on function ph.sales_follow(jsonb) to authenticated;

create function ph.sale_follow_detail(p_kind text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_kind = 'sale' then
    select jsonb_build_object(
      'kind', 'sale', 'id', s.id, 'no', s.no, 'legacy_no', s.legacy_no, 'at', s.at, 'day', s.business_day,
      'customer_id', s.customer_id, 'customer', c.name, 'by', st.name, 'channel', s.channel,
      'subtotal', s.subtotal, 'discount', s.discount, 'total', s.total, 'paid', s.paid, 'on_credit', s.on_credit,
      'note', s.note, 'rx_patient', s.rx_patient, 'rx_doctor', s.rx_doctor, 'rx_no', s.rx_no,
      'payments', coalesce((select jsonb_agg(jsonb_build_object('method', pm.name_ar, 'amount', sp.amount) order by pm.code)
                            from ph.sale_payments sp join ph.payment_methods pm on pm.code = sp.method where sp.sale_id = s.id), '[]'::jsonb),
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
                  'qty_units', l.qty_units, 'unit_price', l.unit_price, 'line_total', l.line_total, 'expiry', b.expiry,
                  'content_of', l.content_of) order by l.id)
                from ph.sale_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
                where l.sale_id = s.id), '[]'::jsonb))
    into v_res
    from ph.sales s
    left join ph.customers c on c.id = s.customer_id
    left join ph.staff st on st.user_id = s.by_user
    where s.id = p_id;
  elsif p_kind = 'return' then
    select jsonb_build_object(
      'kind', 'return', 'id', r.id, 'no', r.no, 'legacy_no', r.legacy_no, 'at', r.at, 'day', r.business_day,
      'customer_id', r.customer_id, 'customer', c.name, 'by', st.name, 'refund', r.refund, 'total', r.total,
      'sale_no', s.no,
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
                  'qty_units', l.qty_units, 'unit_price', null, 'line_total', l.value, 'expiry', b.expiry,
                  'content_of', null) order by l.id)
                from ph.sale_return_lines l join ph.items i on i.id = l.item_id left join ph.batches b on b.id = l.batch_id
                where l.return_id = r.id), '[]'::jsonb))
    into v_res
    from ph.sale_returns r
    left join ph.customers c on c.id = r.customer_id
    left join ph.staff st on st.user_id = r.by_user
    left join ph.sales s on s.id = r.sale_id
    where r.id = p_id;
  else
    raise exception 'نوع غلط: % (sale أو return)', p_kind;
  end if;
  return v_res;
end $$;
comment on function ph.sale_follow_detail(text, bigint) is 'شاشة متابعة المبيعات: سطور فاتورة بيع أو مرتجع وطرق دفعها';
revoke all on function ph.sale_follow_detail(text, bigint) from public, anon;
grant execute on function ph.sale_follow_detail(text, bigint) to authenticated;
