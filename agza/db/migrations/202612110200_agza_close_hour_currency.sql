-- 202612110200_agza_close_hour_currency — أجزا (2026-12-11): «اعدادات فلاى» زي فارما فلاي (دفعة 122):
--   1) «نهاية الشغل» خانة لوحدها (txtCloseHour) جنب «بداية الشغل»: ph.settings.day_ends_at = الساعة من نص ليل يوم الصيدلية
--      (23 = 11 بالليل، 26 = 2 الصبح اليوم اللي بعده)، فاضي = 24 ساعة زي الأول. أكتر من 24 ساعة من البداية =
--      «عدد ساعات العمل تعدت 24 ساعة يجب انقاصها» (نص فارما فلاي).
--      لمستنا: بعد معاد نهاية الشغل أجزا بيطلب نسخة احتياطية لوحده مرة في اليوم (ph.close_backup_due من watch-books.ps1).
--   2) «خيارات اللغة»: البلد والعملة (فارما فلاي فيه جنيه وريال/هللة): ph.settings.currency (EGP / SAR / AED).
--      العملة بتغيّر «فقط … لا غير» في الشيكات وفئات «شاشة عد النقدية». المواعيد بتوقيت القاهرة زي ما هي.
-- الرجوع: drop function ph.close_backup_due(timestamptz); alter table ph.settings drop column day_ends_at, drop column currency;
--         save_settings من 202612110100.

alter table ph.settings add column day_ends_at smallint check (day_ends_at between 1 and 36);
alter table ph.settings add constraint settings_day_ends_after_start
  check (day_ends_at is null or (day_ends_at > day_starts_at and day_ends_at - day_starts_at <= 24));
alter table ph.settings add column currency text not null default 'EGP' check (currency in ('EGP', 'SAR', 'AED'));
comment on column ph.settings.day_ends_at is '«نهاية الشغل» (فارما فلاي txtCloseHour): الساعة من نص ليل يوم الصيدلية (26 = 2 الصبح اليوم اللي بعده)؛ فاضي = 24 ساعة';
comment on column ph.settings.currency is '«خيارات اللغة»: العملة (EGP جنيه/قرش، SAR ريال/هللة، AED درهم/فلس)';

-- بعد معاد نهاية الشغل: طلب نسخة احتياطية لو مفيش نسخة اتطلبت من ساعتها (مرة في اليوم). watch-books.ps1 بيندهها كل دورة
create function ph.close_backup_due(p_now timestamptz default now()) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare s ph.settings; v_close timestamptz;
begin
  select * into s from ph.settings where id = 1;
  if not found or s.day_ends_at is null then return false; end if;
  v_close := (ph.business_day(p_now)::timestamp + make_interval(hours => s.day_ends_at)) at time zone s.time_zone;
  if p_now < v_close then return false; end if;
  if exists (select 1 from ph.refresh_requests q where q.kind = 'backup' and (q.done_at is null or q.asked_at >= v_close)) then return false; end if;
  insert into ph.refresh_requests (kind) values ('backup');
  return true;
end $$;
comment on function ph.close_backup_due(timestamptz) is '«نهاية الشغل»: نسخة احتياطية لوحدها بعد معاد القفل، مرة في اليوم (watch-books.ps1)';
revoke all on function ph.close_backup_due(timestamptz) from public, anon, authenticated;

-- + day_ends_at و currency. الباقي زي 202612110100
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[]; v_keep numeric; v_pmin integer; v_start integer; v_end integer;
begin
  perform ph.require_role(array['owner']);
  if char_length(btrim(coalesce(p ->> 'pharmacy_name', ''))) < 2 then raise exception 'اكتب اسم المنشأة'; end if;
  if coalesce((p ->> 'day_starts_at')::integer, 6) not between 0 and 12 then raise exception 'بداية اليوم من 0 لـ 12 الصبح'; end if;
  v_start := coalesce((p ->> 'day_starts_at')::integer, (select s.day_starts_at from ph.settings s where s.id = 1));
  if p ? 'day_ends_at' then
    if coalesce(p ->> 'day_ends_at', '') <> '' and (p ->> 'day_ends_at') !~ '^\d{1,2}$' then raise exception '«نهاية الشغل» ساعة بس'; end if;
    v_end := nullif(p ->> 'day_ends_at', '')::integer;
  else
    v_end := (select s.day_ends_at from ph.settings s where s.id = 1);
  end if;
  if v_end is not null and v_end - v_start > 24 then raise exception 'عدد ساعات العمل تعدت 24 ساعة يجب انقاصها'; end if;
  if v_end is not null and v_end <= v_start then raise exception '«نهاية الشغل» لازم تبقى بعد «بداية الشغل»'; end if;
  if coalesce(p ->> 'currency', 'EGP') not in ('EGP', 'SAR', 'AED') then raise exception 'العملة مش معروفة'; end if;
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
    day_starts_at = v_start,
    day_ends_at = v_end,
    currency = coalesce(nullif(p ->> 'currency', ''), currency),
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
