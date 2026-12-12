-- 202612121300_agza_wholesale_customers — أجزا (2026-12-12): «كروت العملاء ← عملاء الجملة» زي فارما فلاي «بيانات عميل» (CustomersWholeSalesData،
--   Cards.IsCustomer): الإسم، «تطبيق ضريبة مبيعات على هذا العميل»، خصم اضافى، اضافة، قيمة مضافة (= الدمغة fixed_fee)، حد الائتمان، نوع التسعير،
--   طريقة الدفع، مندوب البيع، مندوب التوزيع، خصم السطر، «تفضيل اخر سعر بيع لهذا العميل ان وجد»، المدينة، العنوان، المنطقة، والتليفونات.
--   رسايل فارما فلاي: «لم يتم اختيار نوع التسعير»، «لم يتم اختيار طريقة الدفع»، «تم تسجيل اسم هذا العميل من قبل».
--   أنواع التسعير (فارما فلاي PricingID، 1 من الأول): 1 سعر الجمهور، 2 سعر الجملة، 3 سعر الموزع (خصم الجملة / خصم الموزع بتوع الصنف: Items.Discount1 / Discount2،
--   «طباعة خصم الجملة / الموزع»). فاتورة الجملة نفسها (wholeSales2) في الدفعة اللي بعدها.
--   لمستنا: المندوبين من «كروت الموظفين» (فارما فلاي كروت لوحدها IsSalesRep / IsDistributorRep)، والخصومات ونوع التسعير والضريبة للمالك والمدير بس.
-- الرجوع: ph.save_customer و ph.customer_card زي 202612121200؛ drop function ph.wholesale_lists(), ph.import_wholesale_customers()؛
--   alter table ph.customers drop column is_wholesale, drop column pricing_type, drop column line_discount, drop column extra_discount,
--   drop column extra_charge, drop column tax_enabled, drop column pay_method, drop column sales_rep_id, drop column dist_rep_id, drop column prefer_last_price؛
--   alter table stage.customers drop column is_wholesale, drop column pricing_type, drop column line_discount, drop column extra_discount,
--   drop column extra_charge, drop column tax_enabled, drop column prefer_last_price؛ menu_rpcs من غير wholesalecards و rpc/wholesale_lists.

alter table stage.customers
  add column is_wholesale boolean not null default false, add column pricing_type integer, add column line_discount numeric,
  add column extra_discount numeric, add column extra_charge numeric, add column tax_enabled boolean not null default false,
  add column prefer_last_price boolean not null default false;
alter table ph.customers
  add column is_wholesale      boolean not null default false,
  add column pricing_type      smallint not null default 1 check (pricing_type in (1, 2, 3)),
  add column line_discount     numeric(5, 2) not null default 0 check (line_discount between 0 and 100),
  add column extra_discount    numeric(5, 2) not null default 0 check (extra_discount between 0 and 100),
  add column extra_charge      numeric(5, 2) not null default 0 check (extra_charge between 0 and 100),
  add column tax_enabled       boolean not null default false,
  add column pay_method        text references ph.payment_methods (code),
  add column sales_rep_id      integer references ph.employees (id),
  add column dist_rep_id       integer references ph.employees (id),
  add column prefer_last_price boolean not null default false;
comment on column ph.customers.is_wholesale is '«عميل جملة» (فارما فلاي Cards.IsCustomer)';
comment on column ph.customers.pricing_type is '«نوع التسعير»: 1 سعر الجمهور، 2 سعر الجملة، 3 سعر الموزع (فارما فلاي Cards.PricingID)';
comment on column ph.customers.line_discount is '«خصم السطر» % لعميل الجملة (فارما فلاي Cards.LineDiscount)';
comment on column ph.customers.extra_discount is '«خصم اضافى» % على فاتورة الجملة (فارما فلاي Cards.Extra_Discount)';
comment on column ph.customers.extra_charge is '«اضافة» % على فاتورة الجملة (فارما فلاي Cards.Extra_Charge)';
comment on column ph.customers.tax_enabled is '«تطبيق ضريبة مبيعات على هذا العميل» (فارما فلاي Cards.Taxable)';
comment on column ph.customers.pay_method is '«طريقة الدفع» لعميل الجملة (فارما فلاي Cards.MethodOfPaymentID)';
comment on column ph.customers.sales_rep_id is '«مندوب البيع» (فارما فلاي Cards.SalesRepID): من كروت الموظفين';
comment on column ph.customers.dist_rep_id is '«مندوب التوزيع» (فارما فلاي Cards.DistributionRepID): من كروت الموظفين';
comment on column ph.customers.prefer_last_price is '«تفضيل اخر سعر بيع لهذا العميل ان وجد» (فارما فلاي Cards.WholeSalesPreferLastSellingPrice)';

