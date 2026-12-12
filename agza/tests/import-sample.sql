-- تاريخ تجريبي صغير بشكل stage (مش داتا الصيدلية): من مارس 2018 لنوفمبر 2026.
-- فيه عمدًا: بيع بعد نص الليل، بيع قبل ما فاتورة الشرا تتدخل، بيع من تشغيلة منتهية، عميل عدّى حده، تذكرة ضاعت قبل الحفظ (1004)،
-- رقم تليفون مكرر، باركود مكرر، وصنف رصيده في فارمافلاي مالوش تاريخ.
\set ON_ERROR_STOP on

-- إعدادات البرنامج الجديد قبل النقل
insert into ph.settings (pharmacy_name) values ('صيدلية تجربة');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('credit', 'آجل', null);
insert into auth.users (id, username, password_hash) values ('00000000-0000-0000-0000-0000000000a1', 'owner', '-');
insert into ph.staff (user_id, branch_id, name, role) values ('00000000-0000-0000-0000-0000000000a1', 1, 'المالك', 'owner');

insert into stage.locations (code, name, kind, supplier_code, counts_as_stock, is_default_sale) values
  ('S1', 'المخزن الرئيسي', 'main', null, true, true),
  ('S2', 'مخزن انتظار ابن سينا', 'waiting', 'V2', false, false);
insert into stage.suppliers (code, name, kind) values ('V1', 'مخزن AMG', 'warehouse'), ('V2', 'ابن سينا', 'company');
insert into stage.customers (code, name, phones, credit_limit, created_at) values
  ('C1', 'الحاج سيد', '{01001234567,"0122 333 4444"}', 500, '2018-03-01'),
  ('C2', 'مدام هالة', '{"+20 100 123 4567"}', 0, '2019-01-01'),
  ('C3', 'عميل من غير رقم', '{abc}', 0, '2020-01-01');
insert into stage.items (code, name_en, name_ar, pack_parts, public_price, category, manufacturer, is_controlled, barcodes) values
  (1060, 'AUGMENTIN 1G 14TAB', 'اوجمنتين 1 جم', 1, 118, 'Antibiotic', 'GSK', false, '{6221234500001}'),
  (1259, 'PANADOL EXTRA 24 TAB', 'بنادول اكسترا', 3, 95, 'Pain', 'GSK', false, '{}'),
  (2001, 'TRAMADOL 50MG 10 CAP', null, 1, 50, null, null, true, '{6221234500001}');
-- كارت سحب («بالقرص»): بيتباع بسعره بس مالوش رصيد في فارمافلاي، فمالوش حركة مخزون
insert into stage.items (code, name_en, pack_parts, public_price, track_stock) values (3001, 'TEST DRAW CARD', 1, 5, false);
-- قواعد البيع (ph.import_sale_rules): الاوجمنتين «سعر متغيّر»، وكل وحدة من الكارت = شريط بنادول
update stage.items set variable_price = true where code = 1060;
-- «تقرير النواقص» (ph.import_item_flags): البنادول «نواقص عامة» وحده علبتين
update stage.items set reorder_general = true, min_stock = 2 where code = 1259;
-- الاوجمنتين «نواقص كل الشركات» ومتأجل في حقيبة V1 وعليه «طلب من …»، والترامادول عام وعليه حقيبة (العامة بتكسب: من غير حقيبة)
update stage.items set reorder_visible = true, bag_code = 'V1', reorder_note = ' طلب من AMG يوم 08-12 ' where code = 1060;
update stage.items set reorder_general = true, bag_code = 'V1' where code = 2001;
-- كارت الصنف (ph.import_item_card): الاوجمنتين على رف 3 درج 12، أقصى حد 20 وحجم الطلب 6، تنبيه قبل الصلاحية بـ 3 شهور، محظور بيعه،
-- واسمه القديم؛ البنادول اسمه القديم زي الحالي (مايتنقلش) وأقصى حد بالسالب (مايتنقلش)
update stage.items set rack = 3, drawer = 12, max_stock = 20, order_size = 6, expiry_alert_months = 3, sale_blocked = true,
       name_old = ' AUGMENTIN 1GM 14 TAB ' where code = 1060;
