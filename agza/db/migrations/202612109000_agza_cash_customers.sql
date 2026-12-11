-- 202612109000_agza_cash_customers — أجزا (2026-12-11): «كروت العملاء - نقدا» زي فارما فلاي (البنود 72 و482 و486).
--   فارما فلاي: Cards.IsCashCustomer، وشاشة «بيانات عميل نقدى» (اسم العميل، العنوان، المدينة، البريد الالكترونى، نسبة خصم على المبيعات)،
--   و«قائمة العملاء النقدى» («طباعة كارت للعميل»)، و«تقرير العملاء النقدي» (المبيعات لكل عميل)، وشباك «مبيعات نقدية» فيه «كود العميل» و«اسم العميل»
--   («اختيار عميل نقدى») وخصمه من كارته (Select DiscountRule from Cards). الإعدادين UseCashCustomers وCashCustomerMust.
--   في أجزا:
--   1) ph.customers.is_cash / city / email، بتتنقل من فارما فلاي (ph.import_cash_customers بعد import_customer_discounts).
--   2) ph.save_customer بياخد "cash": true (كارت نقدي) والمدينة والبريد؛ والخصم زي ما هو للمالك والمدير بس.
--   3) ph.settings.use_cash_customers («استخدام العملاء النقدى» في البيع) و cash_customer_must («لازم يتختار عميل نقدى مع كل بيعة نقدية»)،
--      وph.receipt_info بيبعتهم لشاشة البيع.
--   4) ph.cash_customers_report: كل عميل نقدي ومبيعاته (عدد الفواتير، الصافي بعد المرتجع، آخر شرا) في فترة أو من الأول.
--   البيعة النقدية بعميل نقدي = بيعة نقدية عادية عليها customer_id (المدفوع كله، مفيش آجل): ph.post_sale بيقبلها من زمان.
-- الرجوع: drop function ph.import_cash_customers(), ph.cash_customers_report(jsonb)؛ وph.save_customer / ph.customer_card / ph.v_customer_pick
--   زي 202612106900، وph.save_settings زي 202612108000، وph.receipt_info زي 202612108800؛
--   alter table ph.customers drop column is_cash, drop column city, drop column email; alter table stage.customers drop column is_cash,
--   drop column city, drop column email; alter table ph.settings drop column use_cash_customers, drop column cash_customer_must؛
--   وmenu_rpcs زي ما كانت (save_customer و card_set_active من غير cashcards).

alter table stage.customers add column is_cash boolean not null default false, add column city text, add column email text;
alter table ph.customers
  add column is_cash boolean not null default false,
  add column city    text check (char_length(city) <= 80),
  add column email   text check (char_length(email) <= 120);
comment on column ph.customers.is_cash is '«كروت العملاء - نقدا» (فارما فلاي Cards.IsCashCustomer): بيتختار في شباك «مبيعات نقدية» وخصمه بيتحط من كارته';

alter table ph.settings
  add column use_cash_customers boolean not null default false,
  add column cash_customer_must boolean not null default false;
comment on column ph.settings.use_cash_customers is '«استخدام العملاء النقدى» (فارما فلاي UseCashCustomers): شباك «مبيعات نقدية» فيه كود واسم العميل النقدي';
comment on column ph.settings.cash_customer_must is '«لازم يتختار عميل نقدى مع كل بيعة نقدية» (فارما فلاي CashCustomerMust)';

-- العميل في الاختيار: + هل هو عميل نقدي (شباك «مبيعات نقدية» بيدوّر في العملاء النقديين بس)
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct, c.is_cash
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id;

