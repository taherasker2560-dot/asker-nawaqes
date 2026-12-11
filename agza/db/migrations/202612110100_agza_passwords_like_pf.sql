-- 202612110100_agza_passwords_like_pf — أجزا (2026-12-11): كلمة السر والإشراف زي فارما فلاي (دفعة 121):
--   1) «أقل عدد حروف لكلمة السر» (ph.settings.password_min، من 4 لـ 32، و8 من الأول): فارما فلاي مالوش حد، وأجزا 8 لحد ما المالك
--      يغيّره من «اعدادات فلاى ← خيارات التشغيل». auth.hash_password بتقراه، والكلمات اللي اتعملت قبل كده زي ما هي.
--   2) «لا يمكن اجراء هذه العملية حيث انه لا يوجد اى حساب للمستخدمين له حق الاشراف»: تريجر على ph.staff وauth.users بيرفض أي تعديل
--      يسيب الصيدلية من غير مالك أو مدير شغال (من أي طريق: الشاشة، الاستيراد، أو إيد في الدفتر).
--   3) «ادخل كلمة السر الخاصة بهذه العملية» قبل «استرجاع نسخة احتياطية»: فارما فلاي بيسأل عن كلمة ثابتة، وهنا كلمة سر المالك نفسه
--      (اللي قاعد على جهاز مفتوح باسم المالك مايقدرش يرجّع الدفتر لورا). غلط = «كلمة السر المدخلة خطأ، حاول مرة اخرى».
--   4) «لتقوم بعملية الحذف يجب ان تكون مشرف»: حذف عملية «تبادل البضائع» وحذف المستخدم لغير المالك والمدير (بدل «مش مسموح: دورك…»).
-- الرجوع: drop trigger staff_keep_supervisor on ph.staff; drop trigger users_keep_supervisor on auth.users; drop function ph.staff_keep_supervisor();
--         auth.hash_password من 00-auth.sql؛ ph.request_restore(text) من 202612107900؛ delete_exchange من 202612090300؛
--         delete_user من 202612081700؛ save_settings من 202612110000؛ alter table ph.settings drop column password_min.

alter table ph.settings add column password_min smallint not null default 8 check (password_min between 4 and 32);

-- 12 حرف، بس 4 لـ 10 حروف
create or replace function auth.hash_password(p text) returns text
language plpgsql volatile set search_path = '' as $$
declare v_min integer;
begin
  if to_regclass('ph.settings') is not null then
    select s.password_min into v_min from ph.settings s where s.id = 1;
  end if;
  v_min := coalesce(v_min, 8);
  if char_length(coalesce(p, '')) < v_min then
    raise exception 'كلمة السر لازم % % على الأقل', v_min, case when v_min <= 10 then 'حروف' else 'حرف' end;
  end if;
  return extensions.crypt(p, extensions.gen_salt('bf', 10));
end $$;
revoke all on function auth.hash_password(text) from public;

-- الصيدلية لازم يفضل فيها مشرف (مالك أو مدير) شغال. على مستوى الجملة كلها: الحذف وتغيير الدور وقفل الحساب
create function ph.staff_keep_supervisor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from ph.staff s where s.role not in ('bot', 'delivery'))
     and not exists (select 1 from ph.staff s join auth.users u on u.id = s.user_id
                     where s.active and s.role in ('owner', 'manager') and u.active) then
    raise exception 'لا يمكن اجراء هذه العملية حيث انه لا يوجد اى حساب للمستخدمين له حق الاشراف' using errcode = '42501';
  end if;
  return null;
end $$;
revoke all on function ph.staff_keep_supervisor() from public, anon, authenticated;
create trigger staff_keep_supervisor after update or delete on ph.staff for each statement execute function ph.staff_keep_supervisor();
create trigger users_keep_supervisor after update of active or delete on auth.users for each statement execute function ph.staff_keep_supervisor();

