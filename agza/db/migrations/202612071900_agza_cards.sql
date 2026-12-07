-- 202612071900_agza_cards — أجزا المرحلة 3 (2026-12-07): «كروت الموردين» (Ctrl+O) و«كروت العملاء» آجلون (Ctrl+Z) وتوصيل (Ctrl+H)، زي فارما فلاي.
--   1) خانات الكارت اللي الدفتر ماكانش شايلها: رمز المورد وتليفوناته وعنوانه واسمه على الشيكات؛ وللعميل «أقصى حد لكل عملية بيع»
--      وشروط التعاقد وآجل/توصيل؛ والمورد المسجل للصنف؛ والكروت المتشالة (active = false) من فارما فلاي.
--   2) «مشتريات غير مسددة»: اللي اتعلّم عليه مسدد في فارما فلاي (Settled) بيتسجل في ph.settled_purchases. المديونية = رصيد المورد،
--      و«رصيد بالحساب» = غير المسدد − المديونية (اتطابقت على شاشة «خيارات مورد»). التعليم من «سداد مشتريات» هييجي مع شاشات النقدية.
--   3) الحفظ والشيل والرجوع بدوال بتشرط الدور: المورد للمالك والمدير، والعميل للمالك والمدير والصيدلي (والشيل للمالك والمدير).
--      الشيل مابيمسحش حاجة: الكارت بيروح لتبويب «المحذوفة» ويرجع من هناك.
-- الرجوع: drop view ph.v_customer_pick; (من 202611130900)، drop function ph.save_supplier(jsonb), ph.save_customer(jsonb),
--   ph.card_set_active(text, bigint, boolean), ph.supplier_card(integer), ph.customer_card(bigint), ph.customer_statement(bigint, date, date),
--   ph.debtors_report(), ph.supplier_payments(integer), ph.supplier_items(integer, text), ph.supplier_discounts(integer),
--   ph.import_card_extras(), ph.show_phone(text), ph.card_phones(jsonb); drop table ph.settled_purchases؛ وشيل الأعمدة المضافة تحت.

alter table ph.suppliers
  add column short      text   check (char_length(short) <= 20),          -- «الرمز» (مش فريد: فارما فلاي فيه موردين بنفس الرمز)
  add column phones     text[] not null default '{}',
  add column building   text   check (char_length(building) <= 40),
  add column street     text   check (char_length(street) <= 120),
  add column district   text   check (char_length(district) <= 80),
  add column flat       text   check (char_length(flat) <= 20),
  add column check_name text   check (char_length(check_name) <= 120);

alter table ph.customers
  add column max_ticket  numeric(12, 2) not null default 0 check (max_ticket >= 0),   -- «أقصى حد لكل عملية بيع»؛ 0 = مفيش
  add column terms       text check (char_length(terms) <= 1000),                     -- «شروط التعاقد»
  add column is_credit   boolean not null default true,
  add column is_delivery boolean not null default false;

alter table ph.items add column supplier_id integer references ph.suppliers (id);     -- «الأصناف المسجلة لهذا المورد»
create index items_supplier on ph.items (supplier_id);

create table ph.settled_purchases (
  doc_type text not null check (doc_type in ('purchase', 'purchase_return')),
  doc_id   bigint not null,
  at       timestamptz not null default now(),
  by_user  uuid default auth.uid(),
  primary key (doc_type, doc_id)
);
comment on table ph.settled_purchases is 'فواتير ومرتجعات المورد اللي اتسددت (فارما فلاي Settled). اللي مش هنا = «مشتريات غير مسددة»';
alter table ph.settled_purchases enable row level security;
create policy managers_read on ph.settled_purchases for select to authenticated using (ph.has_role(array['owner', 'manager']));
grant select on ph.settled_purchases to authenticated;

alter table stage.suppliers
  add column short text, add column phones text[] not null default '{}', add column building text, add column street text,
  add column district text, add column flat text, add column check_name text, add column active boolean not null default true;
