-- 202612109400_agza_hd_cards — أجزا (2026-12-11): «كروت العملاء - توصيل طلبات» زي فارما فلاي (البنود 279 و280).
--   فارما فلاي frmCustomersHDCollectData «حساب جديد»: اللقب، الإسم، رقم المبنى، إسم الشارع، المنطقة، رقم الدور، رقم الشقة، معلومات اخرى،
--   [F2] أرقام التليفون / [Del] حذف رقم، خصم، «تمكين العميل من الشراء نقدا»
--   (Cards: Title، BuildingNum، StreetName، District، Floor، Appartment، AddressDetails، DiscountRule، IsCashCustomer).
--   frmCustomersHDSearch «بحث عن حساب»: «جزء من الأسم» + رقم التليفون (الشاشة بتعمله بخانتين فوق القايمة).
--   في أجزا:
--   1) ph.customers: title، building، street، floor، flat. المنطقة = area، و«معلومات اخرى» = address (زي AddressDetails).
--   2) ph.save_customer: كارت التوصيل ("delivery": true) بيبعت العنوان المفصّل والخصم و"cash_ok" («تمكين العميل من الشراء نقدا» = is_cash،
--      بيتشال كمان لو اتشال العلامة)، ومابيلمسش حد الأجل وشروط التعاقد (مش في كارته). الخصم للمالك والمدير بس زي باقي الكروت.
--   3) ph.customer_card بيرجّع العنوان المفصّل. ph.import_hd_customers بيجيبه من فارما فلاي (بعد import_cash_customers).
-- الرجوع: ph.save_customer و ph.customer_card زي 202612109300؛ drop function ph.import_hd_customers()؛
--   alter table ph.customers drop column title, drop column building, drop column street, drop column floor, drop column flat;
--   alter table stage.customers drop column title, drop column building, drop column street, drop column floor, drop column flat.

alter table stage.customers add column title text, add column building text, add column street text, add column floor text, add column flat text;
alter table ph.customers
  add column title    text check (char_length(title) <= 30),
  add column building text check (char_length(building) <= 20),
  add column street   text check (char_length(street) <= 120),
  add column floor    text check (char_length(floor) <= 20),
  add column flat     text check (char_length(flat) <= 20);
comment on column ph.customers.title is '«اللقب» في كارت عميل التوصيل (فارما فلاي Cards.Title)';
comment on column ph.customers.building is '«رقم المبنى» (فارما فلاي Cards.BuildingNum)';
comment on column ph.customers.street is '«إسم الشارع» (فارما فلاي Cards.StreetName)';
comment on column ph.customers.floor is '«رقم الدور» (فارما فلاي Cards.Floor)';
comment on column ph.customers.flat is '«رقم الشقة» (فارما فلاي Cards.Appartment)';

