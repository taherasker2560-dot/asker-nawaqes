-- أجزا (2026-12-09): «انواع التليفون» في «دليل التليفونات» زي شاشة فارما فلاي (PersonTel): اضافة / تعديل / حذف بنفس رسايله:
--   فاضي = «ادخل اسم لنوع التليفون»، الاسم موجود = «تم ادراج هذا الاسم من قبل»،
--   الحذف وعليه أرقام = «لا يجوز الغاء هذه الفئة حيث انها مستخدمة فى بعض البيانات». للي بيعدّل الدليل (المالك والمدير والصيدلي).
-- الرجوع: drop function ph.phone_kind_save(integer, text), ph.phone_kind_delete(integer); delete from ph.menu_rpcs where path like 'rpc/phone_kind_%';

create function ph.phone_kind_save(p_id integer, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if v_name = '' then raise exception 'ادخل اسم لنوع التليفون'; end if;
  if char_length(v_name) > 30 then raise exception 'اسم النوع لحد 30 حرف'; end if;
  if exists (select 1 from ph.phone_kinds k where lower(k.name) = lower(v_name) and k.id is distinct from p_id) then
    raise exception 'تم ادراج هذا الاسم من قبل';
  end if;
  if p_id is null then
    insert into ph.phone_kinds (name) values (v_name);
  else
    update ph.phone_kinds set name = v_name where id = p_id;
    if not found then raise exception 'النوع ده مش موجود'; end if;
  end if;
  return ph.phone_list();
end $$;

create function ph.phone_kind_delete(p_id integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist']);
  if exists (select 1 from ph.phone_numbers n where n.kind_id = p_id) then
    raise exception 'لا يجوز الغاء هذه الفئة حيث انها مستخدمة فى بعض البيانات';
  end if;
  delete from ph.phone_kinds where id = p_id;
  if not found then raise exception 'النوع ده مش موجود'; end if;
  return ph.phone_list();
end $$;

revoke all on function ph.phone_kind_save(integer, text), ph.phone_kind_delete(integer) from public, anon;
grant execute on function ph.phone_kind_save(integer, text), ph.phone_kind_delete(integer) to authenticated;
insert into ph.menu_rpcs (path, keys) values ('rpc/phone_kind_save', '{phones}'), ('rpc/phone_kind_delete', '{phones}');