-- 202612110700_agza_reorder_via_sales — أجزا (2026-12-11)، فجوتين من مراجعة فارما فلاي (AGZA_GAPS_PF.md):
--   92)  بعد البيعة فارما فلاي بيرجّع الصنف لتقرير النواقص (exe 0x9FCBC «ReOrderVisible=True, ReorderDifficult=False») لما خيار التشغيل
--        ReorderEnableViaSales يبقى شغال (الخيار ده جوه الجهاز في فارما فلاي، مش في الدفتر؛ داتا الصيدلية بتقول إنه مقفول عندك).
--        هنا: «اظهار الصنف بتقرير النواقص بعد بيعه» في خيارات التشغيل (ph.settings.reorder_via_sales، مقفول من الأول).
--   219) بعد «خروج بضائع» في «تبادل البضائع» فارما فلاي بيعمل نفس الحاجة وبيمسح ملاحظة الطلب (exe 0xCDDD0 «reorderstatus= Null»).
--        هنا على نفس الخيار.
--   الصنف بيبان في «نواقص كل الشركات» (reorder_visible). اللي في «النواقص العامة» بيفضل فيها (فارما فلاي بيشيله منها، وعندنا مفيش صنف
--   بيطلع من النواقص لوحده، زي 202612095900). البيع والخروج من فارما فلاي (النقل) مابيلمسوش الأصناف.
--   «آخر بيع» (LastSold) عندنا بيتحسب من الفواتير نفسها (ph.report_* last_sold)، فمش محتاج خانة.
-- save_settings من 202612110600 + reorder_via_sales.
-- الرجوع: drop trigger sale_lines_reorder on ph.sale_lines; drop trigger exchange_lines_reorder on ph.exchange_lines;
--   drop function ph.reorder_after_sale(), ph.reorder_after_exchange(); alter table ph.settings drop column reorder_via_sales;
--   وsave_settings من 202612110600.

alter table ph.settings add column reorder_via_sales boolean not null default false;
comment on column ph.settings.reorder_via_sales is 'الصنف اللي يتباع أو يخرج في «تبادل البضائع» بيبان في «نواقص كل الشركات» (فارما فلاي ReorderEnableViaSales)';

-- على مستوى الأمر (new_lines): النقل بيدخّل سطور البيع كلها في أمر واحد، والسطور دي (source = 'pharmafly') مابتتلمسش
create function ph.reorder_after_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select s.reorder_via_sales from ph.settings s where s.id = 1), false) then
    update ph.items i set reorder_visible = true, updated_at = now()
    where i.id in (select n.item_id from new_lines n join ph.sales x on x.id = n.sale_id where x.source = 'ph')
      and i.track_stock and not i.reorder_general and not i.reorder_visible;   -- «/» كمان (فارما فلاي بيعلّم السطرين)
  end if;
  return null;
end $$;
revoke all on function ph.reorder_after_sale() from public, anon, authenticated;
create trigger sale_lines_reorder after insert on ph.sale_lines referencing new table as new_lines
  for each statement execute function ph.reorder_after_sale();

create function ph.reorder_after_exchange() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select s.reorder_via_sales from ph.settings s where s.id = 1), false) then
    update ph.items i set reorder_visible = true, reorder_note = null, updated_at = now()
    where i.id in (select n.item_id from new_lines n join ph.exchange_docs d on d.id = n.doc_id where d.direction = 'out' and d.source = 'ph')
      and not i.reorder_general and (not i.reorder_visible or i.reorder_note is not null);
  end if;
  return null;
end $$;
revoke all on function ph.reorder_after_exchange() from public, anon, authenticated;
create trigger exchange_lines_reorder after insert on ph.exchange_lines referencing new table as new_lines
  for each statement execute function ph.reorder_after_exchange();

-- + reorder_via_sales. الباقي زي 202612110600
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
  -- «استخدام رقم التعريف فى المبيعات» من غير ولا كارت موظف عليه رقم: البيع هيقف
  if coalesce((p ->> 'pin_in_sales')::boolean, false)
     and not exists (select 1 from ph.employees e where e.kind = 'employee' and e.active and e.pin is not null
                     and (e.left_on is null or e.left_on > ph.business_day())) then
    raise exception 'مفيش موظف ليه «رقم التعريف الشخصى»: اكتبه في «كروت الموظفين» الأول';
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
    pin_in_sales = coalesce((p ->> 'pin_in_sales')::boolean, pin_in_sales),
    reorder_via_sales = coalesce((p ->> 'reorder_via_sales')::boolean, reorder_via_sales),
    updated_at = now()
  where id = 1;
  return ph.settings_get();
end $$;
