-- 202612122200_agza_shortage_late_orders — أجزا (2026-12-12): «معاملة الاصناف اللتى طلبت ولم تصل» في «خيارات تقرير النواقص»
--   (فارما فلاي frmReorderOptions chkOldReordered، ومعاه في التقرير: Update Items Set reorderstatus = Null, ReOrderDateRank = GetDate():
--   الصنف اللي اتطلب وماوصلش بيرجع يتعامل كناقص جديد).
--   هنا: المربع «معاملة الاصناف اللتى طلبت ولم تصل كنواقص» (مفتوح من الأول) و«بعد كام يوم من الطلب» (3). الصنف الناقص اللي اتعمله
--   أمر شراء من أكتر من المدة دي (جوه أيام دراسة المبيعات) ومفيش فاتورة شرا ليه من يوم الطلب = «طلبت ولم تصل»:
--   التقرير بيعلّمه ويطلّعه فوق عشان يتطلب تاني (من نفس المورد أو غيره). مفيش حاجة بتتكتب على الصنف: العلامة بتتحسب كل مرة.
--   التغيير للمالك والمدير زي باقي الخيارات.
-- الرجوع: ph.shortages من 202612110800؛ ph.shortage_options و shortage_options_save من 202612095200؛
--   alter table ph.settings drop column shortage_late_on, drop column shortage_late_days.

alter table ph.settings
  add column shortage_late_on   boolean not null default true,
  add column shortage_late_days smallint not null default 3 check (shortage_late_days between 1 and 60);

create or replace function ph.shortage_options() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when ph.has_role(array['owner', 'manager', 'pharmacist']) then
    jsonb_build_object('sales_days', s.shortage_sales_days, 'shelf_days', s.shortage_shelf_days, 'stock_days', s.shortage_stock_days,
                       'late_on', s.shortage_late_on, 'late_days', s.shortage_late_days, 'can_save', ph.has_role(array['owner', 'manager']))
  end
  from ph.settings s where s.id = 1
$$;

-- الخانات القديمة زي ما هي؛ «طلبت ولم تصل» اختياري في الطلب (من غيره بيفضل زي ما هو)
create or replace function ph.shortage_options_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_a integer; v_b integer; v_c integer; v_on boolean; v_d integer;
begin
  perform ph.require_role(array['owner', 'manager']);
  begin
    v_a := (p ->> 'sales_days')::integer; v_b := (p ->> 'shelf_days')::integer; v_c := (p ->> 'stock_days')::integer;
    v_d := (p ->> 'late_days')::integer;
  exception when others then raise exception 'عدد الأيام لازم يبقى رقم صحيح';
  end;
  begin
    v_on := (p ->> 'late_on')::boolean;
  exception when others then raise exception 'مربع «طلبت ولم تصل» يا مفتوح يا مقفول';
  end;
  if v_a is null or v_b is null or v_c is null then raise exception 'اكتب عدد الأيام في الخانات التلاتة'; end if;
  if least(v_a, v_b, v_c) < 1 or greatest(v_a, v_b, v_c) > 365 then raise exception 'عدد الأيام من 1 لـ 365'; end if;
  if v_d is not null and (v_d < 1 or v_d > 60) then raise exception 'أيام «طلبت ولم تصل» من 1 لـ 60'; end if;
  update ph.settings set shortage_sales_days = v_a, shortage_shelf_days = v_b, shortage_stock_days = v_c,
                         shortage_late_on = coalesce(v_on, shortage_late_on), shortage_late_days = coalesce(v_d, shortage_late_days), updated_at = now()
  where id = 1;
  return ph.shortage_options();
end $$;

-- نفس 202612110800 + «طلبت ولم تصل» (late لكل سطر، وlate_n و late_on و late_days فوق)
create or replace function ph.shortages(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
    select su.short, round(pl.real_discount * 100, 1) as pct
    from ph.purchase_invoice_lines pl join ph.purchase_invoices pi on pi.id = pl.invoice_id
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
end $$;
revoke all on function ph.shortages(jsonb) from public, anon;
grant execute on function ph.shortages(jsonb) to authenticated;