-- «استرجاع نسخة احتياطية» بكلمة سر المالك («ادخل كلمة السر الخاصة بهذه العملية»). الباقي زي 202612107900
drop function ph.request_restore(text);
create function ph.request_restore(p_file text, p_password text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint; v_hash text;
begin
  perform ph.require_role(array['owner']);
  if not ph.backup_file_ok(p_file) then raise exception 'اختار نسخة من القايمة'; end if;
  if coalesce(p_password, '') = '' then raise exception 'ادخل كلمة السر الخاصة بهذه العملية'; end if;
  select u.password_hash into v_hash from auth.users u where u.id = auth.uid() and u.active and u.kind = 'person';
  if v_hash is null or extensions.crypt(p_password, v_hash) <> v_hash then raise exception 'كلمة السر المدخلة خطأ، حاول مرة اخرى'; end if;
  lock table ph.refresh_requests in share row exclusive mode;
  if exists (select 1 from ph.refresh_requests where kind = 'restore' and done_at is null) then
    raise exception 'فيه استرجاع مستني أو شغال دلوقتي: استنى لما يخلص';
  end if;
  if not exists (select 1 from ph.refresh_requests q where q.kind = 'backup' and q.done_at is not null and starts_with(q.result, 'تم: ' || p_file || ' ')) then
    raise exception 'لم يتم العثور على ملف النسخة الاحتياطية: %', p_file;
  end if;
  insert into ph.refresh_requests (kind, arg) values ('restore', p_file) returning id into v_id;
  return jsonb_build_object('id', v_id, 'file', p_file);
end $$;
comment on function ph.request_restore(text, text) is '«استرجاع نسخة احتياطية» بكلمة سر المالك: طلب للجهاز (watch-books.ps1 ← restore-books.ps1)، المالك بس';
revoke all on function ph.request_restore(text, text) from public, anon;
grant execute on function ph.request_restore(text, text) to authenticated;

-- «لتقوم بعملية الحذف يجب ان تكون مشرف». الباقي زي 202612090300
create or replace function ph.delete_exchange(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not ph.has_role(array['owner', 'manager']) then raise exception 'لتقوم بعملية الحذف يجب ان تكون مشرف' using errcode = '42501'; end if;
  if exists (select 1 from ph.exchange_docs d where d.exchange_id = p_id) then
    raise exception 'العملية دي عليها حركة بضاعة، مش هتتمسح';
  end if;
  delete from ph.exchanges x where x.id = p_id;
  if not found then raise exception 'العملية دي مش موجودة'; end if;
  return jsonb_build_object('deleted', p_id);
end $$;

-- نفس الكلام لحذف المستخدم. الباقي زي 202612081700
create or replace function ph.delete_user(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_role text;
begin
  if not ph.has_role(array['owner', 'manager']) then raise exception 'لتقوم بعملية الحذف يجب ان تكون مشرف' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'مينفعش تحذف حسابك انت'; end if;
  select s.role into v_role from ph.staff s where s.user_id = p_id and s.active;
  if v_role is null or v_role in ('bot', 'delivery') then raise exception 'المستخدم ده مش موجود'; end if;
  if v_role = 'owner' then raise exception 'حساب المالك مايتحذفش'; end if;
  update ph.staff set active = false where user_id = p_id;
  update auth.users set active = false, token_version = token_version + 1 where id = p_id;
  return ph.user_list();
end $$;

-- + password_min. الباقي زي 202612110000
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric; v_pmin integer;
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
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) < 0 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) < 0 then
    raise exception 'نسبة الخصم مابتبقاش بالسالب';
  end if;
  if coalesce(nullif(p ->> 'max_discount', '')::numeric, 0) > 100 or coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0) > 100 then
    raise exception 'لا يمكن ادخال نسبة خصم اكبر من 100%%';
  end if;
  v_keep := round(coalesce(nullif(p ->> 'drawer_keep', '')::numeric, 0), 2);
  if p ? 'drawer_keep' and (v_keep < 0 or v_keep >= 1000000) then raise exception 'المبلغ الذى سيبقى بالخزينة: من صفر لأقل من مليون'; end if;
  if p ? 'password_min' then
    if coalesce(p ->> 'password_min', '') !~ '^\d{1,2}$' or (p ->> 'password_min')::integer not between 4 and 32 then
      raise exception 'أقل عدد حروف لكلمة السر: من 4 لـ 32';
    end if;
    v_pmin := (p ->> 'password_min')::integer;
  end if;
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
    hd_max_discount = case when p ? 'hd_max_discount' then nullif(round(coalesce(nullif(p ->> 'hd_max_discount', '')::numeric, 0), 2), 0) else hd_max_discount end,
    drawer_keep = case when p ? 'drawer_keep' then v_keep else drawer_keep end,
    backup_on_exit = coalesce((p ->> 'backup_on_exit')::boolean, backup_on_exit),
    backup_idle_minutes = case when p ? 'backup_idle_minutes' then least(greatest(coalesce(nullif(p ->> 'backup_idle_minutes', '')::integer, 0), 0), 600) else backup_idle_minutes end,
    use_cash_customers = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers),
    -- «لازم يتختار» من غير «استخدام العملاء النقدى» مالوش معنى: بيتقفل معاه
    cash_customer_must = coalesce((p ->> 'use_cash_customers')::boolean, use_cash_customers) and coalesce((p ->> 'cash_customer_must')::boolean, cash_customer_must),
    deferred_count = coalesce((p ->> 'deferred_count')::boolean, deferred_count),
    password_min = coalesce(v_pmin, password_min),
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;