alter table stage.customers
  add column max_ticket numeric, add column terms text, add column is_credit boolean not null default true,
  add column is_delivery boolean not null default false, add column active boolean not null default true;
alter table stage.items add column supplier_code text;
alter table stage.purchases add column settled boolean not null default false;

-- العميل في الاختيار (البيع ومتابعة المبيعات): بكود فارما فلاي كمان، وحد البيعة الواحدة
create or replace view ph.v_customer_pick with (security_invoker = true) as
select c.id, c.name, c.phone, c.area, c.credit_limit, coalesce(b.balance, 0) as balance, c.active, c.legacy_id, c.max_ticket
from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id;

-- -----------------------------------------------------------------------------------------------------
-- التليفون: بيتعرض 01… وبيتخزن 201… زي باقي الدفتر
create function ph.show_phone(v text) returns text
language sql immutable set search_path = '' as $$
  select case when v ~ '^201[0125][0-9]{8}$' then '0' || substr(v, 3) else v end
$$;

-- تليفونات الكارت من الشاشة: أرقام عربي أو فارسي، من غير مسافات وشرط. حاجة مش رقم = رفض
create function ph.card_phones(p jsonb) returns text[]
language plpgsql immutable set search_path = '' as $$
declare
  v_out text[] := '{}';
  x     text;
  v     text;