-- نفس 202612121200 + كارت عميل الجملة ("wholesale": true)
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
  v_pat    boolean := coalesce((p ->> 'patient')::boolean, false);
  v_birth  integer := nullif(btrim(coalesce(p ->> 'birth_year', '')), '')::integer;
  v_nat    text := nullif(btrim(coalesce(p ->> 'nationality', '')), '');
  v_whole  boolean := coalesce((p ->> 'wholesale')::boolean, false);
  v_ptype  smallint := nullif(btrim(coalesce(p ->> 'pricing_type', '')), '')::smallint;
  v_ldisc  numeric := round(nullif(p ->> 'line_discount', '')::numeric, 2);
  v_xdisc  numeric := round(nullif(p ->> 'extra_discount', '')::numeric, 2);
  v_xchg   numeric := round(nullif(p ->> 'extra_charge', '')::numeric, 2);
  v_tax    boolean := (p ->> 'tax_enabled')::boolean;
  v_pm     text := nullif(btrim(coalesce(p ->> 'pay_method', '')), '');
  v_srep   integer := nullif(btrim(coalesce(p ->> 'sales_rep_id', '')), '')::integer;
  v_drep   integer := nullif(btrim(coalesce(p ->> 'dist_rep_id', '')), '')::integer;
  v_plast  boolean := (p ->> 'prefer_last_price')::boolean;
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
  if v_birth is not null and (v_birth < 1900 or v_birth > extract(year from now())::integer) then raise exception 'سنة الميلاد مش مظبوطة'; end if;
  if char_length(v_nat) > 25 then raise exception 'الجنسية: 25 حرف بالكتير'; end if;
  -- فارما فلاي (PatientData): اسم مريض متسجل قبل كده مرفوض، في الإضافة والتعديل
  if v_pat and exists (select 1 from ph.customers c where c.is_patient and c.id is distinct from v_id and lower(btrim(c.name)) = lower(v_name)) then
    raise exception 'يوجد عميل مسجل بنفس الأسم من قبل يجب ادخال اسم اخر';
  end if;
  if v_pb < 0 or v_pb > 100 or v_pa < 0 or v_pa > 100 then raise exception 'نسبة التحمل من 0 لـ 100%%'; end if;
  if v_fee < 0 or v_fee > 10000 then raise exception 'القيمة الثابتة لكل مبيعة من 0 لـ 10000'; end if;
  select * into v_old from ph.customers where id = v_id;
  -- «بيانات عميل» الجملة زي فارما فلاي (CustomersWholeSalesData): نوع التسعير وطريقة الدفع لازم، والاسم المكرر بين عملاء الجملة مرفوض
  if v_whole then
    -- اللي مش مبعوت بيفضل زي ما هو (الصيدلي مابيبعتش الخصومات)
    v_ptype := coalesce(v_ptype, v_old.pricing_type); v_pm := coalesce(v_pm, v_old.pay_method);
    v_ldisc := coalesce(v_ldisc, v_old.line_discount, 0); v_xdisc := coalesce(v_xdisc, v_old.extra_discount, 0); v_xchg := coalesce(v_xchg, v_old.extra_charge, 0);
    v_tax := coalesce(v_tax, v_old.tax_enabled, false); v_plast := coalesce(v_plast, v_old.prefer_last_price, false);
    if not (p ? 'sales_rep_id') then v_srep := v_old.sales_rep_id; end if;
    if not (p ? 'dist_rep_id') then v_drep := v_old.dist_rep_id; end if;
    if v_ptype is null then raise exception 'لم يتم اختيار نوع التسعير'; end if;
    if v_ptype not in (1, 2, 3) then raise exception 'نوع التسعير مش معروف'; end if;
    if v_pm is null then raise exception 'لم يتم اختيار طريقة الدفع'; end if;
    if not exists (select 1 from ph.payment_methods m where m.code = v_pm) then raise exception 'طريقة الدفع مش معروفة: %', v_pm; end if;
    if exists (select 1 from ph.customers c where c.is_wholesale and c.id is distinct from v_id and lower(btrim(c.name)) = lower(v_name)) then
      raise exception 'تم تسجيل اسم هذا العميل من قبل';
    end if;
    if v_ldisc < 0 or v_ldisc > 100 or v_xdisc < 0 or v_xdisc > 100 or v_xchg < 0 or v_xchg > 100 then raise exception 'خصم السطر والخصم الاضافى والاضافة من 0 لـ 100%%'; end if;
    if (v_srep is not null and not exists (select 1 from ph.employees e where e.id = v_srep and e.active))
       or (v_drep is not null and not exists (select 1 from ph.employees e where e.id = v_drep and e.active)) then
      raise exception 'المندوب مش موجود أو موقوف';
    end if;
    -- الخصومات ونوع التسعير والضريبة فلوس: للمالك والمدير بس (زي نسبة خصم العميل)
    if (v_ptype <> coalesce(v_old.pricing_type, 1) or v_ldisc <> coalesce(v_old.line_discount, 0) or v_xdisc <> coalesce(v_old.extra_discount, 0)
        or v_xchg <> coalesce(v_old.extra_charge, 0) or v_tax <> coalesce(v_old.tax_enabled, false) or v_plast <> coalesce(v_old.prefer_last_price, false))
       and not ph.has_role(array['owner', 'manager']) then
      raise exception 'نوع التسعير والخصومات والضريبة لعميل الجملة للمالك والمدير بس' using errcode = '42501';
    end if;
  end if;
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
    insert into ph.customers (name, source, is_credit, is_delivery, is_cash, is_patient, is_wholesale)
    values (v_name, 'counter', not v_deliv and not v_cash and not v_pat and not v_whole, v_deliv, v_cash, v_pat, v_whole) returning id into v_id;
  end if;
  update ph.customers set
    name = v_name, phone = v_main, other_phones = v_keep,
    -- كارت النقدي والتوصيل مافيهمش شروط التعاقد والحدود: اللي مش مبعوت بيفضل زي ما هو (العميل ممكن يبقى آجل ونقدي وتوصيل)
    area = case when (v_cash or v_pat or v_whole) and not (p ? 'area') then area else nullif(btrim(coalesce(p ->> 'area', '')), '') end,
    address = nullif(btrim(coalesce(p ->> 'address', '')), ''),
    terms = case when (v_cash or v_deliv or v_pat or v_whole) and not (p ? 'terms') then terms else nullif(btrim(coalesce(p ->> 'terms', '')), '') end,
    credit_limit = case when (v_cash or v_deliv or v_pat) and not (p ? 'credit_limit') then credit_limit else v_limit end,
    max_ticket = case when (v_cash or v_deliv or v_pat or v_whole) and not (p ? 'max_ticket') then max_ticket else v_max end,
    discount_pct = v_disc,
    city = case when p ? 'city' then v_city else city end,
    email = case when p ? 'email' then v_email else email end,
    title = case when p ? 'title' then v_title else title end,
    building = case when p ? 'building' then v_bld else building end,
    street = case when p ? 'street' then v_street else street end,
    floor = case when p ? 'floor' then v_floor else floor end,
    flat = case when p ? 'flat' then v_flat else flat end,
    birth_year = case when p ? 'birth_year' then v_birth else birth_year end,
    nationality = case when p ? 'nationality' then v_nat else nationality end,
    pricing_type = case when v_whole then v_ptype else pricing_type end,
    line_discount = case when v_whole then v_ldisc else line_discount end,
    extra_discount = case when v_whole then v_xdisc else extra_discount end,
    extra_charge = case when v_whole then v_xchg else extra_charge end,
    tax_enabled = case when v_whole then v_tax else tax_enabled end,
    pay_method = case when v_whole then v_pm else pay_method end,
    sales_rep_id = case when v_whole then v_srep else sales_rep_id end,
    dist_rep_id = case when v_whole then v_drep else dist_rep_id end,
    prefer_last_price = case when v_whole then v_plast else prefer_last_price end,
    has_subs = coalesce(v_subs, has_subs),
    pay_before = coalesce(v_pb, pay_before), pay_after = coalesce(v_pa, pay_after), fixed_fee = coalesce(v_fee, fixed_fee), pay_variable = coalesce(v_pvar, pay_variable),
    is_credit = is_credit or (not v_deliv and not v_cash and not v_pat and not v_whole), is_delivery = is_delivery or v_deliv, is_patient = is_patient or v_pat,
    is_wholesale = is_wholesale or v_whole,
    -- «تمكين العميل من الشراء نقدا» في كارت التوصيل بيحط العميل في النقدي أو بيشيله (فارما فلاي علامة واحدة IsCashCustomer)
    -- وكارت المريض كمان (لمستنا: المريض يبان في «مبيعات نقدية» وفاتورته تطلع باسمه)
    is_cash = case when (v_deliv or v_pat) and v_cashok is not null then v_cashok else is_cash or v_cash end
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
    'is_patient', c.is_patient, 'birth_year', c.birth_year, 'nationality', c.nationality,
    'is_wholesale', c.is_wholesale, 'pricing_type', c.pricing_type, 'line_discount', c.line_discount, 'extra_discount', c.extra_discount,
    'extra_charge', c.extra_charge, 'tax_enabled', c.tax_enabled, 'pay_method', c.pay_method, 'sales_rep_id', c.sales_rep_id, 'dist_rep_id', c.dist_rep_id,
    'prefer_last_price', c.prefer_last_price,
    'subs_n', (select count(*) from ph.customer_subs s where s.customer_id = c.id and s.active),
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'is_cash', c.is_cash, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- القوايم اللي بيختار منها كارت الجملة: طرق الدفع والموظفين الشغالين (المندوبين)
create function ph.wholesale_lists() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['credit', 'cash', 'card', 'wallet', 'instapay'], m.code)) from ph.payment_methods m), '[]'::jsonb),
    'reps', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'no', e.no, 'name', e.name) order by e.name) from ph.employees e where e.active), '[]'::jsonb))
  where ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;
