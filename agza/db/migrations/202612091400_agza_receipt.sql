-- 202612091400_agza_receipt — أجزا (2026-12-09): إيصال البيع المطبوع زي فارما فلاي (قالب SalesReceipt.tml):
--   «خيارات الطباعة» في «اعدادات فلاى»: طباعة الإيصال بعد الحفظ (النقدي والآجل كل واحد لوحده)، عدد النسخ، ترتيب الأصناف
--   (بترتيب البيع / أبجديًا / مجمعة أبجديًا)، و5 سطور ثابتة (فوق اتنين وتحت تلاتة). الشاشة بتجيبهم بـ ph.receipt_info (أي بياع).
-- الرجوع: drop function ph.receipt_info(); وsave_settings من 202612081700؛
--   alter table ph.settings drop column receipt_lines, drop column receipt_after_cash, drop column receipt_after_credit,
--   drop column receipt_copies, drop column receipt_order;

alter table ph.settings
  add column receipt_lines text[] not null default '{}' check (cardinality(receipt_lines) <= 5),
  add column receipt_after_cash boolean not null default false,
  add column receipt_after_credit boolean not null default false,
  add column receipt_copies smallint not null default 1 check (receipt_copies between 1 and 5),
  add column receipt_order text not null default 'sale' check (receipt_order in ('sale', 'abc', 'abc_grouped'));

-- اللي الإيصال محتاجه، لأي حد بيبيع (الإعدادات نفسها للمالك والمدير)
create function ph.receipt_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pharmacy_name', s.pharmacy_name, 'address', s.address, 'tel', s.tel, 'tel2', s.tel2,
           'cashier_name', s.cashier_name, 'lines', to_jsonb(s.receipt_lines), 'after_cash', s.receipt_after_cash,
           'after_credit', s.receipt_after_credit, 'copies', s.receipt_copies, 'order', s.receipt_order)
  from ph.settings s
  where s.id = 1 and ph.has_role(array['owner', 'manager', 'pharmacist', 'cashier'])
$$;

-- نفس 202612081700 + خيارات الطباعة
create or replace function ph.save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_dirs text[]; v_lines text[];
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
  -- سطور الإيصال: 5 بالظبط (الفاضي بيفضل فاضي عشان مكانه في الإيصال)، كل سطر لحد 60 حرف
  select coalesce(array_agg(left(btrim(coalesce(x.l, '')), 60) order by x.n), '{}') into v_lines
  from jsonb_array_elements_text(coalesce(p -> 'receipt_lines', '[]'::jsonb)) with ordinality x (l, n) where x.n <= 5;
  if coalesce(p ->> 'receipt_order', 'sale') not in ('sale', 'abc', 'abc_grouped') then raise exception 'ترتيب الأصناف في الإيصال مش معروف'; end if;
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
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;

revoke all on function ph.receipt_info() from public, anon;
grant execute on function ph.receipt_info() to authenticated;