begin
  for x in select * from jsonb_array_elements_text(coalesce(p, '[]'::jsonb)) loop
    v := regexp_replace(translate(btrim(x), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s()\-‎‏]', '', 'g');
    continue when v = '';
    if v !~ '^\+?[0-9]{5,15}$' then raise exception 'رقم التليفون مش مظبوط: %', x; end if;
    if not v = any (v_out) then v_out := v_out || v; end if;
  end loop;
  return v_out;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- {"id": فاضي = جديد, "name", "short", "phones": [], "building", "street", "district", "flat", "check_name"}
create function ph.save_supplier(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     integer := (p ->> 'id')::integer;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_short  text := nullif(btrim(coalesce(p ->> 'short', '')), '');
  v_phones text[] := ph.card_phones(p -> 'phones');
  v_other  ph.suppliers;
begin
  perform ph.require_role(array['owner', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'اسم المورد من حرفين لـ 80 حرف'; end if;
  select * into v_other from ph.suppliers s where lower(s.name) = lower(v_name) and s.id is distinct from v_id limit 1;
  if found then
    raise exception '%', case when v_other.active then 'فيه مورد بالاسم ده: ' || v_other.name
                              else 'المورد ده في «المحذوفة»: رجّعه من هناك' end using errcode = '23505';
  end if;
  if v_id is null then
    insert into ph.suppliers (name, kind) values (v_name, 'warehouse') returning id into v_id;
  elsif not exists (select 1 from ph.suppliers where id = v_id) then
    raise exception 'المورد مش موجود';
  end if;
  update ph.suppliers set
    name = v_name, short = v_short, phones = v_phones, phone = ph.norm_phone(v_phones[1]),
    building = nullif(btrim(coalesce(p ->> 'building', '')), ''), street = nullif(btrim(coalesce(p ->> 'street', '')), ''),
    district = nullif(btrim(coalesce(p ->> 'district', '')), ''), flat = nullif(btrim(coalesce(p ->> 'flat', '')), ''),
    check_name = nullif(btrim(coalesce(p ->> 'check_name', '')), '')
  where id = v_id;
  return jsonb_build_object('id', v_id, 'name', v_name);
end $$;

-- {"id": فاضي = جديد, "name", "phones": [], "area", "address", "terms", "credit_limit", "max_ticket", "delivery": true لكارت التوصيل}
create function ph.save_customer(p jsonb) returns jsonb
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
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if char_length(v_name) < 1 or char_length(v_name) > 80 then raise exception 'اكتب اسم العميل (أقصاه 80 حرف)'; end if;
  if v_limit < 0 or v_max < 0 then raise exception 'الحد مايبقاش بالسالب'; end if;
  if v_id is not null and not exists (select 1 from ph.customers where id = v_id) then raise exception 'العميل مش موجود'; end if;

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
    terms = nullif(btrim(coalesce(p ->> 'terms', '')), ''), credit_limit = v_limit, max_ticket = v_max,
    is_credit = is_credit or not v_deliv, is_delivery = is_delivery or v_deliv
  where id = v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'warn', v_warn);
end $$;

-- «حذف» والرجوع من «المحذوفة»: مفيش مسح، الكارت بيتعلّم بس
create function ph.card_set_active(p_kind text, p_id bigint, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  if p_kind = 'supplier' then
    update ph.suppliers set active = p_active where id = p_id;
  elsif p_kind = 'customer' then
    update ph.customers set active = p_active where id = p_id;
  else
    raise exception 'نوع الكارت غلط';
  end if;
  if not found then raise exception 'الكارت مش موجود'; end if;
end $$;

-- -----------------------------------------------------------------------------------------------------
-- «بيانات مورد» و«خيارات مورد». الفلوس للمالك والمدير بس
create function ph.supplier_card(p_id integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'code', coalesce(s.legacy_id, s.id::text), 'name', s.name, 'short', s.short,
    'phones', case when cardinality(s.phones) > 0 then to_jsonb(s.phones)
                   when s.phone is not null then jsonb_build_array(ph.show_phone(s.phone)) else '[]'::jsonb end,
    'building', s.building, 'street', s.street, 'district', s.district, 'flat', s.flat, 'check_name', s.check_name, 'active', s.active,
    'money', case when ph.has_role(array['owner', 'manager']) then (
      select jsonb_build_object('unsettled', u.v, 'balance', b.v, 'account', u.v - b.v)
      from (select coalesce(sum(l.amount), 0) as v from ph.party_ledger l
             where l.party_type = 'supplier' and l.party_id = s.id and l.doc_type in ('purchase', 'purchase_return')
               and not exists (select 1 from ph.settled_purchases x where x.doc_type = l.doc_type and x.doc_id = l.doc_id)) u,
           (select coalesce((select pb.balance from ph.party_balances pb where pb.party_type = 'supplier' and pb.party_id = s.id), 0) as v) b)
    end)
  from ph.suppliers s
  where s.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- «تقرير المدفوعات لهذا المورد» (آخر 500)
create function ph.supplier_payments(p_id integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager']);
  return jsonb_build_object(
    'n', (select count(*) from ph.payments p where p.kind = 'to_supplier' and p.party_id = p_id),
    'total', (select coalesce(sum(p.amount), 0) from ph.payments p where p.kind = 'to_supplier' and p.party_id = p_id),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
      select p.at, p.amount, p.no, p.receipt_no, p.note, a.name as account
      from ph.payments p left join ph.cash_accounts a on a.id = p.account_id
      where p.kind = 'to_supplier' and p.party_id = p_id order by p.at desc limit 500) x), '[]'::jsonb));
end $$;

-- «الأصناف المسجلة لهذا المورد» (أول 500 بالاسم، والبحث بيضيّق)
create function ph.supplier_items(p_id integer, q text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_like text := '%' || replace(btrim(coalesce(q, '')), ' ', '%') || '%';
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return jsonb_build_object(
    'n', (select count(*) from ph.items i where i.supplier_id = p_id and i.active and (i.name_en ilike v_like or coalesce(i.name_ar, '') ilike v_like)),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.name_en) from (
      select i.id, i.name_en, i.name_ar, i.public_price, i.pack_parts, coalesce(o.units, 0) as units
      from ph.items i left join ph.v_onhand o on o.item_id = i.id
      where i.supplier_id = p_id and i.active and (i.name_en ilike v_like or coalesce(i.name_ar, '') ilike v_like)
      order by i.name_en limit 500) x), '[]'::jsonb));
end $$;