-- {"id": فاضي = جديد, "name", "phones": [], "area", "address", "terms", "credit_limit", "max_ticket", "discount_pct",
--  "delivery": true لكارت التوصيل، "cash": true لكارت العميل النقدي، "city", "email"}
-- discount_pct مش مبعوت = زي ما هو. تغييره للمالك والمدير بس. city / email مش مبعوتين = زي ما هما (كارت الآجل مابيبعتهمش)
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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'اكتب اسم العميل (أقصاه 80 حرف)'; end if;
  if v_limit < 0 or v_max < 0 then raise exception 'الحد مايبقاش بالسالب'; end if;
  if v_disc < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if v_disc > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
  if char_length(v_city) > 80 then raise exception 'المدينة: 80 حرف بالكتير'; end if;
  if char_length(v_email) > 120 then raise exception 'البريد الالكترونى: 120 حرف بالكتير'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'البريد الالكترونى مش مظبوط'; end if;
  if v_id is not null and not exists (select 1 from ph.customers where id = v_id) then raise exception 'العميل مش موجود'; end if;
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
    -- كارت النقدي مافيهوش المنطقة وشروط التعاقد والحدود: اللي مش مبعوت بيفضل زي ما هو (العميل ممكن يبقى آجل ونقدي)
    area = case when v_cash and not (p ? 'area') then area else nullif(btrim(coalesce(p ->> 'area', '')), '') end,
    address = nullif(btrim(coalesce(p ->> 'address', '')), ''),
    terms = case when v_cash and not (p ? 'terms') then terms else nullif(btrim(coalesce(p ->> 'terms', '')), '') end,
    credit_limit = case when v_cash and not (p ? 'credit_limit') then credit_limit else v_limit end,
    max_ticket = case when v_cash and not (p ? 'max_ticket') then max_ticket else v_max end,
    discount_pct = v_disc,
    city = case when p ? 'city' then v_city else city end,
    email = case when p ? 'email' then v_email else email end,
    is_credit = is_credit or (not v_deliv and not v_cash), is_delivery = is_delivery or v_deliv, is_cash = is_cash or v_cash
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
    'discount_pct', c.discount_pct, 'city', c.city, 'email', c.email,
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'is_cash', c.is_cash, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- «تقرير العملاء النقدي» (فارما فلاي: الاسم، المبيعات، العنوان، المدينة، البريد، الخصم): {"from", "to"} اختياري (فاضي = من الأول).
-- المبيعات = صافي الفواتير بعد الخصم ناقص المرتجعات، وعدد الفواتير وآخر شرا (لمستنا)
create function ph.cash_customers_report(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date := nullif(p ->> 'from', '')::date;
  v_to   date := nullif(p ->> 'to', '')::date;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (select coalesce(jsonb_agg(jsonb_build_object(
             'id', c.id, 'code', coalesce(c.legacy_id, c.id::text), 'name', c.name, 'phone', ph.show_phone(c.phone),
             'address', c.address, 'city', c.city, 'email', c.email, 'discount_pct', c.discount_pct, 'active', c.active,
             'sales_n', coalesce(s.n, 0), 'returns_n', coalesce(r.n, 0),
             'total', coalesce(s.total, 0) - coalesce(r.total, 0), 'last_at', s.last_at)
           order by c.name, c.id), '[]'::jsonb)
          from ph.customers c
          left join lateral (select count(*) as n, sum(x.total) as total, max(x.at) as last_at from ph.sales x
                             where x.customer_id = c.id and x.status = 'posted'
                               and (v_from is null or x.business_day >= v_from) and (v_to is null or x.business_day <= v_to)) s on true
          left join lateral (select count(*) as n, sum(y.total) as total from ph.sale_returns y
                             where y.customer_id = c.id
                               and (v_from is null or y.business_day >= v_from) and (v_to is null or y.business_day <= v_to)) r on true
          where c.is_cash);
end $$;
revoke all on function ph.cash_customers_report(jsonb) from public, anon;
grant execute on function ph.cash_customers_report(jsonb) to authenticated;

-- النقل (بعد ph.import_customer_discounts): العملاء النقديين ومدينتهم وبريدهم من كارتهم في فارما فلاي
create function ph.import_cash_customers() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.customers c set
    is_cash = c.is_cash or x.is_cash,
    city = coalesce(c.city, left(nullif(btrim(x.city), ''), 80)),
    email = coalesce(c.email, left(nullif(btrim(x.email), ''), 120))
  from stage.customers x
  where x.code = c.legacy_id and (x.is_cash or nullif(btrim(x.city), '') is not null or nullif(btrim(x.email), '') is not null);
  select jsonb_build_object('cash', (select count(*) from ph.customers where is_cash),
                            'cash_active', (select count(*) from ph.customers where is_cash and active),
                            'with_city', (select count(*) from ph.customers where city is not null)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cash_customers', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_cash_customers() from public, anon, authenticated;

-- نفس 202612108000 + use_cash_customers و cash_customer_must
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric;
begin
  perform ph.require_role(array['owner']);
  if char_length(btrim(coalesce(p ->> 'pharmacy_name', ''))) < 2 then raise exception 'اكتب اسم المنشأة'; end if;
  if coalesce((p ->> 'day_starts_at')::integer, 6) not between 0 and 12 then raise exception 'بداية اليوم من 0 لـ 12 الصبح'; end if;
  select coalesce(array_agg(btrim(d) order by n), '{}') into v_dirs
  from jsonb_array_elements_text(coalesce(p -> 'backup_dirs', '[]'::jsonb)) with ordinality x (d, n) where btrim(d) <> '';
  if cardinality(v_dirs) not between 1 and 3 then raise exception 'مكان النسخ الاحتياطية: من مكان لـ 3'; end if;
  if exists (select 1 from unnest(v_dirs) d where d !~ '^[A-Za-z]:\\' or d ~ '[<>"|?*]' or char_length(d) > 200) then
    raise exception 'مكان النسخ لازم يبقى فولدر على الجهاز، زي D:\AgzaBackups';
  end if;
  select coalesce(array_agg(left(btrim(coalesce(x.l, '')), 60) order by x.n), '{}') into v_lines
  from jsonb_array_elements_text(coalesce(p -> 'receipt_lines', '[]'::jsonb)) with ordinality x (l, n) where x.n <= 5;
  if coalesce(p ->> 'receipt_order', 'sale') not in ('sale', 'abc', 'abc_grouped') then raise exception 'ترتيب الأصناف في الإيصال مش معروف'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
  v_keep := round(coalesce(nullif(p ->> 'drawer_keep', '')::numeric, 0), 2);
  if p ? 'drawer_keep' and (v_keep < 0 or v_keep >= 1000000) then raise exception 'المبلغ الذى سيبقى بالخزينة: من صفر لأقل من مليون'; end if;
  update ph.settings set
    pharmacy_name = left(btrim(p ->> 'pharmacy_name'), 120),
    name_en = nullif(left(btrim(coalesce(p ->> 'name_en', '')), 120), ''),
    address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    city = nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''),
    tel = nullif(left(btrim(coalesce(p ->> 'tel', '')), 40), ''),
    tel2 = nullif(left(btrim(coalesce(p ->> 'tel2', '')), 40), ''),
    cashier_name = coalesce(nullif(left(btrim(coalesce(p ->> 'cashier_name', '')), 40), ''), 'POS'),
    day_starts_at = coalesce((p ->> 'day_starts_at')::smallint, day_starts_at),
    backup_dirs = v_dirs,
    backup_every_hours = least(greatest(coalesce((p ->> 'backup_every_hours')::integer, 0), 0), 24),
    backup_keep = least(greatest(coalesce((p ->> 'backup_keep')::integer, 8), 1), 60),
    receipt_lines = case when p ? 'receipt_lines' then v_lines else receipt_lines end,
    receipt_after_cash = coalesce((p ->> 'receipt_after_cash')::boolean, receipt_after_cash),
    receipt_after_credit = coalesce((p ->> 'receipt_after_credit')::boolean, receipt_after_credit),
    receipt_copies = least(greatest(coalesce((p ->> 'receipt_copies')::integer, receipt_copies), 1), 5),
    receipt_order = coalesce(p ->> 'receipt_order', receipt_order),
    max_discount = case when p ? 'max_discount' then nullif(round(coalesce(nullif(p ->> 'max_discount', '')::numeric, 0), 2), 0) else max_discount end,
    drawer_keep = case when p ? 'drawer_keep' then v_keep else drawer_keep end,
    backup_on_exit = coalesce((p ->> 'backup_on_exit')::boolean, backup_on_exit),
    backup_idle_minutes = case when p ? 'backup_idle_minutes' then least(greatest(coalesce(nullif(p ->> 'backup_idle_minutes', '')::integer, 0), 0), 600) else backup_idle_minutes end,
    use_cash_customers = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers),
    -- «لازم يتختار» من غير «استخدام العملاء النقدى» مالوش معنى: بيتقفل معاه
    cash_customer_must = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers) and coalesce((p ->> 'cash_customer_must')::boolean, cash_customer_must),
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