-- نفس 202612109300 + كارت التوصيل: title / building / street / floor / flat و cash_ok («تمكين العميل من الشراء نقدا»)
create or replace function ph.save_customer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     bigint := (p ->> 'id')::bigint;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_phones text[] := ph.card_phones(p -> 'phones');
  v_keep   text[] := '{}';
  v_main   text;
  v_warn   text;
  v_x      text;
  v_n      text;
  v_owner  text;
  v_limit  numeric := coalesce((p ->> 'credit_limit')::numeric, 0);
  v_max    numeric := coalesce((p ->> 'max_ticket')::numeric, 0);
  v_deliv  boolean := coalesce((p ->> 'delivery')::boolean, false);
  v_cash   boolean := coalesce((p ->> 'cash')::boolean, false);
  v_disc   numeric := round(nullif(p ->> 'discount_pct', '')::numeric, 2);
  v_was    numeric;
  v_city   text := nullif(btrim(coalesce(p ->> 'city', '')), '');
  v_email  text := nullif(btrim(coalesce(p ->> 'email', '')), '');
  v_subs   boolean := (p ->> 'subs')::boolean;
  v_pb     numeric := round(nullif(p ->> 'pay_before', '')::numeric, 2);
  v_pa     numeric := round(nullif(p ->> 'pay_after', '')::numeric, 2);
  v_fee    numeric := round(nullif(p ->> 'fixed_fee', '')::numeric, 2);
  v_pvar   boolean := (p ->> 'pay_variable')::boolean;
  v_cashok boolean := (p ->> 'cash_ok')::boolean;
  v_title  text := nullif(btrim(coalesce(p ->> 'title', '')), '');
  v_bld    text := nullif(btrim(coalesce(p ->> 'building', '')), '');
  v_street text := nullif(btrim(coalesce(p ->> 'street', '')), '');
  v_floor  text := nullif(btrim(coalesce(p ->> 'floor', '')), '');
  v_flat   text := nullif(btrim(coalesce(p ->> 'flat', '')), '');
  v_old    ph.customers;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'اكتب اسم العميل (أقصاه 80 حرف)'; end if;
  if v_limit < 0 or v_max < 0 then raise exception 'الحد مايبقاش بالسالب'; end if;
  if v_disc < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if v_disc > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
  if char_length(v_city) > 80 then raise exception 'المدينة: 80 حرف بالكتير'; end if;
  if char_length(v_email) > 120 then raise exception 'البريد الالكترونى: 120 حرف بالكتير'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'البريد الالكترونى مش مظبوط'; end if;
  if char_length(v_title) > 30 then raise exception 'اللقب: 30 حرف بالكتير'; end if;
  if char_length(v_bld) > 20 or char_length(v_floor) > 20 or char_length(v_flat) > 20 then raise exception 'رقم المبنى والدور والشقة: 20 حرف بالكتير'; end if;
  if char_length(v_street) > 120 then raise exception 'إسم الشارع: 120 حرف بالكتير'; end if;
  if v_id is not null and not exists (select 1 from ph.customers where id = v_id) then raise exception 'العميل مش موجود'; end if;
  if v_pb < 0 or v_pb > 100 or v_pa < 0 or v_pa > 100 then raise exception 'نسبة التحمل من 0 لـ 100%%'; end if;
  if v_fee < 0 or v_fee > 10000 then raise exception 'القيمة الثابتة لكل مبيعة من 0 لـ 10000'; end if;
  select * into v_old from ph.customers where id = v_id;
  -- نسبة التحمل والدمغة فلوس: للمالك والمدير بس (زي نسبة الخصم)
  if ((v_pb is not null and v_pb <> coalesce(v_old.pay_before, 0)) or (v_pa is not null and v_pa <> coalesce(v_old.pay_after, 0))
      or (v_fee is not null and v_fee <> coalesce(v_old.fixed_fee, 0)) or (v_pvar is not null and v_pvar <> coalesce(v_old.pay_variable, false)))
     and not ph.has_role(array['owner', 'manager']) then
    raise exception 'نسبة التحمل والقيمة الثابتة للمالك والمدير بس' using errcode = '42501';
  end if;
  select discount_pct into v_was from ph.customers where id = v_id;
  v_disc := coalesce(v_disc, v_was, 0);
  if v_disc <> coalesce(v_was, 0) and not ph.has_role(array['owner', 'manager']) then
    raise exception 'نسبة خصم العميل للمالك والمدير بس' using errcode = '42501';
  end if;

  -- الرقم الأساسي = أول رقم سليم مش متسجل على عميل تاني (فارما فلاي بيسمح بنفس الرقم على كارتين: بننبّه بس)
  foreach v_x in array v_phones loop
    v_n := ph.norm_phone(v_x);
    select c.name into v_owner from ph.customers c where c.id is distinct from v_id and (c.phone = v_n or v_n = any (c.other_phones)) limit 1;
    if v_owner is not null and v_warn is null then v_warn := 'الرقم ' || v_x || ' متسجل كمان على «' || v_owner || '»'; end if;
    if v_main is null and v_n is not null and not exists (select 1 from ph.customers c where c.id is distinct from v_id and c.phone = v_n) then
      v_main := v_n;
    else
      v_keep := v_keep || coalesce(v_n, v_x);
    end if;
  end loop;

  if v_id is null then
    -- فارما فلاي: «هذا الأسم تمت اضافته من قبل» للعميل النقدي الجديد بنفس الاسم
    if v_cash and exists (select 1 from ph.customers c where c.is_cash and lower(btrim(c.name)) = lower(v_name)) then
      raise exception 'هذا الأسم تمت اضافته من قبل';
    end if;
    insert into ph.customers (name, source, is_credit, is_delivery, is_cash)
    values (v_name, 'counter', not v_deliv and not v_cash, v_deliv, v_cash) returning id into v_id;
  end if;
  update ph.customers set
    name = v_name, phone = v_main, other_phones = v_keep,
    -- كارت النقدي والتوصيل مافيهمش شروط التعاقد والحدود: اللي مش مبعوت بيفضل زي ما هو (العميل ممكن يبقى آجل ونقدي وتوصيل)
    area = case when v_cash and not (p ? 'area') then area else nullif(btrim(coalesce(p ->> 'area', '')), '') end,
    address = nullif(btrim(coalesce(p ->> 'address', '')), ''),
    terms = case when (v_cash or v_deliv) and not (p ? 'terms') then terms else nullif(btrim(coalesce(p ->> 'terms', '')), '') end,
    credit_limit = case when (v_cash or v_deliv) and not (p ? 'credit_limit') then credit_limit else v_limit end,
    max_ticket = case when (v_cash or v_deliv) and not (p ? 'max_ticket') then max_ticket else v_max end,
    discount_pct = v_disc,
    city = case when p ? 'city' then v_city else city end,
    email = case when p ? 'email' then v_email else email end,
    title = case when p ? 'title' then v_title else title end,
    building = case when p ? 'building' then v_bld else building end,
    street = case when p ? 'street' then v_street else street end,
    floor = case when p ? 'floor' then v_floor else floor end,
    flat = case when p ? 'flat' then v_flat else flat end,
    has_subs = coalesce(v_subs, has_subs),
    pay_before = coalesce(v_pb, pay_before), pay_after = coalesce(v_pa, pay_after), fixed_fee = coalesce(v_fee, fixed_fee), pay_variable = coalesce(v_pvar, pay_variable),
    is_credit = is_credit or (not v_deliv and not v_cash), is_delivery = is_delivery or v_deliv,
    -- «تمكين العميل من الشراء نقدا» في كارت التوصيل بيحط العميل في النقدي أو بيشيله (فارما فلاي علامة واحدة IsCashCustomer)
    is_cash = case when v_deliv and v_cashok is not null then v_cashok else is_cash or v_cash end
  where id = v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'warn', v_warn);
