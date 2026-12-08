-- 202612090700_agza_offers — أجزا (2026-12-09): «عروض وتخفيضات» (الأصناف ← عمليات أخرى) زي شاشة فارما فلاي «عروض خصومات».
--   العرض: بيان العرض · نسبة الخصم · من تاريخ ووقت · الى تاريخ ووقت · الأصناف. «ابدأ» بيحفظه.
--   وقت العرض الصنف بيتباع بسعره ناقص النسبة: فارما فلاي بيكتب النسبة في سطر البيع (posItems.Discount) والسعر زي ما هو، وقيمة السطر
--   = قيمته × (1 − النسبة). هنا نفس الحساب: ph.line_value للسطر وبعدين النسبة، مقرّب لقرش، والنسبة بتتكتب على سطر البيع (offer_pct).
--   الصنف «سعر متغيّر» و«أصناف متنوعة» مايدخلوش عرض (سعرهم بيتكتب ساعة البيع). الصنف مايبقاش في عرضين في نفس الوقت.
--   لمستنا: «إيقاف العرض» قبل معاده، والعروض اللي خلصت في تاب لوحدها. المرتجع بيرجّع قيمة السطر زي ما اتباع (بالعرض).
--   العروض اللي في فارما فلاي (3) كلها خلصت قبل 2023 ومحدش بيشوفها في شاشته (بتعرض الشغال بس): مفيش نقل.
-- الرجوع: drop function ph.offer_list(jsonb), ph.offer_get(bigint), ph.save_offer(jsonb), ph.stop_offer(jsonb), ph.offer_pct(bigint, timestamptz),
--   ph.offer_value(numeric, numeric); drop table ph.offer_items, ph.offers; alter table ph.sale_lines drop column offer_pct;
--   pos_item و post_sale من 202612071300، و deliver_reservation من 202612090500؛
--   delete from ph.menu_rpcs where path in ('rpc/offer_list', 'rpc/offer_get', 'rpc/save_offer', 'rpc/stop_offer').

create table ph.offers (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  pct         numeric(5, 2) not null check (pct > 0 and pct < 100),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  stopped_at  timestamptz,
  stopped_by  uuid,
  client_uuid uuid unique,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,
  check (ends_at > starts_at)
);
create table ph.offer_items (
  offer_id bigint not null references ph.offers (id) on delete cascade,
  item_id  bigint not null references ph.items (id),
  primary key (offer_id, item_id)
);
create index on ph.offer_items (item_id);
alter table ph.offers enable row level security;
alter table ph.offer_items enable row level security;
revoke all on ph.offers, ph.offer_items from public, anon, authenticated;
comment on table ph.offers is 'عروض وتخفيضات (فارما فلاي DiscountOffers): نسبة خصم على أصناف من وقت لوقت';

alter table ph.sale_lines add column offer_pct numeric(5, 2);
comment on column ph.sale_lines.offer_pct is 'نسبة العرض اللي اتباع بيها السطر (فارما فلاي posItems.Discount)؛ فاضي = من غير عرض';

-- نسبة العرض على الصنف في وقت معيّن (0 = مفيش). «سعر متغيّر» و«أصناف متنوعة» مالهمش عروض
create function ph.offer_pct(p_item bigint, p_at timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select max(o.pct) from ph.offer_items oi join ph.offers o on o.id = oi.offer_id join ph.items i on i.id = oi.item_id
    where oi.item_id = p_item and o.stopped_at is null and p_at >= o.starts_at and p_at <= o.ends_at
      and not (i.variable_price or i.pass_through)), 0)