update stage.items set name_old = 'panadol extra 24 tab', max_stock = -5 where code = 1259;
-- «مبيعات الجملة» (Discount1 / Discount2): خصم الموزع الغلط بيتساب
update stage.items set wholesale_disc = 12.5, dist_disc = 150 where code = 1259;
update stage.items set dist_disc = 20 where code = 1060;
-- «تطبيق تاريخ للصلاحية»: الترامادول من غير صلاحية، والاوجمنتين بيها
update stage.items set has_expiry = false where code = 2001;
update stage.items set has_expiry = true where code = 1060;
-- «ملاحظات» (xMemo): الاوجمنتين ليه ملاحظة بمسافات حواليها، والبنادول مسافات بس (مابتتنقلش)
update stage.items set notes = '  DEMO: يتحفظ بعيد عن الشمس  ' where code = 1060;
update stage.items set notes = '   ' where code = 1259;
-- «حساب الارباح»: الاوجمنتين 5 ثابتة في العلبة، والبنادول نسبة 150% (برّه الحد: مابتتنقلش)
update stage.items set profit_method = 'fixed', profit_value = 5 where code = 1060;
update stage.items set profit_method = 'pct', profit_value = 150 where code = 1259;
-- الرقم المتسلسل والضمان: الاوجمنتين له رقم وضمان، وأرقامه 3 (واحد مباع لعميل، وواحد متكرر بحروف تانية مابيتنقلش)
update stage.items set has_serial = true, has_guaranty = true, guaranty_info = '  DEMO: ضمان سنة من الوكيل ' where code = 1060;
-- «الوزن» (Items.Weight)
update stage.items set weight = 12.3456 where code = 1060;
-- «ناقص من» و«آخر وقت طلب» (ph.import_reorder_dates): الاوجمنتين ليه الاتنين، والبنادول تاريخه قديم أوي (مايتنقلش)
update stage.items set reorder_at = '2026-11-30 13:45', last_order_at = '2026-11-28 10:05' where code = 1060;
update stage.items set reorder_at = '1990-01-01' where code = 1259;
insert into stage.item_serials (legacy_id, item_code, serial, sold, customer_code) values
  (91, 1060, 'DEMO-SN-1', true, (select min(code) from stage.customers)), (92, 1060, 'DEMO-SN-2', false, null), (93, 1060, 'demo-sn-2', false, null),
  (94, 999999, 'DEMO-SN-X', false, null);
insert into stage.item_contents (master_code, item_code, qty_units) values (3001, 1259, 1);
-- التصنيع (ph.import_manufacture): الترامادول «يصنع من المكونات» بـ 3 وحدات بنادول للعبوة، والبنادول «مادة خام»؛ مكوّن مش موجود وصنف مش بيتصنع
-- مابيتنقلوش. أمرين تشغيل: واحد برقم بمسافات وسطرين (صنف مش موجود يتساب)، وواحد من غير رقم وسطره عبواته صفر
update stage.items set manufactured = true where code = 2001;
update stage.items set raw_material = true where code = 1259;
insert into stage.item_recipes (master_code, item_code, qty_units) values (2001, 1259, 3), (2001, 999999, 1), (1060, 1259, 1);
insert into stage.manufacture_orders (code, no, run_day, memo) values (7001, ' 15 ', '2026-10-01 10:00', ' DEMO تشغيلة '), (7002, '', '2026-10-02 09:00', null);
insert into stage.manufacture_lines (order_code, line_no, item_code, price, packs, memo) values
  (7001, 1, 2001, 50, 5, ' DEMO '), (7001, 2, 999999, 1, 1, null), (7002, 1, 2001, 50, 0, null);
insert into stage.batches (batch_key, item_code, expiry, public_price, unit_cost) values
  ('W1', 1259, '2019-12-31', 60, 13.6364),
  ('W2', 1259, '2024-06-30', 80, 20),
  ('W3', 1259, '2027-09-30', 95, 23.3333),
  ('W4', 1060, '2027-02-28', 118, 85);

