-- 202612091800_agza_item_card — أجزا (2026-12-09): خانات كارت الصنف اللي كانت ناقصة قصاد فارما فلاي (ItemData، المراجعة AGZA_GAPS_PF.md):
--   rack / drawer        = «الرف» و«الدرج» (Rack / Drawer)
--   max_stock            = «اقصى حد للمخزون» بالعلب (Maximum) · order_size = «حجم كل طلب» بالعلب (OrderSize)
--   expiry_alert_months  = «اظهار هذا الصنف بتقرير انتهاء الصلاحية قبل تاريخه بكام شهر؟» (BeforeExpired)
--   sale_blocked         = «حظر بيع هذا الصنف» (FreezedItem): البيع بيسأل «تم حظر بيع هذا الصنف / هل انت متأكد من بيعه»
--                          (ph.pos_item بيرجّعه). قبل كده النقل كان بيلغي الصنف المحظور؛ دلوقتي بيفضل شغال وعليه الحظر زي فارما فلاي.
--   name_old             = الاسم القديم (NameOld) لزرار «الرجوع للاسم القديم». أي تغيير في اسم الصنف بيحفظ اللي قبله (تريجر)،
--                          والرجوع بيبدّلهم.
--   النقل: ph.import_item_card() بعد ph.import_history (refresh-books.ps1).
-- الرجوع: drop trigger items_keep_old_name on ph.items; drop function ph.keep_old_name(); drop function ph.import_item_card();
--   alter table ph.items drop column rack, drop column drawer, drop column max_stock, drop column order_size,
--     drop column expiry_alert_months, drop column sale_blocked, drop column name_old;
--   alter table stage.items drop column rack, drop column drawer, drop column max_stock, drop column order_size,
--     drop column expiry_alert_months, drop column sale_blocked, drop column name_old;
--   و ph.pos_item من 202612091100_agza_sale_fidelity.

alter table ph.items
  add column rack integer check (rack between 1 and 100000),
  add column drawer integer check (drawer between 1 and 100000),
  add column max_stock numeric(12, 2) not null default 0 check (max_stock between 0 and 100000),
  add column order_size numeric(12, 2) not null default 0 check (order_size between 0 and 100000),
  add column expiry_alert_months smallint check (expiry_alert_months between 1 and 60),
  add column sale_blocked boolean not null default false,
  add column name_old text check (char_length(name_old) between 2 and 250);
comment on column ph.items.sale_blocked is 'حظر بيع هذا الصنف (فارما فلاي FreezedItem): البيع بيسأل «تم حظر بيع هذا الصنف / هل انت متأكد من بيعه»';
comment on column ph.items.name_old is 'الاسم اللي قبل آخر تغيير (فارما فلاي NameOld): «الرجوع للاسم القديم» في كارت الصنف';

alter table stage.items
  add column rack integer, add column drawer integer, add column max_stock numeric, add column order_size numeric,
  add column expiry_alert_months integer, add column sale_blocked boolean not null default false, add column name_old text;

-- ------------------------------------------------------------------ الاسم القديم: أي تغيير في الاسم بيحفظ اللي قبله
create function ph.keep_old_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.name_en is distinct from old.name_en then
    new.name_old := old.name_en;
  end if;
  return new;
end $$;
create trigger items_keep_old_name before update of name_en on ph.items for each row execute function ph.keep_old_name();

-- ------------------------------------------------------------------ النقل (بعد ph.import_history): خانات الكارت من فارما فلاي
create function ph.import_item_card() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.items i
  set rack = case when s.rack between 1 and 100000 then s.rack end,
      drawer = case when s.drawer between 1 and 100000 then s.drawer end,
      max_stock = least(100000, greatest(0, round(coalesce(s.max_stock, 0), 2))),
      order_size = least(100000, greatest(0, round(coalesce(s.order_size, 0), 2))),
      expiry_alert_months = case when s.expiry_alert_months between 1 and 60 then s.expiry_alert_months end,
      sale_blocked = s.sale_blocked,
      -- الاسم القديم لو مختلف عن الحالي بس (فارما فلاي ساعات بيكتبه زي الاسم)
      name_old = case when char_length(btrim(coalesce(s.name_old, ''))) between 2 and 250
                       and lower(btrim(s.name_old)) <> lower(i.name_en) then btrim(s.name_old) end
  from stage.items s
  where s.code = i.id
    and (coalesce(s.rack, 0) <> 0 or coalesce(s.drawer, 0) <> 0 or coalesce(s.max_stock, 0) <> 0 or coalesce(s.order_size, 0) <> 0
         or coalesce(s.expiry_alert_months, 0) <> 0 or s.sale_blocked or btrim(coalesce(s.name_old, '')) <> '');
  select jsonb_build_object('rack', (select count(*) from ph.items where rack is not null or drawer is not null),
                            'max_stock', (select count(*) from ph.items where max_stock > 0),
                            'order_size', (select count(*) from ph.items where order_size > 0),
                            'expiry_alert', (select count(*) from ph.items where expiry_alert_months is not null),
                            'sale_blocked', (select count(*) from ph.items where sale_blocked),
                            'name_old', (select count(*) from ph.items where name_old is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('item_card', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_item_card() from public, anon, authenticated;

-- ------------------------------------------------------------------ شاشة البيع: «حظر بيع هذا الصنف»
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
    'active', i.active, 'sale_blocked', i.sale_blocked,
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
