-- أجزا (2026-12-11، الدفعة 104): «عروض خصومات» زي فارما فلاي: «[F10] حفظ» و«ابدأ» منفصلين، و«كل العروض».
-- 1) ph.offers.draft: العرض اتحفظ ولسه مابدأش (مالوش أثر في البيع ومابيقفلش أصنافه). حالته «draft».
-- 2) ph.save_offer: {"draft": true} = «حفظ» (عرض جديد بيتحفظ مابدأش، وعرض بدأ بيتحفظ تعديله وهو شغال)، من غيره = «ابدأ».
--    شرط «الصنف في عرض واحد في نفس الوقت» على العروض اللي بدأت بس، ووقت «ابدأ».
-- 3) ph.offer_pct و ph.pos_item: العرض المحفوظ مالوش خصم في البيع.
-- 4) ph.offer_list: {"all": true} = «كل العروض» (الشغالة واللي هتبدأ والمحفوظة واللي خلصت في آخر سنة).
-- الرجوع: offer_state / offer_pct / save_offer من 202612090700، offer_list من 202612092300، pos_item من 202612095800،
--   و alter table ph.offers drop column draft.

alter table ph.offers add column draft boolean not null default false;
comment on column ph.offers.draft is '«[F10] حفظ»: العرض اتحفظ ولسه مابدأش («ابدأ» يشغّله)';

-- حالة العرض: اتوقف / خلص / محفوظ (مابدأش) / لسه هيبدأ / شغال
create or replace function ph.offer_state(o ph.offers) returns text
language sql stable set search_path = '' as $$
  select case when o.stopped_at is not null then 'stopped' when now() > o.ends_at then 'ended' when o.draft then 'draft'
              when now() < o.starts_at then 'soon' else 'running' end
$$;

-- نسبة العرض على الصنف في وقت معيّن (0 = مفيش). «سعر متغيّر» و«أصناف متنوعة» والعرض المحفوظ مالهمش
create or replace function ph.offer_pct(p_item bigint, p_at timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select max(o.pct) from ph.offer_items oi join ph.offers o on o.id = oi.offer_id join ph.items i on i.id = oi.item_id
    where oi.item_id = p_item and o.stopped_at is null and not o.draft and p_at >= o.starts_at and p_at <= o.ends_at
      and not (i.variable_price or i.pass_through)), 0)
$$;

create or replace function ph.offer_list(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz  text := coalesce((select s.time_zone from ph.settings s where s.id = 1), 'Africa/Cairo');
  v_old boolean := coalesce((p ->> 'old')::boolean, false);
  v_all boolean := coalesce((p ->> 'all')::boolean, false);
begin
  perform ph.require_role(array['owner', 'manager']);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'pct', o.pct,
             'from', to_char(o.starts_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'), 'to', to_char(o.ends_at at time zone v_tz, 'YYYY-MM-DD"T"HH24:MI'),
             'items', (select count(*) from ph.offer_items oi where oi.offer_id = o.id), 'state', ph.offer_state(o),
             'user', (select st.name from ph.staff st where st.user_id = o.created_by))
             order by o.starts_at desc, o.id desc)
    from ph.offers o
    where case when v_all then (o.stopped_at is null and o.ends_at >= now()) or o.starts_at > now() - interval '1 year'
               when v_old then (o.stopped_at is not null or o.ends_at < now()) and o.starts_at > now() - interval '1 year'
               else o.stopped_at is null and o.ends_at >= now() end), '[]'::jsonb);
end $$;

-- «[F10] حفظ» و«ابدأ»: {"id", "client_uuid", "name", "pct", "from", "to", "items", "draft": true|false}
create or replace function ph.save_offer(p jsonb) returns jsonb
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
  v_draft boolean := coalesce((p ->> 'draft')::boolean, false);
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
    insert into ph.offers (name, pct, starts_at, ends_at, client_uuid, created_by, draft)
    values (v_name, v_pct, v_from, v_to, v_uuid, auth.uid(), v_draft) returning * into o;
  else
    select * into o from ph.offers y where y.id = v_id for update;
    if not found then raise exception 'العرض ده مش موجود'; end if;
    if o.stopped_at is not null then raise exception 'العرض «%» اتوقف: مايتعدّلش', o.name; end if;
    if o.ends_at < now() then raise exception 'العرض «%» خلص: مايتعدّلش', o.name; end if;
    -- «[F10] حفظ» على عرض بدأ بيحفظ التعديل وهو شغال؛ «ابدأ» على عرض محفوظ بيشغّله
    update ph.offers y set name = v_name, pct = v_pct, starts_at = v_from, ends_at = v_to, client_uuid = coalesce(v_uuid, y.client_uuid), updated_at = now(),
                           draft = y.draft and v_draft
    where y.id = o.id returning * into o;
    delete from ph.offer_items y where y.offer_id = o.id;
  end if;

  for v_item in select distinct (e #>> '{}')::bigint from jsonb_array_elements(p -> 'items') e loop
    select * into i from ph.items y where y.id = v_item;
    if not found then raise exception 'الصنف % مش موجود', v_item; end if;
    if not i.active then raise exception '% ملغى: مايدخلش في عرض', i.name_en; end if;
    if i.variable_price or i.pass_through then raise exception 'سعر % بيتكتب ساعة البيع: مايدخلش في عرض', i.name_en; end if;
    if i.public_price is null then raise exception '% مالوش سعر: اكتب سعره في كارت الصنف', i.name_en; end if;
    -- العرض المحفوظ (مابدأش) مابيقفلش الصنف؛ الشرط وقت «ابدأ»
    if not o.draft then
      select y.* into x from ph.offer_items oi join ph.offers y on y.id = oi.offer_id
       where oi.item_id = i.id and y.id <> o.id and y.stopped_at is null and not y.draft and y.starts_at <= o.ends_at and y.ends_at >= o.starts_at limit 1;
      if found then raise exception '% عليه عرض «%» في نفس الوقت', i.name_en, x.name; end if;
    end if;
    insert into ph.offer_items (offer_id, item_id) values (o.id, i.id);
  end loop;
  return jsonb_build_object('id', o.id, 'repeat', false, 'draft', o.draft);
end $$;

-- شاشة البيع: زي 202612095800 والعرض المحفوظ (مابدأش) مالوش أثر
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
    -- المرتجع: الصنف له صلاحية؟ وآخر الصلاحيات اللي اتسجلت عليه (عشان الشاشة تسأل «الصلاحية المطبوعة» وتقترح)
    'has_expiry', ph.item_has_expiry(i.id),
    'known_x', coalesce((select jsonb_agg(k.m order by k.m desc) from (
      select distinct to_char(bt.expiry, 'YYYY-MM') as m from ph.batches bt
      where bt.item_id = i.id and bt.expiry is not null order by 1 desc limit 6) k), '[]'::jsonb),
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
    where oi.item_id = i.id and o.stopped_at is null and not o.draft and now() >= o.starts_at and now() <= o.ends_at and not (i.variable_price or i.pass_through)
    order by o.pct desc, o.id limit 1) off on true
  where ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;
