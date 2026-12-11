-- 202612110800_agza_shortage_period — أجزا (2026-12-11): «تقرير النواقص» زي فارما فلاي (frmReOrder / frmReorderResults)
--   1) «لكل الشركات الموردة لاخر: 1 يـوم، 2 يـوم، 3 ايام، 5 ايام، اسبوع، 10 ايام، اسبوعين، 21 يوم، شهر، غير محدد» (DurationCombo، ReorderDaysLimit):
--      الصنف يظهر لو «ناقص من» (Items.ReOrderDateRank) جوه المدة. ReOrderDateRank = وقت آخر بيع للصنف (اتأكد على 255 صنف 12-09)،
--      وعندنا ph.items.reorder_at: بيتنقل من فارما فلاي، وبيتسجل مع كل بيعة من البرنامج، ولما الصنف يرجع النواقص بأي طريقة تانية.
--      المدة بتتحسب من آخر يوم فيه بيع (زي «الداتا لحد»)، فالنسخة اللي داتاها امبارح مابتطلعش فاضية على «1 يوم».
--      لو مفيش نواقص في المدة: «لا توجد نواقص للفترة المختارة».
--   2) زرار «تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة» (cmdSuspectedToDifficult) وسؤاله ورسالة العدد:
--      أصناف «نواقص كل الشركات» اللي «ناقص من» عندها أقدم من المدة المختارة (وبفئة التقرير لو متختارة)
--      بتروح «النواقص العامة» زي فارما فلاي بالظبط: reordervisible=0, reorderDifficult=1, reorderstatus='', VendorIDBag=Null.
--      مفيش صنف بيتشال من النواقص: بيتنقل من قايمة لقايمة، و«ن» بترجّعه.
--   3) أعمدة استعلام فارما فلاي اللي مش في الإكسيل: الحد الأدنى، الحد الأقصى، حجم الطلب، «ناقص من»، آخر وقت طلب (LastOrderTime)،
--      «الموجود فى المخزن الافتراضى» (QntInDefaultStore). آخر وقت طلب: بيتنقل، وبيتسجل مع كل أمر شراء من البرنامج.
-- الرجوع: ph.shortages من 202612095200، ph.reorder_after_sale من 202612110700،
--   drop function ph.shortage_old_to_general(jsonb), ph.shortage_cut(integer), ph.import_reorder_dates(), ph.items_reorder_at(), ph.po_lines_last_order();
--   drop trigger items_reorder_at on ph.items; drop trigger po_lines_last_order on ph.purchase_order_lines;
--   alter table ph.items drop column reorder_at, drop column last_order_at; alter table stage.items drop column reorder_at, drop column last_order_at;
--   delete from ph.menu_rpcs where path = 'rpc/shortage_old_to_general'.

alter table ph.items add column reorder_at timestamptz, add column last_order_at timestamptz;
alter table stage.items add column reorder_at timestamp, add column last_order_at timestamp;

-- الصنف رجع النواقص (تصفير، «الى النواقص العادية»، شيل «ن» …) = «ناقص من» دلوقتي، إلا لو اللي رجّعه كتب الوقت بنفسه (البيعة)
create function ph.items_reorder_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.reorder_at is not distinct from old.reorder_at then new.reorder_at := now(); end if;
  return new;
end $$;
revoke all on function ph.items_reorder_at() from public, anon, authenticated;
create trigger items_reorder_at before update of reorder_visible on ph.items
  for each row when (new.reorder_visible and not old.reorder_visible) execute function ph.items_reorder_at();

-- كل بيعة من البرنامج بتسجل «ناقص من» (ReOrderDateRank = آخر بيع)؛ و«اظهار الصنف بتقرير النواقص بعد بيعه» (202612110700) زي ما هو
create or replace function ph.reorder_after_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_on boolean := coalesce((select s.reorder_via_sales from ph.settings s where s.id = 1), false);
begin
  update ph.items i
  set reorder_at = x.at,
      reorder_visible = i.reorder_visible or (v_on and i.track_stock and not i.reorder_general),   -- «/» كمان (فارما فلاي بيعلّم السطرين)
      updated_at = case when v_on and i.track_stock and not i.reorder_general and not i.reorder_visible then now() else i.updated_at end
  from (select n.item_id, max(sl.at) as at from new_lines n join ph.sales sl on sl.id = n.sale_id where sl.source = 'ph' group by 1) x
  where i.id = x.item_id;
  return null;
end $$;

-- «آخر وقت طلب»: كل أمر شراء من البرنامج (التقرير، الموبايل، الشاشات)
create function ph.po_lines_last_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update ph.items i set last_order_at = x.t
  from (select n.item_id, max(coalesce(o.sent_at, o.created_at)) as t from new_lines n join ph.purchase_orders o on o.id = n.order_id group by 1) x
  where i.id = x.item_id and (i.last_order_at is null or i.last_order_at < x.t);
  return null;
end $$;
revoke all on function ph.po_lines_last_order() from public, anon, authenticated;
create trigger po_lines_last_order after insert on ph.purchase_order_lines referencing new table as new_lines
  for each statement execute function ph.po_lines_last_order();