-- خانات الكروت (ph.import_card_extras): مورد برمز وتليفون، ومورد متشال، وعميل بحد للبيعة وشروط، وعميل توصيل، وعميل متشال
update stage.suppliers set short = 'AMG', phones = '{01012345678}', district = 'وسط', check_name = 'AMG GROUP' where code = 'V1';
update stage.suppliers set active = false where code = 'V2';
update stage.customers set max_ticket = 100, terms = 'شروط تجربة', discount_pct = 7.5 where code = 'C1';
update stage.customers set discount_pct = 120 where code = 'C3';   -- نسبة غلط: مابتتنقلش
update stage.customers set is_credit = false, is_delivery = true where code = 'C2';
update stage.customers set is_cash = true, city = ' مدينة تجربة ', email = 'c2@example.com' where code = 'C2';   -- «كروت العملاء - نقدا»
update stage.customers set active = false where code = 'C3';
update stage.customers set title = ' أستاذ ', building = '7', street = 'شارع تجربة', floor = '2', flat = ' ' where code = 'C2';   -- كارت عميل التوصيل
update stage.customers set is_patient = true, birth_year = 1985, nationality = ' جنسية تجربة ' where code = 'C3';   -- «بيانات عميل مستشفى»
update stage.customers set is_patient = true, birth_year = 1500 where code = 'C1';   -- سنة غلط: مابتتنقلش
update stage.customers set is_wholesale = true, pricing_type = 2, line_discount = 4.5, extra_discount = 150, extra_charge = 1, tax_enabled = true where code = 'C2';   -- «بيانات عميل» جملة (الخصم الاضافى الغلط بيتساب)
update stage.items set supplier_code = 'V1' where code = 1259;

-- amount = إجمالي فارما فلاي (AmountAdjustment): P4 عليها خصم 20 على الفاتورة كلها، PR1 خصم 10، و P5 فاتورة قيمة من غير سطور
-- (زي إيداع على حساب شركة على «أصناف متنوعة»). فاضي = مجموع السطور
insert into stage.purchases (doc_key, legacy_no, supplier_code, supplier_doc_no, at, location_code, is_return, paid, amount) values
  ('P1', '501', 'V1', 'A-1', '2018-03-01 10:00', 'S1', false, 0, null),
  ('P2', '502', 'V1', 'A-2', '2021-05-10 11:00', 'S1', false, 600, null),
  ('PR1', '503', 'V1', null, '2021-06-01 12:00', 'S1', true, 0, 110),
  ('P3', '504', 'V2', 'IS-9', '2023-08-01 13:00', 'S1', false, 0, null),
  ('P4', '505', 'V1', 'A-3', '2025-01-15 14:00', 'S1', false, 0, 830),
  ('P5', '506', 'V1', 'A-4', '2025-02-01 10:00', 'S1', false, 0, 500);
update stage.purchases set settled = true where doc_key in ('P2', 'PR1');
insert into stage.purchase_lines (doc_key, line_no, item_code, batch_key, packs, bonus_packs, public_price, cost_total, expiry) values
  ('P1', 1, 1259, 'W1', 10, 1, 60, 450, '2019-12-31'),
  ('P2', 1, 1259, 'W2', 20, 0, 80, 1200, '2024-06-30'),
  ('P2', 2, 1060, null, 5, 0, 110, 400, '2022-12-31'),
  ('PR1', 1, 1259, 'W2', 2, 0, 80, 120, null),
  ('P3', 1, 1259, 'W3', 30, 0, 95, 2100, '2027-09-30'),
  ('P4', 1, 1060, 'W4', 10, 0, 118, 850, '2027-02-28');
-- «ضريبة القيمة المضافة» (ph.import_vat): النوع 1 شغال على المشتريات، 2 موقوف وعلى المبيعات، 3 نسبته غلط (بيتساب)
insert into stage.vat_types (code, name, pct, active, on_purchases, on_sales) values
  (1, 'Vat Egypt 14', 14, true, true, false), (2, ' ضريبة تجربة ', 5, false, false, true), (3, 'غلط', 150, true, true, true);
