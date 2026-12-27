-- أجزا (نسخة التسطيب): «فيه شغل اتعمل على الدفتر ده؟». النقل بيبدأ دفتر من الأول مكان الحالي، فلازم يتعرف إيه اللي هيتشال.
-- setup.base = آخر رقم في كل جدول ساعة ما الدفتر اتجهّز (فاضي أو منقول)؛ أي رقم بعده = شغل اتعمل من البرنامج نفسه. الملف بيتقرا كذا مرة عادي
\set ON_ERROR_STOP on
create schema if not exists setup;
create table if not exists setup.base (id int primary key default 1 check (id = 1), j jsonb not null, at timestamptz not null default now());
create or replace function setup.work() returns jsonb language plpgsql set search_path to '' as $f$
declare b jsonb := coalesce((select x.j from setup.base x), '{}'::jsonb); r record; m bigint; n bigint; v_mark jsonb := '{}'::jsonb; v_what text[] := '{}'; v_seen text[] := '{}'; v_edit text[] := '{}'; v_x bigint := (b ->> 'xid')::bigint;
begin
  for r in select * from (values ('sales', 'فواتير بيع'), ('sale_returns', 'مرتجع بيع'), ('purchase_invoices', 'فواتير شرا'), ('purchase_returns', 'مرتجع شرا'), ('payments', 'مدفوعات'),
    ('expenses', 'مصروفات'), ('cash_transfers', 'تحويلات خزن'), ('cash_others', 'حركات خزنة'), ('money_moves', 'حركات فلوس'), ('stock_adjustments', 'تسويات مخزون'), ('stock_counts', 'جرد'), ('stock_openings', 'أرصدة افتتاحية'),
    ('transfers', 'تحويلات مخازن'), ('exchanges', 'تبادل'), ('exchange_docs', 'فواتير تبادل'), ('settlements', 'تسويات حساب'), ('cheques', 'شيكات'), ('gift_cards', 'كروت هدايا'),
    ('items', 'أصناف'), ('customers', 'عملاء'), ('suppliers', 'موردين'), ('employees', 'موظفين'), ('customer_subs', 'أهل البيت'), ('customer_installments', 'أقساط'), ('offers', 'عروض'),
    ('quotes', 'عروض أسعار'), ('reservations', 'حجوزات'), ('held_sales', 'فواتير محفوظة'), ('unposted_sales', 'فواتير مش مرحّلة'), ('purchase_orders', 'أوامر شرا'), ('manufacture_orders', 'تركيبات'),
    ('price_changes', 'تعديل أسعار'), ('item_pics', 'صور أصناف'), ('notes', 'ملاحظات')) v(t, name)
  loop
    continue when to_regclass('ph.' || r.t) is null;
    execute format('select coalesce(max(id), 0) from ph.%I', r.t) into m;
    v_mark := v_mark || jsonb_build_object(r.t, m);
    continue when m <= coalesce((b ->> r.t)::bigint, 0) or r.t = 'money_moves';                 -- حركات الفلوس بتتعرف من العملية اللي عملتها
    execute format('select count(*) from ph.%I where id > $1', r.t) into n using coalesce((b ->> r.t)::bigint, 0);
    if n > 0 then v_what := v_what || (r.name || ': ' || n); v_seen := v_seen || r.name; end if;
  end loop;
  -- تعديل على حاجة موجودة، أو جدول من غير رقم: آخر عملية كتبت في الجدول، وعدد الصفوف (المسح)
  for r in select * from (values ('items', 'أصناف'), ('item_barcodes', 'أصناف'), ('item_usages', 'أصناف'), ('item_contents', 'أصناف'), ('item_sci', 'أصناف'), ('item_stock_rules', 'أصناف'), ('item_recipes', 'أصناف'), ('item_serials', 'أصناف'),
    ('batches', 'صلاحيات وتشغيلات'), ('customers', 'عملاء'), ('customer_meds', 'عملاء'), ('customer_subs', 'أهل البيت'), ('suppliers', 'موردين'), ('supplier_reps', 'موردين'), ('supplier_item_names', 'موردين'), ('supplier_offers', 'موردين'), ('employees', 'موظفين'),
    ('phone_people', 'دليل التليفونات'), ('phone_numbers', 'دليل التليفونات'), ('shifts', 'شيفتات'), ('tasks', 'مهام'), ('categories', 'تصنيفات'), ('main_categories', 'تصنيفات'), ('manufacturers', 'شركات'), ('locations', 'مخازن'), ('cash_accounts', 'خزن'),
    ('expense_categories', 'بنود مصروفات'), ('quick_pages', 'أصناف سريعة'), ('quick_items', 'أصناف سريعة'), ('label_designs', 'تصميم الملصقات'), ('offer_items', 'عروض'), ('shortage_marks', 'نواقص'), ('attachments', 'مرفقات'), ('online_orders', 'طلبات'), ('notes', 'ملاحظات')) v(t, name)
  loop
    continue when to_regclass('ph.' || r.t) is null;
    execute format('select coalesce(max(xmin::text::bigint), 0), count(*) from ph.%I', r.t) into m, n;
    v_mark := v_mark || jsonb_build_object('x ' || r.t, jsonb_build_array(m, n));
    if v_x is not null and (m > v_x or n <> (b -> ('x ' || r.t) ->> 1)::bigint) and not (r.name = any (v_seen || v_edit)) then v_edit := v_edit || r.name; end if;
  end loop;
  if cardinality(v_edit) > 0 then v_what := v_what || ('تعديلات في: ' || array_to_string(v_edit, ' و')); end if;
  return jsonb_build_object('mark', v_mark, 'what', array_to_string(v_what, '، '));
end $f$;