-- النقل (بعد ph.import_item_flags): «ناقص من» و«آخر وقت طلب» من كارت الصنف في فارما فلاي.
-- import_item_flags بيرجّع الأصناف للنواقص فالتريجر بيكتب «دلوقتي»: هنا بيتصلح لوقت فارما فلاي (والفاضي فاضي)
create function ph.import_reorder_dates() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_a   integer;
  v_b   integer;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i set reorder_at = d.t
  from (select s.code, case when s.reorder_at > '2000-01-01' then s.reorder_at at time zone v_tz end as t from stage.items s) d
  where d.code = i.id and i.reorder_at is distinct from d.t;
  get diagnostics v_a = row_count;
  update ph.items i set last_order_at = s.last_order_at at time zone v_tz
  from stage.items s
  where s.code = i.id and s.last_order_at > '2000-01-01' and i.last_order_at is distinct from (s.last_order_at at time zone v_tz);
  get diagnostics v_b = row_count;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('reorder_dates', jsonb_build_object('reorder_at', v_a, 'last_order', v_b))
  where id = v_run;
  return jsonb_build_object('reorder_at', v_a, 'last_order', v_b);
end $$;
revoke all on function ph.import_reorder_dates() from public, anon, authenticated;

-- بداية المدة: آخر يوم فيه بيع (بتوقيت الصيدلية) + 1 ناقص عدد الأيام
create function ph.shortage_cut(p_days integer) returns timestamptz
language sql stable set search_path = '' as $$
  select (((coalesce((select max(x.at) from ph.sales x where x.status = 'posted'), now()) at time zone z.tz)::date + 1)::timestamp at time zone z.tz)
         - make_interval(days => p_days)
  from (select coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo') as tz) z
$$;
revoke all on function ph.shortage_cut(integer) from public, anon, authenticated;

-- «تحويل الاصناف الناقصة منذ مدة كبيرة الى النواقص العامة»: p {days, category_id, main_category_id}
create function ph.shortage_old_to_general(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_days integer;
  v_cat  smallint;
  v_main smallint;
  v_n    integer;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  begin
    v_days := nullif(p ->> 'days', '')::integer;
    v_cat := nullif(p ->> 'category_id', '')::smallint;
    v_main := nullif(p ->> 'main_category_id', '')::smallint;
  exception when others then raise exception 'المدة لازم تبقى عدد أيام';
  end;
  if v_days is null then raise exception 'اختار المدة الأول («لاخر» فى مولد التقرير)'; end if;
  if v_days < 1 or v_days > 365 then raise exception 'المدة من 1 لـ 365 يوم'; end if;
  update ph.items i set reorder_general = true, reorder_visible = false, bag_id = null, reorder_note = null, updated_at = now()
  where i.id <> 1 and i.reorder_visible and not i.reorder_general and i.reorder_at < ph.shortage_cut(v_days)
    and (v_cat is null or i.category_id = v_cat) and (v_main is null or i.main_category_id = v_main);
  get diagnostics v_n = row_count;
  return jsonb_build_object('n', v_n, 'days', v_days);
end $$;
revoke all on function ph.shortage_old_to_general(jsonb) from public, anon;
grant execute on function ph.shortage_old_to_general(jsonb) to authenticated;

-- نفس 202612095200 + المدة («days»، لنواقص كل الشركات بس) وعدد الأقدم منها («old») والأعمدة الزيادة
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
  select jsonb_build_object('day', v_day, 'list', v_list, 'only_default', v_only, 'days', v_days, 'old', v_old, 'rows', coalesce(jsonb_agg(jsonb_build_object(
           'code', s.id, 'name', s.name_en, 'need', round(greatest(1, round(s.sold * v_sk / v_sd) - s.have), 1), 'price', s.public_price,
           'have', s.have, 'avg', round(s.sold * 30 / v_sd), 'min', s.min_stock, 'supplier', sup.short, 'supplier_name', sup.name,
           'note', s.reorder_note, 'general', s.reorder_general, 'postponed', s.reorder_visible and s.bag_id is not null,
           'last_supplier', lb.short, 'last_discount', lb.pct,
           'since', s.reorder_at, 'max', s.max_stock, 'order_size', s.order_size, 'last_order', s.last_order_at, 'in_default', s.in_default)
           || case when v_only then jsonb_build_object('other', s.other) else '{}'::jsonb end
           order by s.name_en, s.id), '[]'::jsonb))
  into v_res
  from s
  left join ph.suppliers sup on sup.id = s.supplier_id
  left join lateral (
    select su.short, round(pl.real_discount * 100, 1) as pct
    from ph.purchase_invoice_lines pl join ph.purchase_invoices pi on pi.id = pl.invoice_id
    join ph.suppliers su on su.id = pi.supplier_id
    where pl.item_id = s.id and pi.status = 'posted'
    order by pi.invoice_date desc, pi.id desc, pl.id desc limit 1
  ) lb on true;
  return v_res;
end $$;
revoke all on function ph.shortages(jsonb) from public, anon;
grant execute on function ph.shortages(jsonb) to authenticated;

insert into ph.menu_rpcs (path, keys) values ('rpc/shortage_old_to_general', '{rep-shortages}');