update stage.items set vat_code = 1 where code = 1060;
update stage.items set vat_code = 9 where code = 1259;   -- نوع مش موجود: من غير ضريبة
update stage.purchase_lines set tax = 11.9, vat_pct = 14 where doc_key = 'P4' and line_no = 1;
update stage.purchases set vat_total = 119 where doc_key = 'P4';
update stage.purchases set one_pct = true, one_pct_value = 21 where doc_key = 'P3';
-- «رقم التشغيلة» و«رقم المنشأة» و«خصم اضافى» / «تكاليف اضافية» (ph.import_purchase_extras): سطر P4، وفاتورة P3، ورقم منشأة فاضي (بيتساب)
update stage.purchase_lines set patch_no = ' LOT-7 ' where doc_key = 'P4' and line_no = 1;
-- «Returned» على سطر الشرا (ph.import_return_links): المرتجع PR1 رجّع من سطر P2 الأول
update stage.purchase_lines set returned_legacy = '503' where doc_key = 'P2' and line_no = 1;
update stage.purchases set ref2 = ' REF-3 ', extra_discount = 4, extra_charge = 1.5 where doc_key = 'P3';
update stage.purchases set ref2 = '  ' where doc_key = 'P1';
update stage.purchases set invoice_type = 1 where doc_key = 'P4';   -- «نوع الفاتورة»: بحساب سعر التكلفة لكل صنف
update stage.purchases set invoice_type = 0 where doc_key = 'P3';

insert into stage.sales (doc_key, legacy_no, at, location_code, customer_code, kind, ref_doc_key, discount, paid) values
  ('T1001', '1001', '2018-03-02 12:00', 'S1', null, 'sale', null, 0, 70),      -- اتدفع أقل ومفيش عميل
  ('T1002', '1002', '2018-03-03 01:30', 'S1', 'C1', 'sale', null, 0, 0),       -- بعد نص الليل = يوم 2 مارس
  ('T1003', '1003', '2020-02-01 18:00', 'S1', null, 'sale', null, 0, 60),      -- من تشغيلة منتهية
  ('T1005', '1005', '2021-05-09 20:00', 'S1', null, 'sale', null, 0, 110),     -- قبل ما فاتورة الشرا تتدخل
  ('T1006', '1006', '2022-01-10 19:00', 'S1', 'C1', 'sale', null, 0, 0),       -- العميل عدّى حده
  ('T1007', '1007', '2024-03-03 17:00', 'S1', 'C1', 'return', 'T1006', 0, 0),
  ('T1008', '1008', '2026-11-01 21:00', 'S1', null, 'sale', null, 6, 240);
insert into stage.sale_lines (doc_key, line_no, item_code, batch_key, qty_units, unit_price, line_total) values
  ('T1001', 1, 1259, 'W1', 4, 20, 80),
  ('T1002', 1, 1259, 'W1', 3, 20, 60),
  ('T1003', 1, 1259, 'W1', 3, 20, 60),
  ('T1005', 1, 1060, null, 1, 110, 110),
  ('T1006', 1, 1259, 'W2', 30, null, 800),
  ('T1007', 1, 1259, 'W2', 3, null, 80),
  ('T1008', 1, 1060, 'W4', 2, 118, 236),
  ('T1008', 2, 3001, null, 2, 5, 10);
-- «تصفية مبيعات أجلة» و«توصيل طلبات» (ph.import_cash_extras): 1002 اتعلّم عليها «اتحصلت» في فارما فلاي، و1006 تذكرة توصيل طلبات
update stage.sales set collected = true where doc_key = 'T1002';
update stage.sales set sale_type = 3 where doc_key = 'T1006';
-- «عملاء تابعون» (ph.import_customer_subs): C1 عليه «تطبيق أعضاء تابعون» وفي قايمته موظف واحد، و1002 عليها رقم واسم الموظف، و1006 اسم بس
update stage.customers set has_subs = true where code = 'C1';
-- «نسبة التحمل» والدمغة (ph.import_customer_coverage): C1 عليه كلهم، وC3 نسبة غلط مابتتنقلش
update stage.customers set pay_before = 5, pay_after = 15, fixed_fee = 2, pay_variable = true where code = 'C1';
update stage.customers set pay_after = 150 where code = 'C3';
insert into stage.customer_subs (customer_code, ext_no, name) values ('C1', '501', ' موظف تجربة '), ('C9', '7', 'عميل مش موجود'), ('C1', null, ' ');
update stage.sales set sub_no = '501', sub_name = 'موظف تجربة' where doc_key = 'T1002';
update stage.sales set sub_name = ' موظف تاني ' where doc_key = 'T1006';
update stage.sales set sub_name = 'مرتجع مالوش موظف' where doc_key = 'T1007';
-- «جدولة المديونية» (ph.import_installments): قسط لسه وقسط اتحصل لـ C1، وعميل مش موجود وقيمة صفر بيتسابوا
insert into stage.customer_installments (legacy_id, customer_code, due_on, amount, collected, paid_on) values
  ('I1', 'C1', '2019-07-08', 200, false, null), ('I2', 'C9', '2019-07-08', 50, false, null),
  ('I3', 'C1', '2019-08-08', 0, false, null), ('I4', 'C1', '2019-09-08', 75.5, true, '2019-09-10');

