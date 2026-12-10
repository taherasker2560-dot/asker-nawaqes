-- 202612108000_agza_backup_options — أجزا (2026-12-10): باقي «خيارات النسخ الاحتياطية» في «اعدادات فلاى» زي فارما فلاي:
--   «نسخة عند الخروج» (BackupOnExit): «خروج» من شباك الخروج بيطلب نسخة كاملة لوحده (أي مستخدم)، من غير ما يدوس
--     «عمل نسخة احتياطية كاملة قبل الخروج». مش لو نسخة خلصت في آخر 15 دقيقة (الخروج كذا مرة ورا بعض = نسخة واحدة).
--   «نسخة احتياطية بعد ___ دقيقة من لا - عمل على البرنامج» (IDLEBackup): watch-books.ps1 بيعدّ الكتابة في جداول الدفتر كل دورة،
--     ولو فيه شغل بعد آخر نسخة ومحدش كتب حاجة من N دقيقة، بيطلب نسخة (0 = مفيش).
--   «ضغط الملفات» لكل مكان (BackupLocation2Compress / 3): النسخ عندنا مضغوطة دايمًا (pg_dump -Fc)، فمفيش مربع.
-- الرجوع: drop function ph.exit_backup(); save_settings من 202612093700؛
--         alter table ph.settings drop column backup_on_exit, drop column backup_idle_minutes.

alter table ph.settings
  add column backup_on_exit boolean not null default false,
  add column backup_idle_minutes smallint not null default 0 check (backup_idle_minutes between 0 and 600);
comment on column ph.settings.backup_on_exit is '«نسخة عند الخروج» (BackupOnExit في فارما فلاي)';
comment on column ph.settings.backup_idle_minutes is '«نسخة احتياطية بعد ___ دقيقة من لا - عمل على البرنامج» (IDLEBackup)، 0 = مفيش';

-- نفس 202612093700 + backup_on_exit و backup_idle_minutes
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
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

-- «خروج» بنسخة لوحدها لو «نسخة عند الخروج» متعلّم: أي مستخدم (الكاشير كمان، زي فارما فلاي)
create function ph.exit_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_on boolean;
begin
  perform ph.require_role(array['owner', 'manager', 'pharmacist', 'cashier']);
  select backup_on_exit into v_on from ph.settings where id = 1;
  if not coalesce(v_on, false) then return jsonb_build_object('asked', false); end if;
  lock table ph.refresh_requests in share row exclusive mode;
  if exists (select 1 from ph.refresh_requests where kind = 'backup' and done_at is null) then
    return jsonb_build_object('asked', true, 'repeat', true);
  end if;
  if exists (select 1 from ph.refresh_requests where kind = 'backup' and done_at > now() - interval '15 minutes' and result like 'تم:%') then
    return jsonb_build_object('asked', false, 'recent', true);
  end if;
  insert into ph.refresh_requests (kind) values ('backup');
  return jsonb_build_object('asked', true, 'repeat', false);
end $$;
comment on function ph.exit_backup() is '«نسخة عند الخروج» زي فارما فلاي: طلب نسخة كاملة للجهاز لو الخيار متعلّم';
revoke all on function ph.exit_backup() from public, anon;
grant execute on function ph.exit_backup() to authenticated;