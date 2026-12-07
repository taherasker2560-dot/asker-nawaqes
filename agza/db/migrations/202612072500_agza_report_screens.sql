-- 202612072500_agza_report_screens — أجزا (2026-12-07): قايمة «تقارير» زي فارما فلاي: دوال قراية بس، مفيش ولا كتابة.
-- كل دالة بترجّع {rows:[...]} (أو months للمقارنة)، والشاشة (agza/app/reports.js) بتعرضهم في شاشة نتيجة واحدة.
-- التاريخ والوقت في تقارير المبيعات وحركة الأصناف والمصروفات = ساعة الصيدلية (مش «يوم الصيدلية»)، زي فارما فلاي.
-- الربح في «أرباح المبيعات» على قانون التكلفة (آخر شرا)، و«أصناف متنوعة» ربحها صفر.
-- المسموح: المبيعات والصلاحية والأصناف والحركة للمالك والمدير والصيدلي؛ المشتريات وأي رقم فيه تكلفة أو ربح أو خزنة للمالك والمدير.
-- الرجوع: drop function ph.report_range(jsonb), ph.report_sales(jsonb), ph.report_purchases(jsonb), ph.report_expiry(date),
--   ph.report_unsold(integer), ph.report_items(), ph.report_moves(jsonb), ph.report_stock(text), ph.report_profit(jsonb),
--   ph.report_money(jsonb), ph.report_ratio(integer), ph.move_kind(text, text, text);

-- من / إلى بساعة الصيدلية: {from, to, from_time, to_time}. الفاضي = النهارده كله
create function ph.report_range(p jsonb, out t_from timestamptz, out t_to timestamptz, out d_from date, out d_to date)
language plpgsql stable set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_now date := (now() at time zone v_tz)::date;
  v_tmp date;
begin
  d_from := coalesce(nullif(p ->> 'from', '')::date, v_now);
  d_to := coalesce(nullif(p ->> 'to', '')::date, d_from);
  if d_to < d_from then v_tmp := d_from; d_from := d_to; d_to := v_tmp; end if;
  t_from := (d_from + coalesce(nullif(p ->> 'from_time', '')::time, '00:00')) at time zone v_tz;
  t_to := (d_to + coalesce(nullif(p ->> 'to_time', '')::time, '23:59') + interval '1 minute') at time zone v_tz;
end $$;
revoke all on function ph.report_range(jsonb) from public, anon, authenticated;