$$;
-- قيمة السطر بعد العرض: زي فارما فلاي (القيمة × (1 − النسبة))، مقرّبة لقرش
create function ph.offer_value(p_value numeric, p_pct numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when coalesce(p_pct, 0) = 0 then p_value else round(p_value * (100 - p_pct) / 100, 2) end
$$;
revoke all on function ph.offer_pct(bigint, timestamptz), ph.offer_value(numeric, numeric) from public, anon, authenticated;

-- حالة العرض: شغال / لسه هيبدأ / خلص / اتوقف
create function ph.offer_state(o ph.offers) returns text
language sql stable set search_path = '' as $$
  select case when o.stopped_at is not null then 'stopped' when now() < o.starts_at then 'soon' when now() > o.ends_at then 'ended' else 'running' end
$$;
revoke all on function ph.offer_state(ph.offers) from public, anon, authenticated;

-- «عروض خصومات»: العروض الشغالة واللي لسه هتبدأ (زي فارما فلاي)، و {"old": true} = اللي خلصت أو اتوقفت (آخر سنة)
create function ph.offer_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_old boolean := coalesce((p ->> 'old')::boolean, false);
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'pct', o.pct,
             'from', to_char(o.starts_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'to', to_char(o.ends_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
             'items', (select count(*) from ph.offer_items oi where oi.offer_id = o.id), 'state', ph.offer_state(o))
             order by o.starts_at desc, o.id desc)
    from ph.offers o
    where case when v_old then (o.stopped_at is not null or o.ends_at < now()) and o.starts_at > now() - interval '1 year'
               else o.stopped_at is null and o.ends_at >= now() end), '[]'::jsonb);
end $$;

-- عرض واحد بأصنافه (السعر وبعد الخصم بسعر الصنف دلوقتي)
create function ph.offer_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  o    ph.offers;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into o from ph.offers x where x.id = p_id;
  if not found then raise exception 'العرض ده مش موجود'; end if;
  return jsonb_build_object('id', o.id, 'name', o.name, 'pct', o.pct, 'state', ph.offer_state(o),
    'from', to_char(o.starts_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'to', to_char(o.ends_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
    'stopped_at', to_char(o.stopped_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
    'sold', (select count(distinct sl.sale_id) from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
             where sl.offer_pct is not null and s.at between o.starts_at and coalesce(o.stopped_at, o.ends_at)
               and sl.item_id in (select oi.item_id from ph.offer_items oi where oi.offer_id = o.id)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', i.id, 'name_en', i.name_en, 'name_ar', i.name_ar, 'price', i.public_price,
               'after', round(i.public_price * (100 - o.pct) / 100, 2)) order by i.name_en)
      from ph.offer_items oi join ph.items i on i.id = oi.item_id where oi.offer_id = o.id), '[]'::jsonb));
end $$;