insert into stage.payments (doc_key, legacy_no, at, kind, party_code, amount) values
  ('PAY1', 'C-1', '2018-04-01 10:00', 'from_customer', 'C1', 60),
  ('PAY2', 'C-2', '2022-02-01 10:00', 'from_customer', 'C1', 300),
  ('PAY3', 'C11', '2023-01-01 10:00', 'to_supplier', 'V1', 1000),     -- = حركة الخزنة 11 تحت
  ('PAY4', 'C-3', '2024-04-01 10:00', 'to_customer', 'C1', 20);
-- خصم تحصيل (Operation 15 في فارما فلاي): بينزّل حساب العميل، مش فلوس
insert into stage.party_adjustments (doc_key, at, party_type, party_code, amount, note) values
  ('C16', '2024-04-02 10:00', 'customer', 'C1', -20, 'خصم تحصيل (فارما فلاي C16)');

insert into stage.adjustments (doc_key, line_no, legacy_no, at, location_code, item_code, batch_key, qty_units, reason) values
  ('ADJ1', 1, '90', '2020-01-05 09:00', 'S1', 1259, 'W1', -23, 'expired'),
  ('ADJ2', 1, '91', '2023-09-01 09:00', 'S1', 1259, 'W3', -6, 'transfer'),
  ('ADJ2', 2, '91', '2023-09-01 09:00', 'S2', 1259, 'W3', 6, 'transfer');

-- فارمافلاي النهارده
insert into stage.current_stock (location_code, item_code, batch_key, qty_units) values
  ('S1', 1259, 'W2', 27), ('S1', 1259, 'W3', 84), ('S2', 1259, 'W3', 6),
  ('S1', 1060, 'W4', 8), ('S1', 1060, 'W9', 4),       -- W9: تشغيلة مش معروفة لينا (نفس الصنف، المجموع مظبوط)
  ('S1', 2001, 'W5', 2);                               -- رصيد مالوش أي تاريخ
insert into stage.current_balances (party_type, party_code, balance) values
  ('customer', 'C1', 420), ('customer', 'C2', 15), ('supplier', 'V1', 1670), ('supplier', 'V2', 2100);

-- قانون التكلفة: تكلفة العلبة من كل سطر شرا بتاريخه (من غير البونص). البنادول 3 وحدات في العلبة.
-- فاتورة 2021-05-10 بتاعة الأوجمنتين جت بعد بيعته (2021-05-09): البيعة دي مالهاش شرا قبلها
insert into stage.cost_points (item_code, day, seq, pack_cost) values
  (1259, '2018-03-01', 1, 45), (1259, '2021-05-10', 2, 60), (1060, '2021-05-10', 3, 80), (1259, '2023-08-01', 4, 70),
  (1060, '2025-01-15', 5, 85);