-- «تقرير المبيعات»: فاتورة في السطر (أو سطر لكل صنف، أو لكل فئة تصنيف). المرتجع بالسالب.
create function ph.report_sales(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r       record;
  v_tz    text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_cash  boolean := coalesce((p ->> 'cash')::boolean, true);
  v_deliv boolean := coalesce((p ->> 'delivery')::boolean, true);
  v_cred  boolean := coalesce((p ->> 'credit')::boolean, true);
  v_sales boolean := coalesce((p ->> 'sales')::boolean, true);
  v_ret   boolean := coalesce((p ->> 'returns')::boolean, true);
  v_paid  boolean := coalesce((p ->> 'paid')::boolean, true);
  v_unp   boolean := coalesce((p ->> 'unpaid')::boolean, true);
  v_cust  bigint := nullif(p ->> 'customer_id', '')::bigint;
  v_by    text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_res   jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_by not in ('ticket', 'item', 'category') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with d as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, s.customer_id, s.by_user,
           case when s.channel = 'delivery' then 'توصيل' when s.on_credit > 0 then 'آجلة' else 'نقدية' end as type,
           s.subtotal as total, s.discount, s.paid, s.on_credit as remaining
    from ph.sales s
    where v_sales and s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
      and (v_cust is null or s.customer_id = v_cust)
      and case when s.channel = 'delivery' then v_deliv when s.on_credit > 0 then v_cred else v_cash end
      and case when s.on_credit > 0 then v_unp else v_paid end
    union all
    select 'return', x.id, coalesce(x.legacy_no, x.no), x.at, x.customer_id, x.by_user,
           case when x.refund = 'credit' then 'آجلة' else 'نقدية' end,
           -coalesce(g.gross, x.total), x.total - coalesce(g.gross, x.total),   -- المرتجع اللي عليه خصم: زي البيع، الإجمالي وبعده الخصم
           case when x.refund = 'cash' then -x.total else 0 end, case when x.refund = 'credit' then -x.total else 0 end
    from ph.sale_returns x
    left join lateral (select sum(rl.value) as gross from ph.sale_return_lines rl where rl.return_id = x.id) g on true
    where v_ret and x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
      and (v_cust is null or x.customer_id = v_cust)
      and case when x.refund = 'credit' then v_cred and v_unp else v_cash and v_paid end
  ),
  l as (   -- السطور (للعرض بالأصناف أو بالفئة)
    select d.kind, d.id, d.no, d.at, sl.item_id, sl.qty_units as qty, sl.line_total as value, sl.id as lid
    from d join ph.sale_lines sl on d.kind = 'sale' and sl.sale_id = d.id
    where v_by <> 'ticket'
    union all
    select d.kind, d.id, d.no, d.at, rl.item_id, -rl.qty_units, -rl.value, rl.id
    from d join ph.sale_return_lines rl on d.kind = 'return' and rl.return_id = d.id
    where v_by <> 'ticket'
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(
    case v_by
      when 'ticket' then (
        select jsonb_agg(jsonb_build_object(
                 'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end, 'type', d.type,
                 'customer_code', coalesce(c.legacy_id, c.id::text), 'customer', c.name,
                 'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                 'total', d.total, 'discount', d.discount, 'paid', d.paid, 'remaining', d.remaining, 'by', st.name)
               order by d.at, d.id)
        from d left join ph.customers c on c.id = d.customer_id left join ph.staff st on st.user_id = d.by_user)
      when 'item' then (
        select jsonb_agg(jsonb_build_object(
                 'no', l.no, 'kind', case l.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                 'day', (l.at at time zone v_tz)::date, 'time', to_char(l.at at time zone v_tz, 'HH24:MI'),
                 'code', i.id, 'name', i.name_en, 'packs', round(l.qty / i.pack_parts, 2), 'total', l.value)
               order by l.at, l.id, l.lid)
        from l join ph.items i on i.id = l.item_id)
      else (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select coalesce(c.name_ar, 'غير مخصص') as category, round(sum(l.qty / i.pack_parts), 2) as packs, sum(l.value) as total,
                     count(distinct (l.kind, l.id)) as tickets
              from l join ph.items i on i.id = l.item_id left join ph.categories c on c.id = i.category_id
              group by 1) g)
    end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- «تقرير المشتريات»: بتاريخ الفاتورة. المرتجع بالسالب. إجمالي الفاتورة (total) شايل اللي على رأسها (header_adjust) خلاص. «مسددة» = متعلّم عليها في ph.settled_purchases
create function ph.report_purchases(p jsonb) returns jsonb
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
  if v_by not in ('invoice', 'supplier', 'item') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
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
  f as (select d.* from d where case when d.settled then v_paid else v_unp end)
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
      else (
        select jsonb_agg(to_jsonb(g) order by g.day, g.no, g.lid)
        from (select f.no, f.day, 'مشتريات' as kind, s.name as supplier, i.id as code, i.name_en as name, l.packs, l.bonus_packs as bonus,
                     l.public_price as price, l.cost_total as total, l.expiry, l.id as lid
              from f join ph.purchase_invoice_lines l on f.kind = 'purchase' and l.invoice_id = f.id
              join ph.items i on i.id = l.item_id join ph.suppliers s on s.id = f.supplier_id
              union all
              select f.no, f.day, 'مرتجعات', s.name, i.id, i.name_en, -round(l.qty_units / i.pack_parts, 2), 0,
                     b.public_price, -coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)), b.expiry, l.batch_id
              from f join ph.purchase_return_lines l on f.kind = 'purchase_return' and l.return_id = f.id
              join ph.batches b on b.id = l.batch_id join ph.items i on i.id = b.item_id join ph.suppliers s on s.id = f.supplier_id) g)
    end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- «تقرير انتهاء الصلاحية»: اللي صلاحيته قبل أول الشهر المختار وعليه رصيد (كل المخازن)
