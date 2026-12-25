-- 202612250700_agza_vat_discounts
-- المطلوب: بعد ما ضريبة الشرا بقت جوه السعر (202612250400) التكلفة من غيرها، فالخصم المحسوب من التكلفة بس بيبان أكبر من اللي على الورقة
--   (خصم 20% وضريبة 14%: كان بيبان 29.8). «الخصومات الممنوحة» في كارت المورد، و«فتح الفاتورة»، و«صافي الخصم» في مشتريات الصنف،
--   وآخر خصم في النواقص: الخصم من (التكلفة + الضريبة). وتقرير المشتريات: ضريبة المرتجع بالسالب، ومرتجع الصنف في عرض الأصناف
--   من غير ضريبته زي سطر الشرا، فالفاتورة اللي رجعت كلها صافيها صفر.
-- الرجوع: نفس الدوال من أحدث ملف قبل ده، وdrop function ph.purchase_return_line_vat.

-- ضريبة سطر مرتجع المشتريات: in_value = اللي جوه قيمة السطر، vat = ضريبته كلها. السطر اللي اتشرى بيه: سطر فاتورته هو، وإلا آخر شرا للتشغيلة
-- لحد يوم المرتجع (التشغيلة ممكن تكون في كذا فاتورة، واللي اتشرى من غير ضريبة مرتجعه من غير ضريبة). اللي رجع كله من سطره = ضريبته بالظبط
-- (بالبونص)، وغيره بنسبتها من القيمة. المنقول من فارما فلاي: على فاتورته قيمة سطره من غير الضريبة (الضريبة في فرق المستند)،
-- ومن غير فاتورة قيمته اللي اتكتبت: لو أقرب للتكلفة من غير الضريبة يبقى مفيهاش ضريبة.
create or replace function ph.purchase_return_line_vat(p_return bigint, p_batch bigint, p_units numeric, p_value numeric)
returns table (in_value numeric, vat numeric)
language sql stable security definer set search_path = '' as $$
  select case when z.apart then 0 else z.vat end, z.vat
  from (
    select x.apart,
           case when x.apart then round(x.tax * x.q, 2)
                when x.pf and abs(p_value - x.cost * x.q) < abs(p_value - (x.cost + x.tax) * x.q) then 0
                when p_value = x.cost_total + x.line_vat then x.line_vat
                else round(p_value * x.tax / nullif(x.cost + x.tax, 0), 2) end as vat
    from (select r.source = 'pharmafly' as pf, r.source = 'pharmafly' and r.purchase_id is not null as apart, coalesce(lv.tax, 0) as tax,
                 p_units / i.pack_parts as q, l.cost_total, l.cost_total / l.packs as cost,
                 round(coalesce(lv.tax, 0) * (l.packs + l.bonus_packs), 2) as line_vat
          from ph.purchase_returns r
          join ph.purchase_invoice_lines l on l.batch_id = p_batch
          join ph.purchase_invoices h on h.id = l.invoice_id and h.status = 'posted'
          join ph.items i on i.id = l.item_id
          left join ph.purchase_line_vat lv on lv.line_id = l.id
          where r.id = p_return
          order by (h.id is not distinct from r.purchase_id) desc, (h.invoice_date <= r.return_date) desc, h.invoice_date desc, l.id desc
          limit 1) x
    where x.tax > 0) z