revoke all on function ph.wholesale_lists() from public, anon;
grant execute on function ph.wholesale_lists() to authenticated;

update ph.menu_rpcs set keys = '{creditcards,hdcards,cashcards,patientcards,wholesalecards}' where path = 'rpc/save_customer';
update ph.menu_rpcs set keys = '{creditcards,hdcards,cashcards,patientcards,wholesalecards,suppliers}' where path = 'rpc/card_set_active';
insert into ph.menu_rpcs (path, keys) values ('rpc/wholesale_lists', '{wholesalecards}');

-- النقل من فارما فلاي (Cards.IsCustomer وبيانات الجملة): أول مرة بس (الكارت بتاعنا مابيتلمسش بعد كده)
create function ph.import_wholesale_customers() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.customers c set
    is_wholesale = true,
    pricing_type = case when x.pricing_type between 1 and 3 then x.pricing_type else 1 end,
    line_discount = case when x.line_discount between 0 and 100 then round(x.line_discount, 2) else 0 end,
    extra_discount = case when x.extra_discount between 0 and 100 then round(x.extra_discount, 2) else 0 end,
    extra_charge = case when x.extra_charge between 0 and 100 then round(x.extra_charge, 2) else 0 end,
    tax_enabled = x.tax_enabled, prefer_last_price = x.prefer_last_price,
    pay_method = coalesce(c.pay_method, (select m.code from ph.payment_methods m order by array_position(array['credit', 'cash', 'card', 'wallet', 'instapay'], m.code) limit 1))
  from stage.customers x
  where x.code = c.legacy_id and x.is_wholesale and not c.is_wholesale;
  select jsonb_build_object('wholesale', (select count(*) from ph.customers where is_wholesale),
                            'priced', (select count(*) from ph.customers where is_wholesale and pricing_type <> 1),
                            'taxed', (select count(*) from ph.customers where is_wholesale and tax_enabled)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('wholesale_customers', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_wholesale_customers() from public, anon, authenticated;