-- «ابدأ»: {"id": null|5, "client_uuid", "name", "pct": 10, "from": "2026-12-09T09:00", "to": "2026-12-31T23:59", "items": [600, 500]}
-- الوقت بتوقيت الصيدلية. id موجود = تعديل عرض لسه ماخلصش (الأصناف بتتكتب من جديد). للمالك والمدير
create function ph.save_offer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_tz   text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_uuid uuid := nullif(p ->> 'client_uuid', '')::uuid;
  v_id   bigint := nullif(p ->> 'id', '')::bigint;
  v_name text := nullif(left(btrim(coalesce(p ->> 'name', '')), 80), '');
  v_pct  numeric := round(coalesce(nullif(p ->> 'pct', '')::numeric, 0), 2);
  v_from timestamptz;
  v_to   timestamptz;
  o      ph.offers;
  x      ph.offers;
  i      ph.items;
  v_item bigint;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_uuid is not null then
    select * into o from ph.offers y where y.client_uuid = v_uuid;
    if found then return jsonb_build_object('id', o.id, 'repeat', true); end if;
  end if;
  if v_name is null then raise exception 'اكتب بيان العرض'; end if;
  if v_pct <= 0 or v_pct >= 100 then raise exception 'نسبة الخصم من 0 لـ 100'; end if;
  if nullif(p ->> 'from', '') is null or nullif(p ->> 'to', '') is null then raise exception 'اكتب من تاريخ والى تاريخ'; end if;
  v_from := (p ->> 'from')::timestamp at time zone v_tz;
  v_to := (p ->> 'to')::timestamp at time zone v_tz;
  if v_to <= v_from then raise exception 'الى تاريخ لازم يبقى بعد من تاريخ'; end if;
  if v_to < now() then raise exception 'الى تاريخ فات: العرض هيخلص قبل ما يبدأ'; end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then raise exception 'مفيش أصناف في العرض'; end if;

  if v_id is null then
    insert into ph.offers (name, pct, starts_at, ends_at, client_uuid, created_by)
    values (v_name, v_pct, v_from, v_to, v_uuid, auth.uid()) returning * into o;
  else
    select * into o from ph.offers y where y.id = v_id for update;
    if not found then raise exception 'العرض ده مش موجود'; end if;
    if o.stopped_at is not null then raise exception 'العرض «%» اتوقف: مايتعدّلش', o.name; end if;
    if o.ends_at < now() then raise exception 'العرض «%» خلص: مايتعدّلش', o.name; end if;
    update ph.offers y set name = v_name, pct = v_pct, starts_at = v_from, ends_at = v_to, client_uuid = coalesce(v_uuid, y.client_uuid), updated_at = now()
    where y.id = o.id returning * into o;
    delete from ph.offer_items y where y.offer_id = o.id;
  end if;

  for v_item in select distinct (e #>> '{}')::bigint from jsonb_array_elements(p -> 'items') e loop
    select * into i from ph.items y where y.id = v_item;
    if not found then raise exception 'الصنف % مش موجود', v_item; end if;
    if not i.active then raise exception '% ملغى: مايدخلش في عرض', i.name_en; end if;
    if i.variable_price or i.pass_through then raise exception 'سعر % بيتكتب ساعة البيع: مايدخلش في عرض', i.name_en; end if;
    if i.public_price is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', i.name_en; end if;
    select y.* into x from ph.offer_items oi join ph.offers y on y.id = oi.offer_id
     where oi.item_id = i.id and y.id <> o.id and y.stopped_at is null and y.starts_at <= o.ends_at and y.ends_at >= o.starts_at limit 1;
    if found then raise exception '% عليه عرض «%» في نفس الوقت', i.name_en, x.name; end if;
    insert into ph.offer_items (offer_id, item_id) values (o.id, i.id);
  end loop;
  return jsonb_build_object('id', o.id, 'repeat', false);
end $$;

-- «إيقاف العرض» (لمستنا): العرض بيقف من دلوقتي، واللي اتباع بيه يفضل زي ما هو
create function ph.stop_offer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o ph.offers;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into o from ph.offers y where y.id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'العرض ده مش موجود'; end if;
  if o.stopped_at is not null then raise exception 'العرض «%» اتوقف قبل كده', o.name; end if;
  if o.ends_at < now() then raise exception 'العرض «%» خلص لوحده', o.name; end if;
  update ph.offers y set stopped_at = now(), stopped_by = auth.uid() where y.id = o.id;
  return jsonb_build_object('id', o.id, 'name', o.name);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- شاشة البيع: الصنف بعرضه (النسبة والاسم ولحد إمتى) عشان الشاشة تحسب زي الدفتر. زي 202612071300 غير offer*
-- -----------------------------------------------------------------------------------------------------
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
    'onhand', coalesce((select o.units from ph.v_onhand o where o.item_id = i.id), 0),
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object('batch_id', sb.batch_id, 'expiry', bt.expiry, 'qty', sb.qty_units) order by bt.expiry nulls last, bt.id)
      from ph.stock_balances sb
      join ph.batches bt on bt.id = sb.batch_id
      join ph.locations l on l.id = sb.location_id and l.is_default_sale
      where sb.item_id = i.id and sb.qty_units > 0 and (bt.expiry is null or bt.expiry >= current_date)), '[]'::jsonb),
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