$$;
revoke all on function ph.purchase_return_line_vat(bigint, bigint, numeric, numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION ph.supplier_discounts(p_id integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.name_en) from (
    select distinct on (l.item_id) l.item_id, i.name_en, h.invoice_date as day, l.public_price as price, l.packs, l.bonus_packs as bonus,
           round(100 * (1 - (l.cost_total + coalesce(round(lv.tax * l.packs, 2), 0)) / nullif(l.packs * l.public_price, 0)), 2) as disc
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices h on h.id = l.invoice_id and h.status = 'posted'
    join ph.items i on i.id = l.item_id
    left join ph.purchase_line_vat lv on lv.line_id = l.id
    where h.supplier_id = p_id and h.invoice_date > current_date - 365 and l.cost_total > 0
    order by l.item_id, h.invoice_date desc, l.id desc) x), '[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION ph.purchase_view_core(p_kind text, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'source', i.source,
      'edit_block', ph.purchase_edit_block(i.id),
      'edits', (select count(*) from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_at', (select to_char(max(e.at) at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.purchase_edits e where e.purchase_id = i.id),
      'edited_by', (select st2.name from ph.purchase_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.purchase_id = i.id order by e.id desc limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'packs', l.packs, 'bonus', l.bonus_packs, 'price', l.public_price,
                 'disc', case when l.packs * l.public_price > 0 then round(100 * (1 - (l.cost_total + coalesce(round(lv.tax * l.packs, 2), 0)) / (l.packs * l.public_price)), 4) end,
                 'cost', round(l.cost_total / l.packs, 3), 'total', l.cost_total, 'expiry', l.expiry,
                 'returned', exists (select 1 from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                     where r.purchase_id = i.id and rl.batch_id = l.batch_id)) order by l.id)
        from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id left join ph.purchase_line_vat lv on lv.line_id = l.id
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
      'source', x.source,
      'edit_block', ph.purchase_return_edit_block(x.id),
      'edits', (select count(*) from ph.purchase_return_edits e where e.return_id = x.id),
      'edited_at', (select to_char(max(e.at) at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.purchase_return_edits e where e.return_id = x.id),
      'edited_by', (select st2.name from ph.purchase_return_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.return_id = x.id order by e.id desc limit 1),
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', it.id, 'name', it.name_en, 'expiry', b.expiry, 'units', l.qty_units, 'parts', it.pack_parts, 'unit_name', it.unit_name,
                 'packs', round(l.qty_units / it.pack_parts, 2), 'price', b.public_price,
                 'disc', case when l.qty_units * b.public_price > 0
                              then round(100 * (1 - (coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) + coalesce(rv.vat - rv.in_value, 0)) / (l.qty_units / it.pack_parts * b.public_price)), 4) end,
                 'total', coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2))) order by it.name_en, b.expiry)
        from ph.purchase_return_lines l join ph.batches b on b.id = l.batch_id join ph.items it on it.id = b.item_id
        left join lateral ph.purchase_return_line_vat(x.id, l.batch_id, l.qty_units, l.value) rv on true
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
end $function$
;