create function ph.report_expiry(p_before date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if p_before is null then raise exception 'اختار السنة والشهر'; end if;
  select jsonb_build_object('before', p_before, 'rows', coalesce(jsonb_agg(to_jsonb(g) order by g.name, g.expiry), '[]'::jsonb))
  into v_res
  from (
    select i.id as code, i.name_en as name, i.name_ar as name_ar, coalesce(b.public_price, i.public_price) as price, b.expiry,
           floor(sum(sb.qty_units) / i.pack_parts) as packs,
           sum(sb.qty_units) - floor(sum(sb.qty_units) / i.pack_parts) * i.pack_parts as units,
           round(sum(sb.qty_units) / i.pack_parts * coalesce(b.public_price, i.public_price, 0), 2) as value, s.name as supplier
    from ph.stock_balances sb
    join ph.batches b on b.id = sb.batch_id
    join ph.items i on i.id = sb.item_id
    left join ph.suppliers s on s.id = i.supplier_id
    where sb.qty_units > 0 and b.expiry < p_before
    group by i.id, i.name_en, i.name_ar, i.pack_parts, i.public_price, b.public_price, b.expiry, s.name
  ) g;
  return v_res;
end $$;

-- «أصناف لم تباع منذ…؟»: عليه رصيد وما اتباعش من كام يوم (حتى لو عمره ما اتباع)
create function ph.report_unsold(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb; v_since date;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_days is null or p_days < 1 or p_days > 3650 then raise exception 'عدد الأيام من 1 لـ 3650'; end if;
  v_since := ph.business_day() - p_days;
  with o as (
    select sb.item_id, sum(sb.qty_units) as units,
           sum(sb.qty_units * coalesce(b.public_price, 0)) as pub_units, sum(sb.qty_units * coalesce(b.unit_cost, 0)) as cost
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  sold as (
    select distinct sl.item_id from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
    where s.status = 'posted' and s.business_day > v_since
  )
  select jsonb_build_object('days', p_days, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'price', i.public_price, 'packs', round(o.units / i.pack_parts, 2),
           'value', round(o.pub_units / i.pack_parts, 2),
           'cost', round(coalesce(ph.law_unit_cost(i.id, ph.business_day()) * o.units, o.cost), 2),
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص')) order by i.name_en), '[]'::jsonb))
  into v_res
  from o join ph.items i on i.id = o.item_id
  left join sold on sold.item_id = o.item_id
  left join ph.suppliers s on s.id = i.supplier_id
  left join ph.categories c on c.id = i.category_id
  where sold.item_id is null and i.track_stock;
  return v_res;
end $$;

-- «تقرير الأصناف»: كل الأصناف الشغالة
create function ph.report_items() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_array(i.id, i.name_en, i.name_ar, i.public_price, s.name) order by i.id), '[]'::jsonb))
  into v_res
  from ph.items i left join ph.suppliers s on s.id = i.supplier_id
  where i.active;
  return v_res;
end $$;

-- «تقرير حركة الأصناف»: من دفتر حركة المخزون، بالأنواع اللي اتعلّم عليها. الرصيد الجديد = رصيد الصنف كله بعد الحركة.
-- نوع الحركة: مستند التعديل بيتفرّق بسببه (جرد، تحويل، هالك)، و«متنوعات» = رصيد أول المدة وفروق النقل من فارما فلاي
create function ph.move_kind(p_doc text, p_reason text, p_legacy text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_doc in ('sale', 'sale_return') then 'sales'
    when p_doc in ('purchase', 'purchase_return') then 'purchases'
    when p_doc = 'count' or p_reason = 'count' then 'counts'
    when p_doc = 'transfer' or p_reason = 'transfer' then 'transfers'
    when p_reason in ('damaged', 'expired') then 'waste'
    when p_doc = 'opening' or p_reason = 'reconcile' or p_legacy in ('رصيد أول المدة', 'فرق رصيد فارما فلاي') then 'other'
    else 'adjust' end
$$;
revoke all on function ph.move_kind(text, text, text) from public, anon;
grant execute on function ph.move_kind(text, text, text) to authenticated;

create function ph.report_moves(p jsonb) returns jsonb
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
  if not (v_kinds && '{sales,purchases,counts,adjust,waste,transfers,other}'::text[]) then raise exception 'علّم على نوع حركة واحد على الأقل'; end if;

  select count(*) into v_n
    from ph.stock_moves m left join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id
   where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to and (v_item is null or m.item_id = v_item)
     and ph.move_kind(m.doc_type, a.reason, a.legacy_no) = any (v_kinds);
  if v_n > 20000 then raise exception 'الفترة دي فيها % حركة: صغّر الفترة أو شيل «حركة المبيعات»', v_n; end if;
  -- لكل صنف ليه حركة من الأنواع المطلوبة: كل حركاته من أول الفترة (بفهرس الصنف) في سلسلة واحدة، فالرصيد بعد كل حركة =
  -- رصيده دلوقتي ناقص اللي حصل بعدها، من غير ربط السطور بنفسها (كان بياخد 39 ثانية على شهر في الدفتر الحقيقي)
  with picked as materialized (
    select x.item_id, coalesce((select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = x.item_id), 0) as now_units
    from (select distinct s.item_id
          from ph.stock_moves s left join ph.stock_adjustments a on s.doc_type = 'adjust' and a.id = s.doc_id
          where s.business_day between r.d_from - 1 and r.d_to + 1 and s.at >= r.t_from and s.at < r.t_to
            and (v_item is null or s.item_id = v_item) and ph.move_kind(s.doc_type, a.reason, a.legacy_no) = any (v_kinds)) x
  ),
  chain as materialized (
    select c.*, p.now_units - (sum(c.qty_units) over (partition by c.item_id order by c.at desc, c.id desc
                                                      rows between unbounded preceding and current row) - c.qty_units) as balance
    from picked p
    cross join lateral (select s.id, s.at, s.business_day, s.item_id, s.batch_id, s.location_id, s.qty_units, s.doc_type, s.doc_id
                        from ph.stock_moves s where s.item_id = p.item_id and s.at >= r.t_from) c
  ),
  m as (
    select c.*, ph.move_kind(c.doc_type, a.reason, a.legacy_no) as kind
    from chain c left join ph.stock_adjustments a on c.doc_type = 'adjust' and a.id = c.doc_id
    where c.business_day between r.d_from - 1 and r.d_to + 1 and c.at < r.t_to
      and ph.move_kind(c.doc_type, a.reason, a.legacy_no) = any (v_kinds)
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', i.id, 'name', i.name_en, 'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'packs', trunc(m.qty_units / i.pack_parts), 'units', m.qty_units - trunc(m.qty_units / i.pack_parts) * i.pack_parts,
           'price', coalesce(b.public_price, i.public_price),
           'total', round(m.qty_units / i.pack_parts * coalesce(b.public_price, i.public_price, 0), 2), 'expiry', b.expiry,
           'op', case m.kind
                   when 'sales' then case m.doc_type when 'sale' then 'مبيعات' else 'مرتجع مبيعات' end
                   when 'purchases' then case m.doc_type when 'purchase' then 'مشتريات' else 'مرتجع مشتريات' end
                   when 'counts' then 'جرد المخزون' when 'transfers' then 'تحويل بين المخازن' when 'waste' then 'خصم تحت بند هادر'
                   when 'adjust' then 'تعديل المخزون - ' || case when m.qty_units > 0 then 'زيادة' else 'نقصان' end
                   else 'متنوعات' end,
           'balance_packs', trunc(m.balance / i.pack_parts),
           'balance_units', m.balance - trunc(m.balance / i.pack_parts) * i.pack_parts,
           'party', case when m.doc_type = 'sale' then (select c.name from ph.sales s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'sale_return' then (select c.name from ph.sale_returns s join ph.customers c on c.id = s.customer_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase' then (select u.name from ph.purchase_invoices s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                         when m.doc_type = 'purchase_return' then (select u.name from ph.purchase_returns s join ph.suppliers u on u.id = s.supplier_id where s.id = m.doc_id)
                    end,
           'store', lo.name) order by m.at desc, m.id desc), '[]'::jsonb))
  into v_res
  from m
  join ph.items i on i.id = m.item_id
  join ph.locations lo on lo.id = m.location_id
  left join ph.batches b on b.id = m.batch_id;
  return v_res;
end $$;

-- «تقرير المخزون»: 3 طرق للقيمة زي فارما فلاي.
--   card = تكلفة التشغيلة المسجلة (أو آخر شرا لو فاضية)، average = متوسط تكلفة الشرا، invoices = آخر فواتير شرا تغطي الكمية
create function ph.report_stock(p_method text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_method not in ('card', 'average', 'invoices') then raise exception 'طريقة الحساب مش معروفة: %', p_method; end if;

  with o as (
    select sb.item_id, sum(sb.qty_units) as units, sum(sb.qty_units * coalesce(b.public_price, 0)) as pub_units,
           sum(case when b.unit_cost > 0 then sb.qty_units * b.unit_cost else 0 end) as batch_cost,
           sum(case when b.unit_cost > 0 then 0 else sb.qty_units end) as no_cost_units
    from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
    group by sb.item_id having sum(sb.qty_units) > 0
  ),
  buys as (   -- سطور الشرا من الأحدث، وكام وحدة اتغطت قبل السطر ده
    select l.item_id, l.cost_total, (l.packs + l.bonus_packs) * i.pack_parts as units,
           sum((l.packs + l.bonus_packs) * i.pack_parts) over (partition by l.item_id order by v.invoice_date desc, l.id desc) as upto
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
    join ph.items i on i.id = l.item_id
    join o on o.item_id = l.item_id
    where p_method <> 'card'
  ),
  avg_c as (select item_id, sum(cost_total) / nullif(sum(units), 0) as unit_cost from buys where p_method = 'average' group by item_id),
  cover as (   -- الكمية الموجودة بتتقيّم من آخر فاتورة لورا لحد ما تتغطى
    select b.item_id,
           sum(b.cost_total / nullif(b.units, 0) * least(b.units, o.units - (b.upto - b.units))) as value,
           sum(least(b.units, o.units - (b.upto - b.units))) as covered
    from buys b join o on o.item_id = b.item_id
    where p_method = 'invoices' and b.upto - b.units < o.units
    group by b.item_id
  ),
  v as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.supplier_id, i.category_id, o.units, o.pub_units,
           ph.law_unit_cost(i.id, ph.business_day()) as law, o.batch_cost, o.no_cost_units, a.unit_cost as average, c.value as cv, c.covered
    from o join ph.items i on i.id = o.item_id
    left join avg_c a on a.item_id = o.item_id
    left join cover c on c.item_id = o.item_id
    where i.track_stock
  )
  select jsonb_build_object('method', p_method, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', v.id, 'name', v.name_en, 'price', v.public_price, 'packs', round(v.units / v.pack_parts, 2),
           'value', round(v.pub_units / v.pack_parts, 2),
           'cost', round(case p_method
                     when 'card' then v.batch_cost + v.no_cost_units * coalesce(v.law, 0)
                     when 'average' then coalesce(v.average * v.units, v.batch_cost + v.no_cost_units * coalesce(v.law, 0))
                     else coalesce(v.cv, 0) + (v.units - coalesce(v.covered, 0))
                            * coalesce(v.law, v.batch_cost / nullif(v.units - v.no_cost_units, 0), 0)
                   end, 2),
           'supplier', s.name, 'category', coalesce(c.name_ar, 'غير مخصص')) order by v.name_en), '[]'::jsonb))
  into v_res
  from v left join ph.suppliers s on s.id = v.supplier_id left join ph.categories c on c.id = v.category_id;
  return v_res;