-- الخزن: درج وخزنة (في تبويبة البنوك). التاريخ بيوصل الدرج لـ 20 بالظبط، والخزنة لـ 95 وفارما فلاي بيقول 85 (فرق 10 يتسوّى)
insert into stage.cash_accounts (code, name, kind, balance, tab) values ('B1', 'درج تجربة', 'drawer', 20, 'cash'), ('B2', 'خزنة تجربة', 'safe', 85, 'bank');
insert into stage.expense_categories (code, name, kind) values ('3', 'كهربا تجربة', 'out'), ('4', 'إيراد تجربة', 'in');
insert into stage.cash_moves (id, at, account_code, op, amount, party_code, memo) values
  (10, '2018-03-02 12:00', 'B1', 1, 70, null, null),          -- بيع كاش
  (11, '2023-01-01 10:00', 'B2', 9, -1000, 'V1', null),       -- دفع لمورد = الدفعة PAY3
  (12, '2024-05-01 20:00:00.007', 'B1', 5, -50, null, null), -- (فارما فلاي بتكتبها بعد بداية الوردية اللي بعدها بأجزاء من الثانية)         -- تسليم الوردية 6: خرج من الدرج
  (13, '2024-05-01 19:59:59.98', 'B2', 6, 50, null, null),          -- ودخل الخزنة
  (14, '2025-03-01 11:00', 'B2', 1003, -200, null, null),     -- مصروف كهربا
  (15, '2025-03-02 11:00', 'B2', 50, 1500, null, 'تمويل تجربة'),   -- تمويل من صاحب المنشأة
  (16, '2025-03-03 11:00', 'B2', 51, -300, null, 'سحب تجربة'),     -- سحب من صاحب المنشأة
  (17, '2025-03-04 11:00', 'B2', 1004, 40, null, null),       -- مقبوضات ببند «إيراد تجربة»
  (18, '2025-03-05 11:00', 'B2', 8, 5, null, 'تصحيح');        -- تصحيح تسليم: بيتنقل بمبلغه وبيانه
-- الورديات: 5 من غير نهاية قبل اللي بعدها (اتقفلت من غير أرقام)، و6 حركات تسليمها الساعة 8 بالليل، و7 آخر وردية (مقفولة)
insert into stage.shifts (id, start_at, end_at, expected, counted, user_login, machine) values
  (5, '2024-04-30 08:00', null, null, null, 'master', 'POS'),
  (6, '2024-05-01 08:00', '2024-05-01 20:00', 52, 50, 'master', 'POS'),
  (7, '2024-05-01 20:00:00.003', '2024-05-02 08:00', 20.5, 20, 'master', 'POS');
-- وقت كتابة فواتير الشرا: بعد تاريخها بساعتين
update stage.purchases set entered_at = at + interval '2 hours';

-- «الأصناف سريعة البيع» (ph.import_quick_items): خانتين صح، وخانة صنفها مش في الدفتر، وخانة بره الشبكة
insert into stage.quick_pages (page, name) values (1, 'أقراص تجربة'), (2, '  '), (9, 'بره');
insert into stage.quick_items (page, grid_row, grid_col, item_code, label) values
  (1, 0, 0, 1259, 'بنادول زرار'), (2, 5, 5, 1060, null), (1, 0, 1, 987654, 'مش موجود'), (1, 6, 0, 1259, 'بره الشبكة');
-- «بدائل الأصناف» (ph.import_sci_names): اسمين، واسم فاضي، وصنف تحت اسمين، وصنف مش في الدفتر
insert into stage.sci_names (code, name) values (23, 'Testazolamide'), (24, 'Testyclovir'), (25, ' ');
insert into stage.item_sci (sci_code, item_code, concentration) values (23, 1259, 500), (24, 1259, 0), (23, 987654, 100), (25, 1060, 10);
-- سطور المواد الفعالة من السيستم (ph.import_ingredient_lines): صنف بسطرين (الأخير هو اللي بيتاخد)، وصنف سطره مش متأكد منه (مسافات وحروف كبيرة)،
-- وصنف عنده اسم علمي من فارما فلاي (بيتساب)، وصنف مش في الدفتر، وسطر من غير مادة فعالة
insert into stage.ingredient_lines (item_code, form, ingredients, sure) values
  (1060, 'cap', 'old text 1mg', true), (1060, 'tab', 'testcillin 500mg', true), (2001, 'TAB', '  Testcillin   500mg ', false),
  (1259, 'tab', 'testcillin 500mg', true), (987654, 'tab', 'other 1mg', true), (424242, 'tab', '?', false);