-- «تقرير بالخصومات الممنوحة»: آخر شرا لكل صنف من المورد ده في آخر سنة، بخصمه (1 − التكلفة ÷ (العدد × السعر))
create function ph.supplier_discounts(p_id integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.name_en) from (
    select distinct on (l.item_id) l.item_id, i.name_en, h.invoice_date as day, l.public_price as price, l.packs, l.bonus_packs as bonus,
           round(100 * (1 - l.cost_total / nullif(l.packs * l.public_price, 0)), 2) as disc
    from ph.purchase_invoice_lines l
    join ph.purchase_invoices h on h.id = l.invoice_id and h.status = 'posted'
    join ph.items i on i.id = l.item_id
    where h.supplier_id = p_id and h.invoice_date > current_date - 365 and l.cost_total > 0
    order by l.item_id, h.invoice_date desc, l.id desc) x), '[]'::jsonb));
end $$;

-- -----------------------------------------------------------------------------------------------------
create function ph.customer_card(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'code', coalesce(c.legacy_id, c.id::text), 'name', c.name,
    'phones', coalesce((select jsonb_agg(ph.show_phone(t.v) order by t.o)
                          from unnest(array_remove(array[c.phone] || c.other_phones, null)) with ordinality t(v, o)), '[]'::jsonb),
    'area', c.area, 'address', c.address, 'terms', c.terms, 'credit_limit', c.credit_limit, 'max_ticket', c.max_ticket,
    'is_credit', c.is_credit, 'is_delivery', c.is_delivery, 'active', c.active,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = c.id), 0))
  from ph.customers c
  where c.id = p_id and ph.has_role(array['owner', 'manager', 'pharmacist'])
$$;

