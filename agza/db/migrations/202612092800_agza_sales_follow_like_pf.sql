-- 202612092800_agza_sales_follow_like_pf — أجزا (2026-12-09): «متابعة المبيعات» زي فارما فلاي (frmPOSMonitor). قراية بس.
-- 1) الفواتير من الأقدم للأحدث (فارما فلاي: order by POSTickets.ID ASC) ولحد 5000 (الافتراضي 2000) بدل أحدث 200؛
--    لو اللي طابق أكتر من الحد بيرجع آخر الحد منه، برضه من الأقدم للأحدث.
-- 2) كل فاتورة معاها: قبل الخصم (subtotal)، خصم الأصناف (العروض على السطور = قيمة السطر قبل العرض − بعده، فارما فلاي DiscountOnItems؛
--    سعر السطر المتخزن بعد العرض، فاللي قبله بيتحسب من النسبة)
--    والمذكرة (xMemo). نسبة خصم الفاتورة والنسبة الكلية بتتحسب في الشاشة من دول.
-- 3) سطور الفاتورة معاها نسبة خصم الصنف (offer_pct، فارما فلاي posItems.Discount).
-- الرجوع: نسخة 202612071500 من ph.sales_follow، ونسخة 202612091600 من ph.sale_follow_detail.

create or replace function ph.sales_follow(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := coalesce(nullif(p ->> 'from', '')::date, ph.business_day());
  v_to   date := coalesce(nullif(p ->> 'to', '')::date, coalesce(nullif(p ->> 'from', '')::date, ph.business_day()));
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'all');
  v_cust bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_item bigint := nullif(p ->> 'item_id', '')::bigint;
  v_q    text := upper(nullif(btrim(coalesce(p ->> 'q', '')), ''));
  v_lim  integer := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 2000), 1), 5000);
  v_tmp  date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_kind not in ('all', 'cash', 'credit', 'return') then raise exception 'نوع الفاتورة مش معروف: %', v_kind; end if;
  if v_to < v_from then v_tmp := v_from; v_from := v_to; v_to := v_tmp; end if;

  with m as (
    select 'sale'::text as kind, s.id, s.no, s.legacy_no, s.at, s.business_day as day, s.customer_id,
           s.subtotal, s.total, s.paid, s.on_credit, s.discount, null::text as refund, s.by_user, s.note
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
           r.total, r.total, 0, 0, 0, r.refund, r.by_user, r.note
    from ph.sale_returns r
    where v_kind in ('all', 'return')
      and r.business_day between v_from and v_to
      and (v_cust is null or r.customer_id = v_cust)
      and (v_item is null or exists (select 1 from ph.sale_return_lines l where l.return_id = r.id and l.item_id = v_item))
      and (v_q is null or strpos(upper(r.no), v_q) > 0 or r.legacy_no = v_q)
  ),
  cut as (
    select m.* from m order by m.at desc, m.id desc limit v_lim
  ),
  top as (
    select c.kind, c.id, c.no, c.legacy_no, c.at, c.day, c.customer_id, cu.name as customer, c.subtotal, c.total, c.paid, c.on_credit,
           c.discount, coalesce(x.items_discount, 0) as items_discount, c.refund, c.note, st.name as by_name
    from cut c
    left join ph.customers cu on cu.id = c.customer_id
    left join ph.staff st on st.user_id = c.by_user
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
    'returns_n', count(*) filter (where m.kind = 'return'),
    'returns_total', coalesce(sum(m.total) filter (where m.kind = 'return'), 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(t) order by t.at, t.id) from top t), '[]'::jsonb))
  into v_res
  from m;
  return v_res;
end $$;

-- نفس 202612091600 + نسبة خصم الصنف على سطور البيع
create or replace function ph.sale_follow_detail(p_kind text, p_id bigint) returns jsonb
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
                  'content_of', l.content_of, 'offer_pct', l.offer_pct) order by l.id)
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
      'customer_id', r.customer_id, 'customer', c.name, 'by', st.name, 'refund', r.refund, 'total', r.total, 'note', r.note,
      'sale_no', s.no,
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                  'item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'unit_name', i.unit_name,
                  'qty_units', l.qty_units, 'unit_price', null, 'line_total', l.value, 'expiry', b.expiry,
                  'content_of', null, 'offer_pct', null) order by l.id)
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
