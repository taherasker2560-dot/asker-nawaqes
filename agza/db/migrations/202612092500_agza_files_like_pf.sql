-- 202612092500_agza_files_like_pf — أجزا (2026-12-09): «المستخدمين» و«كروت الموظفين» زي فارما فلاي
--   1) المشرف بيدخل كل القوايم («لا توجد حاجة لعمل تحديد القوائم لمشرف حيث ان المشرف يجب ان يدخل على كل القوائم»):
--      ph.menu_gate مابيقفلش على المشرف، و ph.my_access بيرجّع menus = null للمالك والمشرف.
--   2) نفس اسم الموظف مايتضافش مرتين («تمت اضافة اسم هذا الموظف من قبل») في نفس النوع (موظفين / مندوبين توصيل).
-- الرجوع: ph.menu_gate و ph.my_access و ph.emp_save من 202612081700 تاني.

create or replace function ph.menu_gate() returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_path  text := ltrim(coalesce(current_setting('request.path', true), ''), '/');
  v_keys  text[];
  v_menus text[];
  v_role  text;
begin
  if v_path = '' or (v_path not like 'rpc/%' and coalesce(current_setting('request.method', true), 'GET') in ('GET', 'HEAD')) then return; end if;
  select m.keys into v_keys from ph.menu_rpcs m where m.path = v_path;
  if v_keys is null then return; end if;
  select s.menus, s.role into v_menus, v_role from ph.staff s where s.user_id = auth.uid() and s.active;
  if v_menus is null or v_role in ('owner', 'manager') then return; end if;   -- المالك والمشرف بيدخلوا كل القوايم
  if not (v_keys && v_menus) then
    raise exception 'مش مسموح: الشاشة دي مش من القوايم بتاعتك' using errcode = '42501';
  end if;
end $$;
revoke all on function ph.menu_gate() from public, anon, authenticated;

create or replace function ph.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', s.name, 'role', s.role, 'menus', case when s.role in ('owner', 'manager') then null else to_jsonb(s.menus) end, 'perms', s.perms)
  from ph.staff s where s.user_id = auth.uid() and s.active
$$;

-- نفس 202612081700 + الاسم المكرر
create or replace function ph.emp_save(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_kind text := coalesce(p ->> 'kind', 'employee');
  v_id   integer := nullif(p ->> 'id', '')::integer;
  v_name text := left(btrim(coalesce(p ->> 'name', '')), 120);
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
    phone = nullif(left(btrim(coalesce(p ->> 'phone', '')), 40), ''),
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