-- «المديونية»: كشف حساب العميل في فترة (افتراضي آخر 90 يوم)، برصيد قبلها ورصيد بعد كل حركة. أقصاه آخر 1000 حركة
create function ph.customer_statement(p_id bigint, p_from date default null, p_to date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_to   date := coalesce(p_to, ph.business_day());
  v_from date := coalesce(p_from, coalesce(p_to, ph.business_day()) - 90);
  v_rows jsonb;
  v_n    bigint;
  v_open numeric;
  v_cut  numeric;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  select coalesce(sum(amount), 0) into v_open from ph.party_ledger where party_type = 'customer' and party_id = p_id and business_day < v_from;
  select count(*) into v_n from ph.party_ledger where party_type = 'customer' and party_id = p_id and business_day between v_from and v_to;
  if v_n > 1000 then   -- الأقدم برّه العرض بيدخل في «رصيد قبل الفترة»
    select coalesce(sum(x.amount), 0) into v_cut from (
      select amount from ph.party_ledger where party_type = 'customer' and party_id = p_id and business_day between v_from and v_to
      order by at, id limit v_n - 1000) x;
    v_open := v_open + v_cut;
  end if;
  select coalesce(jsonb_agg(to_jsonb(y) order by y.at, y.id), '[]'::jsonb) into v_rows from (
    select x.id, x.at, x.business_day as day, x.doc_type as type, x.amount, x.note,
           case x.doc_type
             when 'sale' then (select s.no from ph.sales s where s.id = x.doc_id)
             when 'sale_return' then (select r.no from ph.sale_returns r where r.id = x.doc_id)
             when 'payment' then (select p.no from ph.payments p where p.id = x.doc_id)
           end as no,
           v_open + sum(x.amount) over (order by x.at, x.id) as after
    from (select l.* from ph.party_ledger l where l.party_type = 'customer' and l.party_id = p_id and l.business_day between v_from and v_to
          order by l.at desc, l.id desc limit 1000) x) y;
  return jsonb_build_object('from', v_from, 'to', v_to, 'opening', v_open, 'rows', v_rows, 'n', v_n,
    'balance', coalesce((select b.balance from ph.party_balances b where b.party_type = 'customer' and b.party_id = p_id), 0));
end $$;

-- «تقرير كل المدينين»: كل العملاء الآجلين الحاليين برصيدهم (حتى الصفر والسالب) زي فارما فلاي
create function ph.debtors_report() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (
    select jsonb_build_object('rows', coalesce(jsonb_agg(to_jsonb(x) order by x.name, x.id), '[]'::jsonb),
                              'n', count(*), 'total', coalesce(sum(x.balance), 0))
    from (select c.id, coalesce(c.legacy_id, c.id::text) as code, c.name, ph.show_phone(c.phone) as phone, coalesce(b.balance, 0) as balance
          from ph.customers c left join ph.party_balances b on b.party_type = 'customer' and b.party_id = c.id
          where c.active and c.is_credit) x);
end $$;

-- -----------------------------------------------------------------------------------------------------
-- النقل: خانات الكروت (بعد ph.import_history)
-- -----------------------------------------------------------------------------------------------------
create function ph.import_card_extras() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  if exists (select 1 from ph.import_runs where id = v_run and summary ? 'cards') then raise exception 'خانات الكروت اتنقلت قبل كده'; end if;

  update ph.suppliers s set
    short = left(nullif(btrim(x.short), ''), 20),
    phones = coalesce((select array_agg(t.v order by t.o) from (
               select btrim(u.v) as v, min(u.o) as o from unnest(x.phones) with ordinality u(v, o)
               where btrim(coalesce(u.v, '')) <> '' group by 1) t), '{}'),
    building = left(nullif(btrim(x.building), ''), 40), street = left(nullif(btrim(x.street), ''), 120),
    district = left(nullif(btrim(x.district), ''), 80), flat = left(nullif(btrim(x.flat), ''), 20),
    check_name = left(nullif(btrim(x.check_name), ''), 120), active = x.active
  from stage.suppliers x where x.code = s.legacy_id;
  update ph.suppliers s set phone = ph.norm_phone(s.phones[1]) where s.phone is null and cardinality(s.phones) > 0;

  update ph.customers c set
    max_ticket = round(greatest(0, coalesce(x.max_ticket, 0)), 2), terms = left(nullif(btrim(x.terms), ''), 1000),
    is_credit = x.is_credit, is_delivery = x.is_delivery, active = x.active
  from stage.customers x where x.code = c.legacy_id;

  update ph.items i set supplier_id = s.id
  from stage.items x join ph.suppliers s on s.legacy_id = x.supplier_code
  where x.code = i.id;

  insert into ph.settled_purchases (doc_type, doc_id, at)
  select 'purchase', d.id, d.posted_at from stage.purchases x
  join ph.purchase_invoices d on d.source = 'pharmafly' and d.legacy_no = x.legacy_no and not x.is_return
  where x.settled
  union all
  select 'purchase_return', d.id, d.posted_at from stage.purchases x
  join ph.purchase_returns d on d.source = 'pharmafly' and d.legacy_no = x.legacy_no and x.is_return
  where x.settled;

  select jsonb_build_object(
    'suppliers_off', (select count(*) from ph.suppliers where not active),
    'customers_off', (select count(*) from ph.customers where not active),
    'items_with_supplier', (select count(*) from ph.items where supplier_id is not null),
    'settled_docs', (select count(*) from ph.settled_purchases))
  into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('cards', v_out) where id = v_run;
  return v_out;
end $$;

revoke all on function ph.import_card_extras(), ph.card_phones(jsonb) from public, anon, authenticated;
revoke all on function ph.save_supplier(jsonb), ph.save_customer(jsonb), ph.card_set_active(text, bigint, boolean), ph.supplier_card(integer),
  ph.supplier_payments(integer), ph.supplier_items(integer, text), ph.supplier_discounts(integer), ph.customer_card(bigint),
  ph.customer_statement(bigint, date, date), ph.debtors_report() from public, anon;
grant execute on function ph.save_supplier(jsonb), ph.save_customer(jsonb), ph.card_set_active(text, bigint, boolean), ph.supplier_card(integer),
  ph.supplier_payments(integer), ph.supplier_items(integer, text), ph.supplier_discounts(integer), ph.customer_card(bigint),
  ph.customer_statement(bigint, date, date), ph.debtors_report() to authenticated;
