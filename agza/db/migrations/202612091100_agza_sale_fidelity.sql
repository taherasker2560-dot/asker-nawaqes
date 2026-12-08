-- 202612091100_agza_sale_fidelity — أجزا (2026-12-09): تفاصيل شاشة البيع اللي كانت ناقصة قصاد فارما فلاي (طلبه 2026-12-08: «أنت مسقط تفاصيل كتير»).
--   1) ph.pos_item بيرجّع كمان «Primary Vendor» (supplier) زي مربع الصنف في فارما فلاي، و expired_units = اللي في مكان البيع وصلاحيته خلصت،
--      عشان الشاشة تقول «هذا الصنف انتهت مدة صلاحيته للاستخدام» بدل «مفيش رصيد».
--   2) ph.v_item_list فيها عمود supplier في الآخر: «بحث عن صنف» في فارما فلاي فيه عمود «المورد».
--   3) «حفظ للإسترجاع» / «تذاكر مبيعات محفوظة»: الفاتورة تتحفظ باسم في الدفتر (مش على الجهاز بس) وترجع من أي جهاز.
--      التذكرة بتتاخد مرة واحدة (اللي ياخدها الأول)، والاسم 1-60 حرف. القراية والكتابة من الدوال بس.
-- الرجوع: drop function ph.hold_sale(jsonb), ph.held_list(text), ph.take_held(bigint), ph.drop_held(bigint); drop table ph.held_sales;
--   و ph.pos_item من 202612090700_agza_offers، و ph.v_item_list من 202611130900_app_screens (drop view ثم create من غير supplier).

-- ---------------------------------------------------------------- 1) الصنف في شاشة البيع
create or replace function ph.pos_item(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with hit as (
    select coalesce(
      (select b.item_id from ph.item_barcodes b where b.barcode = btrim(q)),
      (select i.id from ph.items i where btrim(q) ~ '^[0-9]{1,15}$' and i.id = btrim(q)::bigint)
    ) as id
  )
  select jsonb_build_object(
    'id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'pack_parts', i.pack_parts, 'pack_name', i.pack_name,
    'unit_name', i.unit_name, 'sell_by_unit', i.sell_by_unit, 'price', i.public_price, 'variable_price', i.variable_price,
    'pass_through', i.pass_through, 'track_stock', i.track_stock, 'is_controlled', i.is_controlled, 'needs_rx', i.needs_rx,
    'active', i.active,
    'supplier', (select s.name from ph.suppliers s where s.id = i.supplier_id),
    'onhand', coalesce((select o.units from ph.v_onhand o where o.item_id = i.id), 0),
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('batch_id', sb.batch_id, 'expiry', bt.expiry, 'qty', sb.qty_units) order by bt.expiry nulls last, bt.id)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      join ph.locations l on l.id = sb.location_id and l.is_default_sale
      where sb.item_id = i.id and sb.qty_units > 0 and (bt.expiry is null or bt.expiry >= current_date)), '[]'::jsonb),
    'expired_units', coalesce((
      select sum(sb.qty_units)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      join ph.locations l on l.id = sb.location_id and l.is_default_sale
      where sb.item_id = i.id and sb.qty_units > 0 and bt.expiry < current_date), 0),
    'offer', coalesce(off.pct, 0), 'offer_name', off.name,
    'offer_to', to_char(off.ends_at at time zone coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo'), 'YYYY-MM-DD HH24:MI'))
  from hit h
  join ph.items i on i.id = h.id
  left join lateral (
    select o.pct, o.name, o.ends_at from ph.offer_items oi join ph.offers o on o.id = oi.offer_id
    where oi.item_id = i.id and o.stopped_at is null and now() >= o.starts_at and now() <= o.ends_at and not (i.variable_price or i.pass_through)
    order by o.pct desc, o.id limit 1) off on true
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- ---------------------------------------------------------------- 2) «بحث عن صنف»: عمود المورد (في الآخر عشان create or replace)
create or replace view ph.v_item_list with (security_invoker = true) as
select i.id, i.name_en, i.name_ar, c.name_ar as category, c.code as category_code, i.pack_parts, i.pack_name, i.unit_name,
       i.public_price, coalesce(o.units, 0) as onhand_units,
       floor(coalesce(o.units, 0) / i.pack_parts) as packs,
       coalesce(o.units, 0) - floor(coalesce(o.units, 0) / i.pack_parts) * i.pack_parts as units,
       (select min(b.expiry) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
         where sb.item_id = i.id and sb.qty_units > 0 and b.expiry >= current_date) as nearest_expiry,
       i.is_controlled, i.is_fridge, i.needs_rx, i.gkey, i.active,
       s.name as supplier
