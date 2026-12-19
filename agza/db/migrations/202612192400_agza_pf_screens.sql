-- 202612192400_agza_pf_screens — أجزا (2026-12-19): ناقص الشاشات من فارما فلاي.
--   «اخفاء / اظهار محتويات المخزن» (Stores.Hidden)، «اظهار بتقرير محتويات المخزون» على كارت الصنف (Items.ShowInStock)،
--   تنبيه «الرقم متسجل» للمورد والموظف، و«نسبة الخصم الممنوحة اكبر من نسبة الخصم المسموحة» للعميل النقدي.
-- الرجوع: drop function ph.store_hide(integer, boolean); delete from ph.menu_rpcs where path = 'rpc/store_hide';
--   alter table ph.items drop column in_stock_report; وإعادة الدوال من تعديلاتها السابقة.

alter table ph.items add column in_stock_report boolean not null default true;

create or replace function ph.store_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id, 'no', case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end,
           'name', l.name, 'expired', l.kind = 'damaged', 'hidden', not l.counts_as_stock and l.kind <> 'damaged', 'default', l.is_default_sale)
           order by case when l.legacy_id ~ '^[0-9]{1,9}$' then l.legacy_id::integer else l.id end, l.id), '[]'::jsonb)
  into v from ph.locations l;
  return v;
end $$;