end $$;

-- «تقرير أرباح المبيعات»: فاتورة في السطر أو صنف في السطر، بقانون التكلفة. المرتجع بالسالب.
create function ph.report_profit(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r      record;
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_by   text := coalesce(nullif(p ->> 'by', ''), 'ticket');
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_by not in ('ticket', 'item') then raise exception 'طريقة العرض مش معروفة: %', v_by; end if;
  select * into r from ph.report_range(p);

  with l as (
    select 'sale'::text as kind, s.id, coalesce(s.legacy_no, s.no) as no, s.at, sl.item_id, sl.qty_units as qty, sl.line_total as value,
           case when i.pass_through then sl.line_total else round(sl.qty_units * coalesce(lc.law_cost, sl.unit_cost, 0), 2) end as cost,
           sl.id as lid
    from ph.sales s
    join ph.sale_lines sl on sl.sale_id = s.id
    join ph.items i on i.id = sl.item_id
    left join ph.sale_line_costs lc on lc.sale_line_id = sl.id
    where s.status = 'posted' and s.at >= r.t_from and s.at < r.t_to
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
    where x.business_day between r.d_from - 1 and r.d_to + 1 and x.at >= r.t_from and x.at < r.t_to
  ),
  d as (   -- خصم الفاتورة بينزل من ربحها
    select l.kind, l.id, l.no, l.at, sum(l.value) - coalesce(max(s.discount), 0) as value, sum(l.cost) as cost,
           coalesce(max(s.discount), 0) as discount
    from l left join ph.sales s on l.kind = 'sale' and s.id = l.id
    group by l.kind, l.id, l.no, l.at
  )
  select jsonb_build_object('from', r.d_from, 'to', r.d_to,
    'discount', (select coalesce(sum(d.discount), 0) from d),
    'rows', coalesce(
      case v_by
        when 'ticket' then (
          select jsonb_agg(jsonb_build_object(
                   'no', d.no, 'kind', case d.kind when 'sale' then 'مبيعات' else 'مرتجعات' end,
                   'day', (d.at at time zone v_tz)::date, 'time', to_char(d.at at time zone v_tz, 'HH24:MI'),
                   'total', d.value, 'cost', d.cost, 'profit', d.value - d.cost) order by d.at, d.id)
          from d)
        else (
          select jsonb_agg(to_jsonb(g) order by g.profit desc, g.code)
          from (select i.id as code, i.name_en as name, round(sum(l.qty) / i.pack_parts, 2) as packs, sum(l.value) as total,
                       sum(l.cost) as cost, sum(l.value) - sum(l.cost) as profit
                from l join ph.items i on i.id = l.item_id group by i.id, i.name_en, i.pack_parts) g)
      end, '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

-- «تقرير المصروفات والإيرادات»: دفتر الخزن كله في الفترة
create function ph.report_money(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r     record;
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_res jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into r from ph.report_range(p);
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'day', (m.at at time zone v_tz)::date, 'time', to_char(m.at at time zone v_tz, 'HH24:MI'),
           'head', case m.doc_type when 'sale' then 'مبيعات' when 'sale_return' then 'مرتجع مبيعات' when 'payment' then
                     case y.kind when 'from_customer' then 'استلام من عميل' when 'to_customer' then 'رد فلوس لعميل' else 'سداد مورد' end
                     when 'expense' then coalesce(ec.name, 'مصروف') when 'purchase' then 'مشتريات نقدي' else 'خزينة' end,
           'note', coalesce(m.note, e.note, y.note,
                     (select c.name from ph.customers c where y.kind <> 'to_supplier' and c.id = y.party_id),
                     (select u.name from ph.suppliers u where y.kind = 'to_supplier' and u.id = y.party_id)),
           'in', case when m.amount > 0 then m.amount else 0 end, 'out', case when m.amount < 0 then -m.amount else 0 end,
           'account', a.name, 'by', st.name) order by m.at, m.id), '[]'::jsonb))
  into v_res
  from ph.money_moves m
  join ph.cash_accounts a on a.id = m.account_id
  left join ph.payments y on m.doc_type = 'payment' and y.id = m.doc_id
  left join ph.expenses e on m.doc_type = 'expense' and e.id = m.doc_id
  left join ph.expense_categories ec on ec.id = e.category_id
  left join ph.staff st on st.user_id = m.by_user
  where m.business_day between r.d_from - 1 and r.d_to + 1 and m.at >= r.t_from and m.at < r.t_to;
  return v_res;