-- -----------------------------------------------------------------------------------------------------
-- ph.post_sale: زي 202612071300 بالظبط غير العرض: الصنف اللي عليه عرض ساعة البيع قيمة سطره = ph.offer_value(قيمته، النسبة)، والنسبة
-- بتتكتب على السطر. الشاشة بتبعت "offer" اللي حسبت بيه: لو العرض بدأ أو خلص من ساعة ما الصنف نزل، الدفتر بيقول والشاشة تتحدّث.
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.post_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid   uuid := (p ->> 'client_uuid')::uuid;
  v_sale   ph.sales;
  v_loc    ph.locations;
  v_at     timestamptz := coalesce((p ->> 'at')::timestamptz, now());
  v_cust   ph.customers;
  v_shift  ph.shifts;
  l        jsonb;
  pay      jsonb;
  it       ph.items;
  ci       ph.items;
  b        record;
  c        record;
  v_need   numeric;
  v_cneed  numeric;
  v_pack   numeric;
  v_value  numeric;
  v_left   numeric;
  v_qleft  numeric;
  v_line   numeric;
  v_slash  boolean;
  v_first  bigint;
  v_lid    bigint;
  v_off    numeric;
  v_sub    numeric := 0;
  v_disc   numeric := coalesce((p ->> 'discount')::numeric, 0);
  v_total  numeric;
  v_paid   numeric := 0;
  v_credit numeric;
  v_amount numeric;
  v_method ph.payment_methods;
  v_acc    smallint;
  v_bal    numeric;
  v_items  bigint[] := '{}';
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  if v_uuid is null then raise exception 'client_uuid مطلوب'; end if;

  -- نفس الفاتورة اتبعتت قبل كده (النت قطع بعد ما اتسجلت): رجّع اللي اتسجل
  select * into v_sale from ph.sales where client_uuid = v_uuid;
  if found then
    return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_sale.total, 'repeat', true);
  end if;

  if (p ->> 'location_id') is not null then
    select * into v_loc from ph.locations where id = (p ->> 'location_id')::smallint;
  else
    select * into v_loc from ph.locations where is_default_sale order by id limit 1;
  end if;
  if v_loc.id is null then raise exception 'مفيش مكان بيع'; end if;
  if (p ->> 'customer_id') is not null then
    select * into strict v_cust from ph.customers where id = (p ->> 'customer_id')::bigint;
  end if;
  if (p ->> 'shift_id') is not null then
    select * into strict v_shift from ph.shifts where id = (p ->> 'shift_id')::bigint;
  end if;
  if jsonb_array_length(coalesce(p -> 'lines', '[]')) = 0 then raise exception 'الفاتورة فاضية'; end if;

  -- صنف جدول (أو كارت محتواه صنف جدول): لازم اسم المريض والدكتور قبل أي حاجة
  if exists (select 1 from jsonb_array_elements(p -> 'lines') x join ph.items i on i.id = (x ->> 'item_id')::bigint where i.is_controlled
             union all
             select 1 from jsonb_array_elements(p -> 'lines') x join ph.item_contents ic on ic.master_item_id = (x ->> 'item_id')::bigint
             join ph.items i on i.id = ic.item_id where i.is_controlled)
     and (coalesce(btrim(p #>> '{rx,patient}'), '') = '' or coalesce(btrim(p #>> '{rx,doctor}'), '') = '') then
    raise exception 'في الفاتورة صنف جدول: لازم اسم المريض والدكتور';
  end if;

  insert into ph.sales (branch_id, location_id, at, business_day, shift_id, customer_id, channel, client_uuid,
                        rx_patient, rx_doctor, rx_no, note)
  values (v_loc.branch_id, v_loc.id, v_at, ph.business_day(v_at), v_shift.id, v_cust.id,
          coalesce(p ->> 'channel', 'counter'), v_uuid, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}', p ->> 'note')
  returning * into v_sale;

  for l in select * from jsonb_array_elements(p -> 'lines') loop
    select * into it from ph.items where id = (l ->> 'item_id')::bigint and active;
    if not found then raise exception 'صنف مش موجود أو موقوف: %', l ->> 'item_id'; end if;
    if coalesce((l ->> 'units')::numeric, 0) > 0 and not it.sell_by_unit then
      raise exception '% مابيتباعش بالـ%', it.name_en, it.unit_name;
    end if;
    v_need := coalesce((l ->> 'packs')::numeric, 0) * it.pack_parts + coalesce((l ->> 'units')::numeric, 0);
    if v_need <= 0 then raise exception 'كمية غلط في %', it.name_en; end if;
    v_items := v_items || it.id;

    -- «/» (مبيعات غير مكودة): على «أصناف متنوعة» بس، ومن غير حركة مخزون
    v_slash := coalesce((l ->> 'no_stock')::boolean, false);
    if v_slash and not it.pass_through then
      raise exception '«/» (مبيعات غير مكودة) بيتسجل على «أصناف متنوعة» بس، مش على %', it.name_en;
    end if;

    -- السعر: سعر الصنف الواحد (مش سعر التشغيلة)، والشاشة تغيّره للصنف «سعر متغيّر» و«أصناف متنوعة» بس
    if (l ->> 'price') is not null then
      if not (it.variable_price or it.pass_through) then
        raise exception 'سعر % ثابت: مايتغيّرش من شاشة البيع', it.name_en;
      end if;
      v_pack := (l ->> 'price')::numeric;
      if v_pack < 0 then raise exception 'سعر غلط في %', it.name_en; end if;
    else
      v_pack := it.public_price;
    end if;
    if v_pack is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', it.name_en; end if;
    v_value := ph.line_value(v_pack, it.pack_parts, (l ->> 'packs')::numeric, (l ->> 'units')::numeric);
    -- العرض ساعة البيع (زي فارما فلاي: القيمة × (1 − النسبة))
    v_off := ph.offer_pct(it.id, v_at);
    if (l ->> 'offer') is not null and round((l ->> 'offer')::numeric, 2) <> v_off then
      raise exception 'العرض على % اتغيّر (% ٪ دلوقتي): الإجمالي هيتعدّل', it.name_en, v_off;
    end if;
    v_value := ph.offer_value(v_value, v_off);
    v_first := null;

    if v_slash or not it.track_stock then
      -- مالوش رصيد («/»، خدمة، الكارت «بالقرص» نفسه): السطر بيتسجل من غير حركة مخزون
      insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, no_stock, offer_pct)
      values (v_sale.id, it.id, ph.no_stock_batch(it.id), v_need, round(v_value / v_need, 4), v_value, null, true, nullif(v_off, 0))
      returning id into v_first;
      if it.is_controlled then
        insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
        values (v_sale.id, it.id, v_need, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
      end if;
      v_sub := v_sub + v_value;
    else
      -- الصلاحية المختارة أو الأقرب صلاحية؛ قيمة السطر بتتوزع على التشغيلات بالكمية
      v_left := v_value; v_qleft := v_need;
      for b in select * from ph.sale_portions(it.id, v_loc.id, v_need, (l ->> 'batch_id')::bigint) loop
        v_line := case when b.qty_units >= v_qleft then v_left else least(round(v_value * b.qty_units / v_need, 2), v_left) end;
        v_left := v_left - v_line; v_qleft := v_qleft - b.qty_units;
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, offer_pct)
        values (v_sale.id, it.id, b.batch_id, b.qty_units, round(v_line / b.qty_units, 4), v_line, b.unit_cost, nullif(v_off, 0))
        returning id into v_lid;
        v_first := coalesce(v_first, v_lid);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, it.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if it.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, it.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
        v_sub := v_sub + v_line;
      end loop;
    end if;

    -- الكارت «بالقرص»: المحتوى بيطلع من الصنف الأصلي على سطر بسعر صفر
    for c in select ic.item_id, ic.qty_units from ph.item_contents ic where ic.master_item_id = it.id order by ic.item_id loop
      select * into ci from ph.items where id = c.item_id;
      v_cneed := round(v_need * c.qty_units, 2);
      continue when v_cneed <= 0 or not ci.track_stock;
      for b in select * from ph.sale_portions(ci.id, v_loc.id, v_cneed, null) loop
        insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost, content_of)
        values (v_sale.id, ci.id, b.batch_id, b.qty_units, 0, 0, b.unit_cost, v_first);
        insert into ph.stock_moves (at, business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
        values (v_at, v_sale.business_day, ci.id, b.batch_id, v_loc.id, -b.qty_units, b.unit_cost, 'sale', v_sale.id);
        if ci.is_controlled then
          insert into ph.controlled_register (sale_id, item_id, qty_units, at, patient, doctor, rx_no)
          values (v_sale.id, ci.id, b.qty_units, v_at, p #>> '{rx,patient}', p #>> '{rx,doctor}', p #>> '{rx,no}');
        end if;
      end loop;
    end loop;
  end loop;

  -- الخصم بالسالب = «زيادة» (تقريب لفوق)، زي فارما فلاي
  if v_disc > v_sub then raise exception 'الخصم (%) أكبر من الفاتورة (%)', v_disc, v_sub; end if;
  v_total := v_sub - v_disc;

  for pay in select * from jsonb_array_elements(coalesce(p -> 'payments', '[]')) loop
    v_amount := (pay ->> 'amount')::numeric;
    continue when coalesce(v_amount, 0) = 0 or pay ->> 'method' = 'credit';
    select * into v_method from ph.payment_methods where code = pay ->> 'method';
    if not found then raise exception 'طريقة دفع مش معروفة: %', pay ->> 'method'; end if;
    -- الكاش بيدخل درج الوردية لو فيه وردية، وغير كده الخزنة المتسجلة للطريقة
    v_acc := case when v_method.code = 'cash' and v_shift.id is not null then v_shift.account_id else v_method.account_id end;
    insert into ph.sale_payments (sale_id, method, account_id, amount) values (v_sale.id, v_method.code, v_acc, v_amount);
    insert into ph.money_moves (at, business_day, account_id, amount, doc_type, doc_id, shift_id)
    values (v_at, v_sale.business_day, v_acc, v_amount, 'sale', v_sale.id, v_shift.id);
    v_paid := v_paid + v_amount;
  end loop;
  if v_paid > v_total then raise exception 'المدفوع (%) أكتر من الإجمالي (%): سجّل اللي اتاخد بس', v_paid, v_total; end if;

  -- الباقي آجل: لازم عميل، ومايعدّيش حده إلا بصلاحية
  v_credit := v_total - v_paid;
  if v_credit > 0 then
    if v_cust.id is null then raise exception 'فاضل % ومفيش عميل: اختار العميل أو كمّل الدفع', v_credit; end if;
    select coalesce(pb.balance, 0) into v_bal from ph.party_balances pb
     where pb.party_type = 'customer' and pb.party_id = v_cust.id;
    v_bal := coalesce(v_bal, 0);
    -- حد الآجل 0 = مفيش حد، زي فارما فلاي (MaxCredit = 0 وعليه بيع آجل في التاريخ)
    if v_cust.credit_limit > 0 and v_bal + v_credit > v_cust.credit_limit
       and not (coalesce((p ->> 'override_limit')::boolean, false)
                and exists (select 1 from ph.staff s where s.user_id = auth.uid() and s.active and s.can_override_limit)) then
      raise exception 'العميل % هيعدّي حده: الحد % وعليه % والفاتورة دي %', v_cust.name, v_cust.credit_limit, v_bal, v_credit
        using errcode = '23514';
    end if;
    insert into ph.party_ledger (at, business_day, party_type, party_id, amount, doc_type, doc_id)
    values (v_at, v_sale.business_day, 'customer', v_cust.id, v_credit, 'sale', v_sale.id);
  end if;

  if v_cust.id is not null then
    update ph.customer_meds set last_bought = v_sale.business_day
     where customer_id = v_cust.id and item_id = any (v_items) and active;
  end if;

  update ph.sales
     set status = 'posted', posted_at = now(), subtotal = v_sub, discount = v_disc, total = v_total,
         paid = v_paid, on_credit = v_credit, no = ph.next_doc_no('S', v_loc.branch_id, v_sale.business_day)
   where id = v_sale.id
  returning * into v_sale;
  return jsonb_build_object('sale_id', v_sale.id, 'no', v_sale.no, 'total', v_total, 'paid', v_paid,
                            'on_credit', v_credit, 'repeat', false);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «تسليم للعميل» في الحجز: زي 202612090500 غير إن قيمة الفاتورة بالعرض لو الصنف عليه عرض ساعة التسليم (زي البيع)
-- -----------------------------------------------------------------------------------------------------
create or replace function ph.deliver_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uuid  uuid := coalesce(nullif(p ->> 'client_uuid', '')::uuid, pg_catalog.gen_random_uuid());
  r       ph.reservations;
  l       record;
  v_lines jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_price numeric;
  v_sale  jsonb;
  v_sno   text;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select * into r from ph.reservations x where x.id = nullif(p ->> 'id', '')::bigint for update;
  if not found then raise exception 'الحجز ده مش موجود'; end if;
  if r.status = 'delivered' then
    select s.no into v_sno from ph.sales s where s.id = r.sale_id and s.client_uuid = v_uuid;
    if found then
      return jsonb_build_object('id', r.id, 'sale_no', v_sno, 'total', (select s.total from ph.sales s where s.id = r.sale_id),
                                'deposit', r.deposit, 'collect', (select s.total from ph.sales s where s.id = r.sale_id) - r.deposit, 'repeat', true);
    end if;
    raise exception 'الحجز % اتسلّم قبل كده', r.no;
  end if;
  if r.status = 'cancelled' then raise exception 'الحجز % اتلغى', r.no; end if;

  -- السطور بنفس قاعدة البيع: السعر من الشاشة للصنف «سعر متغيّر» بس، وغير كده سعر الصنف دلوقتي وعرضه لو عليه عرض
  for l in select rl.*, i.variable_price, i.pass_through, i.public_price, i.pack_parts
           from ph.reservation_lines rl join ph.items i on i.id = rl.item_id where rl.reservation_id = r.id order by rl.line_no loop
    v_price := case when l.variable_price or l.pass_through then l.price else l.public_price end;
    if v_price is null then raise exception 'صنف في الحجز مالوش سعر: اكتب سعره في كارت الصنف'; end if;
    v_total := v_total + ph.offer_value(ph.line_value(v_price, l.pack_parts, l.packs, l.units), ph.offer_pct(l.item_id, now()));
    v_lines := v_lines || jsonb_build_object('item_id', l.item_id, 'packs', l.packs, 'units', l.units,
                                             'price', case when l.variable_price or l.pass_through then l.price end);
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'مفيش أصناف في الحجز'; end if;

  v_sale := ph.post_sale(jsonb_build_object('client_uuid', v_uuid, 'customer_id', r.customer_id, 'lines', v_lines,
              'note', left('تسليم حجز ' || r.no || coalesce(' · ' || r.customer_name, ''), 300),
              'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', v_total))));
  if r.deposit <> 0 then
    insert into ph.money_moves (account_id, amount, doc_type, doc_id, note)
    values (ph.cash_sale_account(), -r.deposit, 'reservation', r.id,
            left('عربون الحجز ' || r.no || ' اتخصم من فاتورة ' || (v_sale ->> 'no'), 120));
  end if;
  update ph.reservations x set status = 'delivered', sale_id = (v_sale ->> 'sale_id')::bigint, closed_at = now(), closed_by = auth.uid()
   where x.id = r.id;
  return jsonb_build_object('id', r.id, 'sale_no', v_sale ->> 'no', 'total', (v_sale ->> 'total')::numeric, 'deposit', r.deposit,
                            'collect', (v_sale ->> 'total')::numeric - r.deposit, 'repeat', false);
end $$;

do $$
declare f text;
begin
  foreach f in array array['ph.offer_list(jsonb)', 'ph.offer_get(bigint)', 'ph.save_offer(jsonb)', 'ph.stop_offer(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

insert into ph.menu_rpcs (path, keys) values ('rpc/offer_list', '{offers}'), ('rpc/offer_get', '{offers}'), ('rpc/save_offer', '{offers}'),
  ('rpc/stop_offer', '{offers}');