from ph.items i
left join ph.categories c on c.id = i.category_id
left join ph.v_onhand o on o.item_id = i.id
left join ph.suppliers s on s.id = i.supplier_id;

-- ---------------------------------------------------------------- 3) «حفظ للإسترجاع» و«تذاكر مبيعات محفوظة»
create table ph.held_sales (
  id        bigint generated always as identity primary key,
  kind      text not null default 'sale' check (kind in ('sale', 'return')),
  name      text not null check (char_length(btrim(name)) between 1 and 60),
  bill      jsonb not null check (jsonb_typeof(bill -> 'lines') = 'array' and jsonb_array_length(bill -> 'lines') between 1 and 300),
  total     numeric(12, 2) not null default 0,
  held_by   uuid default auth.uid(),
  held_at   timestamptz not null default now(),
  taken_by  uuid,
  taken_at  timestamptz,
  dropped   boolean not null default false
);
comment on table ph.held_sales is 'فاتورة اتحفظت باسم من «انهاء ← حفظ للإسترجاع» (فارما فلاي frmPOSSuspended): بترجع من «خيارات ← تذاكر مبيعات محفوظة» من أي جهاز';
create index held_sales_open on ph.held_sales (kind, held_at) where taken_at is null;
alter table ph.held_sales enable row level security;
revoke all on ph.held_sales from public, anon, authenticated;

-- p = {"kind": "sale", "name": "…", "bill": {"lines": […], …}, "total": 12.5}
create function ph.hold_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v ph.held_sales;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if coalesce(btrim(p ->> 'name'), '') = '' then raise exception 'ادخل اسم لتعريف تذكرة البيع'; end if;
  if char_length(btrim(p ->> 'name')) > 60 then raise exception 'الاسم طويل: 60 حرف بالكتير'; end if;
  if jsonb_typeof(p #> '{bill,lines}') is distinct from 'array' or jsonb_array_length(p #> '{bill,lines}') = 0 then
    raise exception 'الفاتورة فاضية: مفيش حاجة تتحفظ';
  end if;
  insert into ph.held_sales (kind, name, bill, total)
  values (coalesce(p ->> 'kind', 'sale'), btrim(p ->> 'name'), p -> 'bill', coalesce((p ->> 'total')::numeric, 0))
  returning * into v;
  return jsonb_build_object('id', v.id, 'name', v.name);
end $$;

-- التذاكر اللي لسه ماتاخدتش، الأحدث فوق
create function ph.held_list(p_kind text default 'sale') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'total', h.total, 'lines', jsonb_array_length(h.bill -> 'lines'),
                            'at', to_char(h.held_at at time zone coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo'), 'YYYY-MM-DD HH24:MI'),
                            'by', (select st.name from ph.staff st where st.user_id = h.held_by limit 1))
                            order by h.held_at desc, h.id desc), '[]'::jsonb)
  from ph.held_sales h
  where h.kind = coalesce(p_kind, 'sale') and h.taken_at is null and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- «تحميل»: التذكرة بتتاخد مرة واحدة؛ اللي يجي بعده بيتقاله
create function ph.take_held(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v ph.held_sales;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  update ph.held_sales h set taken_at = now(), taken_by = auth.uid() where h.id = p_id and h.taken_at is null returning * into v;
  if not found then raise exception 'التذكرة دي اتحمّلت أو اتلغت قبل كده'; end if;
  return jsonb_build_object('id', v.id, 'kind', v.kind, 'name', v.name, 'bill', v.bill);
end $$;

-- «الغاء»: التذكرة بتطلع من القايمة (السطر بيفضل في الجدول عليه dropped)
create function ph.drop_held(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v ph.held_sales;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  update ph.held_sales h set taken_at = now(), taken_by = auth.uid(), dropped = true where h.id = p_id and h.taken_at is null returning * into v;
  if not found then raise exception 'التذكرة دي اتحمّلت أو اتلغت قبل كده'; end if;
  return jsonb_build_object('id', v.id, 'name', v.name);
end $$;

revoke all on function ph.hold_sale(jsonb), ph.held_list(text), ph.take_held(bigint), ph.drop_held(bigint) from public, anon;
grant execute on function ph.hold_sale(jsonb), ph.held_list(text), ph.take_held(bigint), ph.drop_held(bigint) to authenticated;