end $$;

-- «المشتريات بالنسبة للمبيعات»: شهر شهر لسنة (المبيعات = الفواتير ناقص المرتجعات بيوم الصيدلية؛ المشتريات بتاريخ الفاتورة ناقص المرتجع)
create function ph.report_ratio(p_year integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_year integer := coalesce(p_year, extract(year from ph.business_day())::integer);
  v_a    date;
  v_b    date;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_year < 2000 or v_year > 2100 then raise exception 'السنة مش مظبوطة: %', v_year; end if;
  v_a := make_date(v_year, 1, 1); v_b := make_date(v_year, 12, 31);
  with s as (
    select extract(month from x.day)::integer as m, sum(x.v) as v from (
      -- يوم النتيجة (ساعة الصيدلية) مش «يوم الصيدلية»: كده الشهور مطابقة لشاشة فارما فلاي
      select (at at time zone 'Africa/Cairo')::date as day, total as v from ph.sales where status = 'posted' and business_day between v_a - 1 and v_b + 1
      union all select (at at time zone 'Africa/Cairo')::date, -total from ph.sale_returns where business_day between v_a - 1 and v_b + 1) x
    where x.day between v_a and v_b group by 1
  ),
  b as (
    select extract(month from x.day)::integer as m, sum(x.v) as v from (
      select invoice_date as day, coalesce(total, 0) as v from ph.purchase_invoices
       where status = 'posted' and invoice_date between v_a and v_b
      union all select coalesce(return_date, (posted_at at time zone 'Africa/Cairo')::date), -coalesce(total, 0)
       from ph.purchase_returns where status = 'posted'
        and coalesce(return_date, (posted_at at time zone 'Africa/Cairo')::date) between v_a and v_b) x group by 1
  )
  select jsonb_build_object('year', v_year,
    'first_year', coalesce(extract(year from (select min(business_day) from ph.sales))::integer, v_year),
    'months', jsonb_agg(jsonb_build_object('m', g.m, 'sales', coalesce(s.v, 0), 'purchases', coalesce(b.v, 0)) order by g.m))
  into v_res
  from generate_series(1, 12) g(m) left join s on s.m = g.m left join b on b.m = g.m;
  return v_res;
end $$;

do $$
declare f text;
begin
  foreach f in array array['report_sales(jsonb)', 'report_purchases(jsonb)', 'report_expiry(date)', 'report_unsold(integer)',
    'report_items()', 'report_moves(jsonb)', 'report_stock(text)', 'report_profit(jsonb)', 'report_money(jsonb)', 'report_ratio(integer)'] loop
    execute 'revoke all on function ph.' || f || ' from public, anon';
    execute 'grant execute on function ph.' || f || ' to authenticated';
  end loop;
end $$;
