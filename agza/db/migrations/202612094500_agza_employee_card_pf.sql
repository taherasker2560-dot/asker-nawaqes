-- 202612094500_agza_employee_card_pf — أجزا (2026-12-09): «كروت الموظفين» زي شباك فارما فلاي «بيانات موظفين» (EmployeeData):
--   «ارقام التليفون» قايمة بـ «اضافة» و«حذف» (فارما فلاي: جدول Telephones بـ CustomerID = Cards.Id، زي العملاء)،
--   «المدينة» خانة لوحدها (Cards.City؛ كانت بتتحط في أول العنوان)، و«رقم التعريف الشخصى» (Cards.PinNumber) مايتكررش
--   («رقم التعريف المدخل تم استخدامه من قبل»)، و«متزوج / متزوجة» مربع. «phone» بيفضل = أول رقم في القايمة.
-- الرجوع: drop index ph.employees_pin; alter table ph.employees drop column city, drop column pin, drop column phones;
--   alter table stage.staff_cards drop column city, drop column pin, drop column phones;
--   ph.emp_save من 202612092500_agza_files_like_pf.sql و ph.import_staff_cards من 202612081700_agza_files_menu.sql تاني.
alter table ph.employees
  add column city   text check (char_length(city) <= 80),
  add column pin    bigint check (pin between 1 and 999999999999),
  add column phones text[] not null default '{}' check (cardinality(phones) <= 10);
create unique index employees_pin on ph.employees (pin) where pin is not null;
update ph.employees set phones = array[phone] where phone is not null;
alter table stage.staff_cards add column city text, add column pin bigint, add column phones text[];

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
  return jsonb_build_object('id', v_id, 'list', ph.emp_list(v_kind));
end $$;

-- النقل: المدينة ورقم التعريف (لو مش متكرر في فارما فلاي) وأرقام التليفون كمان
create or replace function ph.import_staff_cards() returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_run bigint := (select max(id) from ph.import_runs);
  v_out jsonb;
begin
  if v_run is null then raise exception 'اعمل نقل التاريخ الأول (ph.import_history)'; end if;
  insert into ph.job_types (no, name)
  select distinct on (left(btrim(s.name), 60)) s.code, left(btrim(s.name), 60)
  from stage.job_types s where s.code > 0 and btrim(coalesce(s.name, '')) <> ''
  order by left(btrim(s.name), 60), s.code
  on conflict do nothing;

  insert into ph.employees (no, kind, name, job_id, joined_on, salary, id_card, insurance_no, birth_date, nationality, married, address,
                            email, start_time, work_hours, weekly_off, left_on, active, pf_code, city, pin, phones, phone)
  select s.code, case when s.kind = 'delivery' then 'delivery' else 'employee' end, left(btrim(s.name), 120),
         (select j.id from ph.job_types j where j.no = s.job_code), s.joined_on::date, greatest(s.salary, 0)::numeric(12, 2),
         nullif(left(btrim(s.id_card), 30), ''), nullif(left(btrim(s.insurance_no), 30), ''), s.birth_date::date,
         nullif(left(btrim(s.nationality), 40), ''), s.married, nullif(left(btrim(s.address), 300), ''), nullif(left(btrim(s.email), 120), ''),
         s.start_time::time, case when s.work_hours between 0 and 24 then s.work_hours end, nullif(left(btrim(s.weekly_off), 40), ''),
         s.left_on::date, coalesce(s.active, true), s.code,
         nullif(left(btrim(s.city), 80), ''),
         case when s.pin between 1 and 999999999999 and (select count(*) from stage.staff_cards s2 where s2.pin = s.pin) = 1 then s.pin end,
         t.tels, t.tels[1]
  from stage.staff_cards s
  cross join lateral (select coalesce((array_agg(left(btrim(u.tel), 40) order by u.n))[1:10], '{}') as tels
                      from unnest(coalesce(s.phones, '{}')) with ordinality u(tel, n) where btrim(u.tel) <> '') t
  where s.code > 0 and char_length(btrim(coalesce(s.name, ''))) >= 2
  order by s.code
  on conflict do nothing;

  select jsonb_build_object('job_types', (select count(*) from ph.job_types),
                            'employees', (select count(*) from ph.employees where kind = 'employee'),
                            'delivery', (select count(*) from ph.employees where kind = 'delivery')) into v_out;
  update ph.import_runs set summary = coalesce(summary, '{}') || jsonb_build_object('staff_cards', v_out) where id = v_run;
  return v_out;
end $$;
revoke all on function ph.import_staff_cards() from public, anon, authenticated;