-- نفس 202612108800 + cash_customers و cash_customer_must لشباك «مبيعات نقدية»
create or replace function ph.receipt_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy_name', s.pharmacy_name, 'address', s.address, 'tel', s.tel, 'tel2', s.tel2,
           'cashier_name', s.cashier_name, 'lines', to_jsonb(s.receipt_lines), 'after_cash', s.receipt_after_cash,
           'after_credit', s.receipt_after_credit, 'copies', s.receipt_copies, 'order', s.receipt_order, 'max_discount', s.max_discount,
           'pay_methods', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'name', m.name_ar) order by array_position(array['card', 'wallet', 'instapay'], m.code))
                                    from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id
                                    where m.code not in ('cash', 'credit') and a.active), '[]'::jsonb),
           -- فيه كوبونات عليها رصيد: شباك الدفع بيعرض سطر «كوبون»
           'coupons', exists (select 1 from ph.gift_cards g where g.balance > 0 and (g.expires_on is null or g.expires_on >= ph.business_day())),
           'cash_customers', s.use_cash_customers, 'cash_customer_must', s.cash_customer_must)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- القايمة: «كروت العملاء ← نقدا» بتحفظ وتشيل الكروت، والتقرير منها
update ph.menu_rpcs set keys = '{creditcards,hdcards,cashcards}' where path = 'rpc/save_customer';
update ph.menu_rpcs set keys = '{creditcards,hdcards,cashcards,suppliers}' where path = 'rpc/card_set_active';
insert into ph.menu_rpcs (path, keys) values ('rpc/cash_customers_report', '{cashcards}');