-- «التصنيف الأساسي / الفرعي» وخصم كارت الصنف (ph.import_item_groups): فئتين ليهم أصناف، وفئة فاضية، واسم قصير مايتنقلش
insert into stage.main_categories (code, name, active) values (1, 'غير مخصص', true), (2, 'نوع تجربة', true);
insert into stage.categories (code, name, active) values (5, 'Antibiotic', true), (7, 'Pain', true), (9, 'فئة فاضية', true), (11, 'x', true);
update stage.items set main_category_code = 1, buy_discount = 25, buy_extra_discount = 2, buy_tax = 0.5 where code = 1259;
update stage.items set main_category_code = 2 where code = 1060;
-- «آخر جرد» (ph.import_last_counted): البنادول اتجرد، والتاريخ القديم أوي (1980) مش تاريخ جرد
update stage.items set last_counted = '2026-10-04 16:37' where code = 1259;
update stage.items set last_counted = '1980-01-04 00:00' where code = 1060;
-- قايمة «أدوات» (ph.import_tools): مذكرتين وواحدة فاضية، مهمتين مفتوحين (واحدة على صنف مش في الدفتر) وواحدة خلصت،
-- واسمين في الدليل (واحد من غير رقم) واسم قصير مايتنقلش
insert into stage.notes (kind, code, body, at) values ('shift', 1, 'مذكرة تجربة', '2026-10-01 10:00'), ('shift', 2, 'مذكرة أحدث', '2026-11-01 10:00'),
  ('shift', 3, '   ', null), ('reorder', 1, 'اطلب بدري', null);
insert into stage.tasks (code, body, done, operation, item_code, started_at, ended_at) values
  (1, 'Negative sales for [PANADOL]', false, 5, 1259, '2026-11-01 10:00', null),
  (2, 'Expiry logic error for [GONE]', false, 2, 987654, '2026-11-02 10:00', null),
  (3, 'مهمة خلصت', true, 1, null, '2026-10-01 10:00', '2026-10-02 10:00');
insert into stage.phone_kinds (code, name) values (1, 'mob'), (2, 'tel');
insert into stage.phone_people (code, name) values (1, 'عم تجربة'), (2, 'من غير رقم'), (3, 'x');
insert into stage.phone_numbers (person_code, kind_code, tel) values (1, 1, '01000000001'), (1, 2, '0400000002'), (3, 1, '01000000003');
-- قايمة «ملفات» (ph.import_staff_cards): وظيفتين وواحدة فاضية، موظفين (واحد ساب الشغل) ومندوب توصيل، واسم قصير مايتنقلش
insert into stage.job_types (code, name) values (1, 'وظيفة تجربة'), (2, 'وظيفة تانية'), (3, '  ');
insert into stage.staff_cards (code, kind, name, job_code, joined_on, salary, married, active, left_on, city, pin, phones) values
  (501, 'employee', 'موظف تجربة', 1, '2024-01-10 00:00', 3000, true, true, null, ' مدينة تجربة ', 7001, '{" 01000000001 ", "", "01000000002"}'),
  (502, 'employee', 'موظف ساب', 2, '2023-05-01 00:00', 2500, false, false, '2025-06-30 00:00', null, 7002, null),
  (503, 'delivery', 'مندوب تجربة', null, null, null, null, true, null, null, 7002, '{}'),
  (504, 'employee', 'x', null, null, null, null, true, null, null, null, null);
-- «رقم التعريف» على التذاكر (posTickets.PinNumber = كارت الموظف): بيعة باسم 501، ومرتجع باسم 502 (ساب بعدها)، وكارت مش موجود
update stage.sales set pin_code = 501 where doc_key = 'T1008';
update stage.sales set pin_code = 502 where doc_key = 'T1007';
update stage.sales set pin_code = 999 where doc_key = 'T1005';
-- «فجوات الترقيم» (ph.import_ticket_gaps): من كل أرقام posTickets (التحصيل والتذاكر الصفر كمان، اللي مابيتنقلوش):
-- 1004 ضاعت بين 1003 و1005، و1010-1011 ضاعوا بعد تحصيل 1009
insert into stage.ticket_gaps (gap_from, gap_to, before_at, after_at) values
  (1004, 1004, '2020-02-01 18:00', '2021-05-09 20:00'),
  (1010, 1011, '2026-11-02 10:00', '2026-11-02 10:05');