CREATE OR REPLACE FUNCTION ph.item_purchases(p_item bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then coalesce((
    select jsonb_agg(x.j order by x.d desc, x.i desc, x.k desc)
    from (
      select pi.invoice_date as d, pi.id as i, pl.id as k, jsonb_build_object(
               'no', coalesce(pi.legacy_no, pi.no), 'doc_no', pi.supplier_doc_no, 'date', pi.invoice_date, 'supplier', su.name,
               'packs', pl.packs, 'bonus', pl.bonus_packs, 'price', pl.public_price,
               'cost', round(pl.cost_total / pl.packs, 2), 'net_cost', round(pl.cost_total / (pl.packs + pl.bonus_packs), 2),
               'discount', round(100 * (pl.real_discount - coalesce(round(lv.tax * (pl.packs + pl.bonus_packs), 2), 0)
                                                    / nullif((pl.packs + pl.bonus_packs) * pl.public_price, 0)), 1), 'expiry', pl.expiry) as j
      from ph.purchase_invoice_lines pl
      left join ph.purchase_line_vat lv on lv.line_id = pl.id
      join ph.purchase_invoices pi on pi.id = pl.invoice_id
      join ph.suppliers su on su.id = pi.supplier_id
      where pl.item_id = p_item and pi.status = 'posted'
      order by pi.invoice_date desc, pi.id desc, pl.id desc
      limit 300
    ) x), '[]'::jsonb) end
$function$
;

CREATE OR REPLACE FUNCTION ph.shortages(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_list text := coalesce(nullif(p ->> 'list', ''), 'all');
  v_id   integer := nullif(p ->> 'id', '')::integer;
  v_cat  smallint := nullif(p ->> 'category_id', '')::smallint;
  v_main smallint := nullif(p ->> 'main_category_id', '')::smallint;
  v_only boolean := coalesce((p ->> 'only_default')::boolean, false);
  v_days integer := nullif(p ->> 'days', '')::integer;
  v_def  smallint := (select l.id from ph.locations l where l.is_default_sale order by l.id limit 1);
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_sd   integer := coalesce((select s.shortage_sales_days from ph.settings s where s.id = 1), 30);   -- أيام دراسة المبيعات
  v_sh   integer := coalesce((select s.shortage_shelf_days from ph.settings s where s.id = 1), 15);   -- ناقص = أقل من استهلاك المدة دي
  v_sk   integer := coalesce((select s.shortage_stock_days from ph.settings s where s.id = 1), 15);   -- المطلوب = يغطي المدة دي
  v_lon  boolean := coalesce((select s.shortage_late_on from ph.settings s where s.id = 1), true);   -- «معاملة الاصناف اللتى طلبت ولم تصل»
  v_ld   integer := coalesce((select s.shortage_late_days from ph.settings s where s.id = 1), 3);    -- بعد كام يوم من الطلب
  v_day  date;
  v_from timestamptz;
  v_cut  timestamptz;
  v_old  integer;
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_list not in ('all', 'vendor', 'bag', 'general') then raise exception 'نوع التقرير مش معروف'; end if;
  if v_list = 'vendor' and v_id is null then raise exception 'اختار الشركة'; end if;
  if v_list = 'bag' and v_id is null then raise exception 'اختار الحقيبة'; end if;
  if v_only and v_def is null then raise exception 'مفيش مخزن افتراضى'; end if;
  if v_days is not null and (v_days < 1 or v_days > 365) then raise exception 'المدة من 1 لـ 365 يوم'; end if;
  if v_list <> 'all' then v_days := null; end if;   -- «لاخر» جنب «لكل الشركات الموردة» بس
  v_day := (coalesce((select max(at) from ph.sales where status = 'posted'), now()) at time zone v_tz)::date;
  v_from := (v_day - (v_sd - 1))::timestamp at time zone v_tz;
  if v_days is not null then
    v_cut := ph.shortage_cut(v_days);
    select count(*) into v_old from ph.items i
    where i.id <> 1 and i.reorder_visible and not i.reorder_general and i.reorder_at < v_cut
      and (v_cat is null or i.category_id = v_cat) and (v_main is null or i.main_category_id = v_main);
  end if;
  with f as (
    select i.id, i.name_en, i.public_price, i.pack_parts, i.min_stock, i.supplier_id, i.reorder_note, i.reorder_general,
           i.reorder_visible, i.bag_id, i.reorder_at, i.last_order_at, i.max_stock, i.order_size
    from ph.items i
    where i.id <> 1
      and case v_list when 'general' then i.reorder_general
                      when 'bag' then i.bag_id = v_id and not i.reorder_general
                      when 'vendor' then i.reorder_visible and not i.reorder_general and i.supplier_id = v_id
                      else i.reorder_visible and not i.reorder_general end
      and (v_cat is null or i.category_id = v_cat) and (v_main is null or i.main_category_id = v_main)
      and (v_cut is null or i.reorder_at >= v_cut)
  ),
  have as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id
    where not v_only or b.location_id = v_def group by 1
  ),
  -- «الموجود فى المخزن الافتراضى» (QntInDefaultStore)
  dflt as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id
    where b.location_id = v_def group by 1
  ),
  -- رصيد المخازن التانية (غير الافتراضى والمنتهى الصلاحية): «ولها رصيد فى مخازن اخرى»
  other as (
    select b.item_id, sum(b.qty_units) as units from ph.stock_balances b join f on f.id = b.item_id join ph.locations l on l.id = b.location_id
    where v_only and b.location_id <> v_def and l.kind <> 'damaged' and b.qty_units > 0 group by 1
  ),
  sold as (
    select x.item_id, sum(x.units) as units from (
      select l.item_id, l.qty_units as units from ph.sales s join ph.sale_lines l on l.sale_id = s.id
      where s.business_day >= v_day - (v_sd + 1) and s.status = 'posted' and s.at >= v_from and l.item_id in (select id from f)
      union all
      select rl.item_id, -rl.qty_units from ph.sale_returns r join ph.sale_return_lines rl on rl.return_id = r.id
      where r.business_day >= v_day - (v_sd + 1) and r.at >= v_from and rl.item_id in (select id from f)
    ) x group by 1
  ),
  c as (
    select f.*, round(coalesce(h.units, 0) / f.pack_parts, 1) as have, coalesce(so.units, 0) / f.pack_parts as sold,
           round(coalesce(o.units, 0) / f.pack_parts, 1) as other, round(coalesce(d.units, 0) / f.pack_parts, 1) as in_default
    from f left join have h on h.item_id = f.id left join sold so on so.item_id = f.id left join other o on o.item_id = f.id
    left join dflt d on d.item_id = f.id
  ),
  s as (
    select c.* from c
    where (not v_only or c.other > 0)
      and case when v_list = 'general' then c.have <= 0 or c.have < c.min_stock or c.have < round(c.sold * 30 / v_sd)
               else c.have < 1 or (c.min_stock > 0 and c.have <= c.min_stock) or c.have < c.sold * v_sh / v_sd end
  )
  select jsonb_build_object('day', v_day, 'list', v_list, 'only_default', v_only, 'days', v_days, 'old', v_old, 'late_on', v_lon, 'late_days', v_ld,
         'late_n', count(*) filter (where lt.late), 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', s.id, 'name', s.name_en, 'need', round(greatest(1, round(s.sold * v_sk / v_sd) - s.have), 1), 'price', s.public_price,
           'have', s.have, 'avg', round(s.sold * 30 / v_sd), 'min', s.min_stock, 'supplier', sup.short, 'supplier_name', sup.name,
           'note', s.reorder_note, 'general', s.reorder_general, 'postponed', s.reorder_visible and s.bag_id is not null,
           'last_supplier', lb.short, 'last_discount', lb.pct,
           'since', s.reorder_at, 'max', s.max_stock, 'order_size', s.order_size, 'last_order', s.last_order_at, 'in_default', s.in_default, 'late', lt.late)
           || case when v_only then jsonb_build_object('other', s.other) else '{}'::jsonb end
           order by lt.late desc, s.name_en, s.id), '[]'::jsonb))
  into v_res
  from s
  left join ph.suppliers sup on sup.id = s.supplier_id
  left join lateral (
    select su.short, round(100 * (pl.real_discount - coalesce(round(lv.tax * (pl.packs + pl.bonus_packs), 2), 0)
                                 / nullif((pl.packs + pl.bonus_packs) * pl.public_price, 0)), 1) as pct
    from ph.purchase_invoice_lines pl join ph.purchase_invoices pi on pi.id = pl.invoice_id
    left join ph.purchase_line_vat lv on lv.line_id = pl.id
    join ph.suppliers su on su.id = pi.supplier_id
    where pl.item_id = s.id and pi.status = 'posted'
    order by pi.invoice_date desc, pi.id desc, pl.id desc limit 1
  ) lb on true
  -- «طلبت ولم تصل»: اتعمله أمر شراء من أكتر من v_ld يوم (جوه أيام دراسة المبيعات)، ومفيش فاتورة شرا ليه من يوم الطلب، ولسه ناقص
  cross join lateral (
    select v_lon and s.last_order_at is not null and s.last_order_at < now() - make_interval(days => v_ld) and s.last_order_at >= v_from
           and not exists (select 1 from ph.purchase_invoice_lines pl2 join ph.purchase_invoices pi2 on pi2.id = pl2.invoice_id
                           where pl2.item_id = s.id and pi2.status = 'posted' and pi2.invoice_date >= (s.last_order_at at time zone v_tz)::date) as late
  ) lt;
  return v_res;