create or replace function ph.store_default(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l ph.locations;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into l from ph.locations where id = p_id;
  if not found then raise exception 'المخزن مش موجود'; end if;
  if l.kind = 'damaged' then raise exception 'مخزن منتهى الصلاحية مايبقاش افتراضى'; end if;
  if not l.counts_as_stock then raise exception 'المخزن ده محتوياته مخفية: اظهرها الأول'; end if;
  update ph.locations set is_default_sale = (id = p_id) where is_default_sale or id = p_id;
  return ph.store_list();
end $$;

-- «متأكد من اخفاء / اظهار محتويات المخزن»: المخفي رصيده مايتحسبش في الموجود (زي Stores.Hidden). مخزن البيع الافتراضي مايتخفيش.
create function ph.store_hide(p_id integer, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l ph.locations;
begin
  perform ph.require_role(array['owner', 'manager']);
  select * into l from ph.locations where id = p_id;
  if not found then raise exception 'المخزن مش موجود'; end if;
  if l.kind = 'damaged' then raise exception 'مخزن منتهى الصلاحية محتوياته مش محسوبة أصلا'; end if;
  if coalesce(p_on, false) then
    if l.is_default_sale then raise exception 'المخزن الافتراضى مايتخفيش'; end if;
    if not exists (select 1 from ph.locations o where o.id <> p_id and o.counts_as_stock) then
      raise exception 'يجب ان بتوفر مخزن عامل واحد على الاقل';
    end if;
  end if;
  update ph.locations set counts_as_stock = not coalesce(p_on, false) where id = p_id;
  return ph.store_list();
end $$;
revoke all on function ph.store_hide(integer, boolean) from public, anon;
grant execute on function ph.store_hide(integer, boolean) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/store_hide', '{stores}') on conflict (path) do nothing;

create or replace function ph.report_stock_print(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_only boolean := coalesce((p ->> 'only_stock')::boolean, false);
  v_cats integer[] := (select array_agg(x::integer) from jsonb_array_elements_text(p -> 'cats') x);
  v_sups integer[] := (select array_agg(x::integer) from jsonb_array_elements_text(p -> 'suppliers') x);
  v_res  jsonb;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if jsonb_typeof(p -> 'cats') = 'array' and v_cats is null then raise exception 'اختار فئة واحدة على الأقل'; end if;
  if jsonb_typeof(p -> 'suppliers') = 'array' and v_sups is null then raise exception 'اختار مورد واحد على الأقل'; end if;
  select jsonb_build_object('rows', coalesce(jsonb_agg(jsonb_build_array(x.name_en, x.price) order by x.name_en, x.price), '[]'::jsonb))
  into v_res
  from (
    select distinct i.name_en, coalesce(i.public_price, 0) as price
    from ph.items i
    where i.active and i.in_stock_report
      and (v_cats is null or i.category_id = any (v_cats))
      and (v_sups is null or i.supplier_id = any (v_sups))
      and (not v_only or exists (select 1 from ph.stock_balances sb where sb.item_id = i.id and sb.qty_units <> 0))
  ) x;
  return v_res;
end $$;

create or replace function ph.save_supplier(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     integer := (p ->> 'id')::integer;
  v_name   text := btrim(coalesce(p ->> 'name', ''));
  v_short  text := nullif(btrim(coalesce(p ->> 'short', '')), '');
  v_phones text[] := ph.card_phones(p -> 'phones');
  v_other  ph.suppliers;
  v_warn   text;
  v_x      text;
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
  -- «هذاالرقم موجود بقاعدة البيانات ومسجل تحت عميل: …»: تنبيه بس (الحفظ بيتم)
  foreach v_x in array v_phones loop
    select 'الرقم ' || v_x || ' متسجل على عميل: ' || c.name into v_warn from ph.customers c
    where c.phone = ph.norm_phone(v_x) or ph.norm_phone(v_x) = any (c.other_phones) limit 1;
    exit when v_warn is not null;
  end loop;
  return jsonb_build_object('id', v_id, 'name', v_name, 'warn', v_warn);
end $$;

create or replace function ph.emp_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_kind text := coalesce(p ->> 'kind', 'employee');
  v_id   integer := nullif(p ->> 'id', '')::integer;
  v_name text := left(btrim(coalesce(p ->> 'name', '')), 120);
  v_pin  text := btrim(coalesce(p ->> 'pin', ''));
  v_tels text[];
  t      text;
begin
  perform ph.require_role(array['owner', 'manager']);
  if v_kind not in ('employee', 'delivery') then raise exception 'نوع الكارت مش معروف'; end if;
  if char_length(v_name) < 2 then raise exception 'اكتب الاسم'; end if;
  if exists (select 1 from ph.employees e where e.kind = v_kind and lower(btrim(e.name)) = lower(v_name) and e.id is distinct from v_id) then
    raise exception 'تمت اضافة اسم هذا الموظف من قبل';
  end if;
  if coalesce((p ->> 'salary')::numeric, 0) < 0 then raise exception 'الراتب مايبقاش بالسالب'; end if;
  if nullif(p ->> 'job_id', '') is not null and not exists (select 1 from ph.job_types j where j.id = (p ->> 'job_id')::smallint) then
    raise exception 'الوظيفة مش موجودة';
  end if;
  foreach t in array array['joined_on', 'birth_date', 'left_on'] loop
    if nullif(p ->> t, '') is not null and (p ->> t) !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'التاريخ مش مظبوط: %', p ->> t; end if;
  end loop;
  -- «رقم التعريف الشخصى»: أرقام بس، ومايتكررش على كارت تاني
  if v_pin <> '' and (v_pin !~ '^\d{1,12}$' or v_pin::bigint = 0) then raise exception 'رقم التعريف الشخصى أرقام بس (لحد 12 رقم)'; end if;
  if v_pin <> '' and exists (select 1 from ph.employees e where e.pin = v_pin::bigint and e.id is distinct from v_id) then
    raise exception 'رقم التعريف المدخل تم استخدامه من قبل';
  end if;
  -- «ارقام التليفون»: بالترتيب، من غير الفاضي والمكرر (شاشة قديمة لسه بتبعت «phone» واحد: يبقى هو القايمة)
  select coalesce(array_agg(x.t order by x.n), '{}') into v_tels
  from (select left(btrim(v.t), 40) as t, min(v.n) as n
        from jsonb_array_elements_text(case when p ? 'phones' then coalesce(p -> 'phones', '[]'::jsonb)
                                            else jsonb_build_array(coalesce(p ->> 'phone', '')) end) with ordinality v(t, n)
        where btrim(v.t) <> '' group by 1) x;
  if cardinality(v_tels) > 10 then raise exception 'عشر أرقام تليفون بالكتير'; end if;
  if v_id is null then
    insert into ph.employees (no, kind, name) values ((select coalesce(max(e.no), 0) + 1 from ph.employees e), v_kind, v_name) returning id into v_id;
  elsif not exists (select 1 from ph.employees e where e.id = v_id and e.kind = v_kind) then
    raise exception 'الكارت مش موجود';
  end if;
  update ph.employees e set
    name = v_name,
    job_id = nullif(p ->> 'job_id', '')::smallint,
    joined_on = nullif(p ->> 'joined_on', '')::date,
    salary = nullif(p ->> 'salary', '')::numeric(12, 2),
    id_card = nullif(left(btrim(coalesce(p ->> 'id_card', '')), 30), ''),
    insurance_no = nullif(left(btrim(coalesce(p ->> 'insurance_no', '')), 30), ''),
    birth_date = nullif(p ->> 'birth_date', '')::date,
    nationality = nullif(left(btrim(coalesce(p ->> 'nationality', '')), 40), ''),
    married = (p ->> 'married')::boolean,
    phones = v_tels,
    phone = v_tels[1],
    city = nullif(left(btrim(coalesce(p ->> 'city', '')), 80), ''),
    pin = nullif(v_pin, '')::bigint,
    address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    email = nullif(left(btrim(coalesce(p ->> 'email', '')), 120), ''),
    start_time = nullif(p ->> 'start_time', '')::time,
    work_hours = nullif(p ->> 'work_hours', '')::numeric(4, 1),
    weekly_off = nullif(left(btrim(coalesce(p ->> 'weekly_off', '')), 40), ''),
    left_on = nullif(p ->> 'left_on', '')::date,
    notes = nullif(left(btrim(coalesce(p ->> 'notes', '')), 500), '')
  where e.id = v_id;
  return jsonb_build_object('id', v_id, 'list', ph.emp_list(v_kind), 'warn',
    (select 'الرقم ' || t.tel || ' متسجل على عميل: ' || c.name from unnest(v_tels) t(tel)
       join ph.customers c on c.phone = ph.norm_phone(t.tel) or ph.norm_phone(t.tel) = any (c.other_phones) limit 1));
end $$;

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
  -- فارما فلاي (كارت العميل النقدي): «نسبة الخصم الممنوحة اكبر من نسبة الخصم المسموحة»
  if v_cash and v_disc is distinct from coalesce(v_was, 0) and v_disc > coalesce((select s.max_discount from ph.settings s where s.id = 1), 100) then
    raise exception 'نسبة الخصم الممنوحة اكبر من نسبة الخصم المسموحة';
  end if;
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

-- «تقرير عملاء توصيل الطلبات»: لكل كارت توصيل مبيعاته (ناقص المرتجع) وعنوانه وتليفوناته
create function ph.hd_customers_report() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  return (select coalesce(jsonb_agg(jsonb_build_object(
             'name', c.name, 'street', c.street, 'area', c.area, 'active', c.active,
             'address', coalesce(nullif(concat_ws(' · ', nullif(concat_ws(' ', c.building, c.street), ''), 'الدور ' || nullif(c.floor, ''), 'شقة ' || nullif(c.flat, ''), c.area), ''), c.address),
             'phones', coalesce((select jsonb_agg(ph.show_phone(t.v)) from unnest(array[c.phone] || c.other_phones) t(v) where t.v is not null), '[]'::jsonb),
             'sales_n', coalesce(s.n, 0), 'total', coalesce(s.total, 0) - coalesce(r.total, 0))
           order by c.name, c.id), '[]'::jsonb)
          from ph.customers c
          left join lateral (select count(*) as n, sum(x.total) as total from ph.sales x where x.customer_id = c.id and x.status = 'posted') s on true
          left join lateral (select sum(y.total) as total from ph.sale_returns y where y.customer_id = c.id) r on true
          where c.is_delivery);
end $$;
revoke all on function ph.hd_customers_report() from public, anon;
grant execute on function ph.hd_customers_report() to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/hd_customers_report', '{hdcards}') on conflict (path) do nothing;