end $$;

create or replace function ph.customer_card(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'code', coalesce(c.legacy_id, c.id::text), 'name', c.name,
    'phones', coalesce((select jsonb_agg(ph.show_phone(t.v) order by t.o)
                          from unnest(array_remove(array[c.phone] || c.other_phones, null)) with ordinality t(v, o)), '[]'::jsonb),
    'area', c.area, 'address', c.address, 'terms', c.terms, 'credit_limit', c.credit_limit, 'max_ticket', c.max_ticket,
    'discount_pct', c.discount_pct, 'city', c.city, 'email', c.email, 'has_subs', c.has_subs,
    'pay_before', c.pay_before, 'pay_after', c.pay_after, 'pay_variable', c.pay_variable, 'fixed_fee', c.fixed_fee,
    'title', c.title, 'building', c.building, 'street', c.street, 'floor', c.floor, 'flat', c.flat,
    'subs_n', (select count(*) from ph.customer_subs s where s.customer_id = c.id and s.active),
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'is_cash', c.is_cash, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- النقل من فارما فلاي: العنوان المفصّل لكل عميل (الكارت بتاعنا مابيتلمسش لو اتكتب فيه حاجة)
create function ph.import_hd_customers() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.customers c set
    title = coalesce(c.title, left(nullif(btrim(x.title), ''), 30)),
    building = coalesce(c.building, left(nullif(btrim(x.building), ''), 20)),
    street = coalesce(c.street, left(nullif(btrim(x.street), ''), 120)),
    floor = coalesce(c.floor, left(nullif(btrim(x.floor), ''), 20)),
    flat = coalesce(c.flat, left(nullif(btrim(x.flat), ''), 20))
  from stage.customers x
  where x.code = c.legacy_id
    and coalesce(nullif(btrim(x.title), ''), nullif(btrim(x.building), ''), nullif(btrim(x.street), ''), nullif(btrim(x.floor), ''), nullif(btrim(x.flat), '')) is not null;
  select jsonb_build_object('hd', (select count(*) from ph.customers where is_delivery),
                            'hd_cash', (select count(*) from ph.customers where is_delivery and is_cash),
                            'with_address', (select count(*) from ph.customers where coalesce(building, street, floor, flat) is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('hd_customers', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_hd_customers() from public, anon, authenticated;