end $function$
;

CREATE OR REPLACE FUNCTION ph.report_purchases(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase' and s.doc_id = i.id) as settled,
           coalesce(pv.vat_total, 0) as vat, coalesce(pv.one_pct_value, 0) as one_pct
    from ph.purchase_invoices i
    left join ph.purchase_vat pv on pv.invoice_id = i.id
    where i.status = 'posted' and i.invoice_date between r.d_from and r.d_to and (v_sup is null or i.supplier_id = v_sup)
    union all
    select 'purchase_return', x.id, coalesce(x.credit_note_no, x.legacy_no, x.no),
           coalesce(x.return_date, (x.posted_at at time zone 'Africa/Cairo')::date),
           x.supplier_id, -coalesce(x.total, 0), x.by_user,
           exists (select 1 from ph.settled_purchases s where s.doc_type = 'purchase_return' and s.doc_id = x.id),
           -coalesce((select sum(rv.vat) from ph.purchase_return_lines rl, lateral ph.purchase_return_line_vat(x.id, rl.batch_id, rl.qty_units, rl.value) rv
                      where rl.return_id = x.id), 0), 0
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
           -(coalesce(l.value, round(l.qty_units * coalesce(b.unit_cost, 0), 2)) - coalesce(rv.in_value, 0)), -round(l.qty_units / i.pack_parts * b.public_price, 2), b.expiry, l.batch_id
    from f join ph.purchase_return_lines l on f.kind = 'purchase_return' and l.return_id = f.id
    join ph.batches b on b.id = l.batch_id join ph.items i on i.id = b.item_id
    left join lateral ph.purchase_return_line_vat(f.id, l.batch_id, l.qty_units, l.value) rv on true
  ),
  sb as (select sb.item_id, sum(sb.qty_units) as units from ph.stock_balances sb where sb.item_id in (select li.item_id from li) group by sb.item_id)
  select jsonb_build_object('from', r.d_from, 'to', r.d_to, 'rows', coalesce(
    case v_by
      when 'invoice' then (
        select jsonb_agg(jsonb_build_object(
                 'no', f.no, 'day', f.day, 'kind', case f.kind when 'purchase' then 'مشتريات' else 'مرتجعات' end,
                 'supplier', s.name, 'total', f.total, 'taxless', f.total - f.vat + f.one_pct, 'vat', f.vat,
                 'settled', case when f.settled then 'مسددة' else 'غير مسددة' end, 'by', st.name,
                 -- «اخر تعديل»: آخر واحد عدّل الفاتورة (سجل التعديل)
                 'edited_by', case when f.kind = 'purchase' then
                   (select st2.name from ph.purchase_edits e left join ph.staff st2 on st2.user_id = e.by_user
                    where e.purchase_id = f.id order by e.id desc limit 1) end)
               order by f.day, f.kind, f.id)
        from f join ph.suppliers s on s.id = f.supplier_id left join ph.staff st on st.user_id = f.by_user)
      when 'supplier' then (
        select jsonb_agg(to_jsonb(g) order by g.total desc)
        from (select s.name as supplier, count(*) filter (where f.kind = 'purchase') as invoices,
                     count(*) filter (where f.kind = 'purchase_return') as returns, sum(f.total) as total,
                     sum(f.total - f.vat + f.one_pct) as taxless, sum(f.vat) as vat
              from f join ph.suppliers s on s.id = f.supplier_id group by s.id, s.name) g)
      when 'item' then (
        select jsonb_agg(jsonb_build_object(
                 'no', li.no, 'day', li.day, 'kind', case li.kind when 'purchase' then 'مشتريات' else 'مرتجعات' end, 'supplier', s.name,
                 'code', li.item_id, 'name', li.name_en, 'packs', trunc(li.q), 'units', round((li.q - trunc(li.q)) * li.pp), 'bonus', li.bonus,
                 'price', li.price, 'unit_cost', li.unit_cost, 'total', li.cost, 'sale_value', li.sale,
                 'profit', case when li.sale <> 0 then round((li.sale - li.cost) / li.sale * 100, 2) end,
                 'balance_packs', trunc(coalesce(sb.units, 0) / li.pp), 'balance_units', coalesce(sb.units, 0) - trunc(coalesce(sb.units, 0) / li.pp) * li.pp,
                 'expiry', li.expiry, 'tax', case when li.kind = 'purchase' then (select lv.tax from ph.purchase_line_vat lv where lv.line_id = li.lid) end)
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
end $function$
;
