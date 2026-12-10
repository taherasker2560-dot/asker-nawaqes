-- 202612106900_agza_customer_discount — أجزا (2026-12-10): «نسبة الخصم الممنوحة للعميل» على كارت العميل الآجل زي فارما فلاي (البندين 79 و275).
--   فارما فلاي (Cards.DiscountRule، وشاشة البيع بتقراه مع اسم العميل «Select Name, DiscountRule, Id From Cards»): العميل اللي على كارته نسبة،
--   البيع الآجل ليه بيتعمل بالخصم ده من إجمالي الفاتورة لوحده.
--   في أجزا: ph.customers.discount_pct (0 = مفيش)، بيتنقل من فارما فلاي (ph.import_customer_discounts بعد import_card_extras)،
--   وبيتعدّل من «بيانات عميل أجل» (المالك والمدير بس: ده خصم فلوس)، وشاشة البيع بتحطه لوحدها في «مبيعات آجلة» لما العميل يتختار.
-- الرجوع: drop function ph.import_customer_discounts(); وph.save_customer / ph.customer_card / ph.v_customer_pick زي 202612071900؛
--   alter table ph.customers drop column discount_pct; alter table stage.customers drop column discount_pct.

alter table stage.customers add column discount_pct numeric;
alter table ph.customers add column discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100);
comment on column ph.customers.discount_pct is '«نسبة الخصم الممنوحة للعميل» (فارما فلاي Cards.DiscountRule): البيع الآجل ليه بالخصم ده لوحده. 0 = مفيش';

-- العميل في الاختيار (البيع ومتابعة المبيعات): + نسبة خصمه
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket, c.discount_pct
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id;

-- {"id": فاضي = جديد, "name", "phones": [], "area", "address", "terms", "credit_limit", "max_ticket", "discount_pct", "delivery": true لكارت التوصيل}
-- discount_pct مش مبعوت = زي ما هو. تغييره للمالك والمدير بس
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
  v_disc   numeric := round(nullif(p ->> 'discount_pct', '')::numeric, 2);
  v_was    numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'اكتب اسم العميل (أقصاه 80 حرف)'; end if;
  if v_limit < 0 or v_max < 0 then raise exception 'الحد مايبقاش بالسالب'; end if;
  if v_disc < 0 then raise exception 'نسبة الخصم مابتبقاش بالسالب'; end if;
  if v_disc > 100 then raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%'; end if;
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
    insert into ph.customers (name, source, is_credit, is_delivery) values (v_name, 'counter', not v_deliv, v_deliv) returning id into v_id;
  end if;
  update ph.customers set
    name = v_name, phone = v_main, other_phones = v_keep,
    area = nullif(btrim(coalesce(p ->> 'area', '')), ''), address = nullif(btrim(coalesce(p ->> 'address', '')), ''),
    terms = nullif(btrim(coalesce(p ->> 'terms', '')), ''), credit_limit = v_limit, max_ticket = v_max, discount_pct = v_disc,
    is_credit = is_credit or not v_deliv, is_delivery = is_delivery or v_deliv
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
    'discount_pct', c.discount_pct,
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- النقل (بعد ph.import_card_extras): نسبة خصم كل عميل من كارته في فارما فلاي
create function ph.import_customer_discounts() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  update ph.customers c set discount_pct = round(x.discount_pct, 2)
  from stage.customers x
  where x.code = c.legacy_id and x.discount_pct > 0 and x.discount_pct <= 100 and c.discount_pct is distinct from round(x.discount_pct, 2);
  select jsonb_build_object('with_discount', (select count(*) from ph.customers where discount_pct > 0),
                            'skipped', (select count(*) from stage.customers x where x.discount_pct < 0 or x.discount_pct > 100)) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('customer_discounts', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_customer_discounts() from public, anon, authenticated;
