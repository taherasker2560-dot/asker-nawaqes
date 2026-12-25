-- اختبار النقل: بعد import-sample.sql. البرنامج لازم يبان كأنه شغال من 2018، وأرصدته = فارمافلاي النهارده بالظبط.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;
\ir helpers.sql

create temp table result as select ph.import_history('عينة تجريبية', '2026-11-13 03:00+02') as s;
create temp table cash_result as select ph.import_cash_history('2026-11-13 03:00+02') as s;
create temp table law_result as select ph.import_cost_points() as s;
create temp table rules_result as select ph.import_sale_rules() as s;
create temp table cards_result as select ph.import_card_extras() as s;
select tst.eq(ph.import_return_links()::text, '{"linked": 1, "returns": 1}', 'المرتجع للمورد اتربط بفاتورته من علامة فارما فلاي على السطر (Returned)');
select tst.eq((select i.legacy_no from ph.purchase_returns r join ph.purchase_invoices i on i.id = r.purchase_id where r.legacy_no = '503'), '502',
              'المرتجع 503 على الفاتورة 502');
select tst.eq(ph.import_return_links()::text, '{"linked": 1, "returns": 1}', 'الربط مرتين مابيغيّرش');
select tst.fails($$update ph.purchase_returns set total = 1 where legacy_no = '503'$$, 'اترحّل', 'وبعد الربط المرتجع لسه مقفول');
select tst.eq(ph.import_customer_discounts()::text, '{"skipped": 1, "with_discount": 1}', 'خصم العملاء: C1 بنسبته، وC3 (120%) اتساب');
select tst.eq((select string_agg(legacy_id || ':' || discount_pct, ' ' order by legacy_id) from ph.customers), 'C1:7.50 C2:0.00 C3:0.00', 'نسبة الخصم على كارت العميل');
select tst.eq(ph.import_cash_customers()::text, '{"cash": 1, "with_city": 1, "cash_active": 1}', 'العملاء النقدي: C2 عميل نقدي ومدينته');
select tst.eq((select string_agg(concat_ws(':', legacy_id, is_cash, city, email), ' ' order by legacy_id) from ph.customers),
              'C1:f C2:t:مدينة تجربة:c2@example.com C3:f', 'كارت العميل النقدي: المدينة والبريد');
select tst.eq(ph.import_customer_subs()::text, '{"subs": 1, "cards": 1, "sales": 2}', 'العملاء التابعين: C1 وموظفه وفاتورتين (المرتجع والعميل اللي مش موجود اتسابوا)');
select tst.eq((select string_agg(concat_ws(':', s.legacy_no, x.sub_no, x.sub_name), ' ' order by s.legacy_no) from ph.sale_subs x join ph.sales s on s.id = x.sale_id),
              '1002:501:موظف تجربة 1006:موظف تاني', 'موظف كل فاتورة');
select tst.eq((select string_agg(concat_ws(':', c.legacy_id, c.has_subs, s.ext_no, s.name), ' ') from ph.customer_subs s join ph.customers c on c.id = s.customer_id),
              'C1:t:501:موظف تجربة', 'قايمة «عملاء تابعون»');
select tst.eq(ph.import_installments()::text, '{"open": 1, "skipped": 2, "installments": 2}', 'جدولة المديونية: قسطين لـ C1 (العميل اللي مش موجود والقيمة صفر اتسابوا)');
select tst.eq((select string_agg(concat_ws(':', i.legacy_id, c.legacy_id, i.due_on, i.amount, i.collected, i.paid_on), ' ' order by i.legacy_id)
               from ph.customer_installments i join ph.customers c on c.id = i.customer_id), 'I1:C1:2019-07-08:200.00:f I4:C1:2019-09-08:75.50:t:2019-09-10', 'الأقساط بتاريخها وقيمتها وتحصيلها');
select tst.eq(ph.import_installments()::text, '{"open": 1, "skipped": 2, "installments": 2}', 'النقل مرتين مابيكررش');
select tst.eq(ph.import_customer_coverage()::text, '{"fee": 1, "skipped": 1, "coverage": 1, "variable": 1}', 'نسبة التحمل والدمغة (C3 نسبتها غلط اتسابت)');
select tst.eq((select string_agg(concat_ws(':', legacy_id, pay_before, pay_after, fixed_fee, pay_variable), ' ' order by legacy_id) from ph.customers),
              'C1:5.00:15.00:2.00:t C2:0.00:0.00:0.00:f C3:0.00:0.00:0.00:f', 'على كارت العميل');
select tst.eq(ph.import_hd_customers()::text, '{"hd": 1, "hd_cash": 1, "with_address": 1}', 'عملاء التوصيل: C2 بعنوانه ومسموح له يشتري نقدي');
select tst.eq((select string_agg(concat_ws(':', legacy_id, coalesce(title, '-'), coalesce(building, '-'), coalesce(street, '-'), coalesce(floor, '-'), coalesce(flat, '-')), ' ' order by legacy_id) from ph.customers),
              'C1:-:-:-:-:- C2:أستاذ:7:شارع تجربة:2:- C3:-:-:-:-:-', 'اللقب والمبنى والشارع والدور (الشقة الفاضية مابتتنقلش)');
select tst.eq(ph.import_patient_customers()::text, '{"patients": 2, "with_birth": 1}', 'عملاء المستشفى: C1 وC3 (سنة ميلاد C1 غلط اتسابت)');
select tst.eq((select string_agg(concat_ws(':', legacy_id, is_patient, coalesce(birth_year::text, '-'), coalesce(nationality, '-')), ' ' order by legacy_id) from ph.customers),
              'C1:t:-:- C2:f:-:- C3:t:1985:جنسية تجربة', 'سنة الميلاد والجنسية على الكارت');
select tst.eq(ph.import_item_wholesale()::text, '{"dist": 1, "wholesale": 1}', 'خصم الجملة / الموزع من كارت الصنف (150% اتساب)');
select tst.eq((select string_agg(concat_ws(':', id, wholesale_disc, dist_disc), ' ' order by id) from ph.items where id in (1060, 1259)), '1060:0.00:20.00 1259:12.50:0.00', 'الخصومات على الأصناف');
select tst.eq(ph.import_wholesale_customers()::text, '{"taxed": 1, "priced": 1, "wholesale": 1}', 'عملاء الجملة: C2 بسعر الجملة وضريبة');
select tst.eq((select string_agg(concat_ws(':', legacy_id, is_wholesale, pricing_type, line_discount, extra_discount, extra_charge, tax_enabled, coalesce(pay_method, '-')), ' ' order by legacy_id) from ph.customers),
              'C1:f:1:0.00:0.00:0.00:f:- C2:t:2:4.50:0.00:1.00:t:credit C3:f:1:0.00:0.00:0.00:f:-', 'نوع التسعير والخصومات (الخصم الاضافى الغلط اتساب) وطريقة الدفع آجل');
select tst.eq(ph.import_vat()::text, '{"items": 1, "lines": 1, "types": 2, "one_pct": 1, "invoices": 1}',
              'ضريبة القيمة المضافة: نوعين (النسبة الغلط اتسابت)، الاوجمنتين، سطر P4 وفاتورتها، و«1% ضريبة» على P3');
select tst.eq((select string_agg(concat_ws(':', legacy_id, name, pct, active, on_purchases, on_sales), ' ' order by legacy_id) from ph.vat_types),
              '1:Vat Egypt 14:14.00:t:t:f 2:ضريبة تجربة:5.00:f:f:t', 'الأنواع بنسبتها وعلى المشتريات / المبيعات');
select tst.eq((select string_agg(i.id || ':' || t.legacy_id, ' ') from ph.items i join ph.vat_types t on t.id = i.vat_id), '1060:1',
              '«تطبيق ضريبة القيمة المضافة» على الصنف (النوع اللي مش موجود اتساب)');
select tst.eq((select string_agg(concat_ws(' / ', lv.tax, lv.vat_pct, l.cost_total), ' ') from ph.purchase_line_vat lv join ph.purchase_invoice_lines l on l.id = lv.line_id),
              '11.900 / 14.00 / 850.00', 'ضريبة السطر في العلبة ونسبتها');
select tst.eq((select string_agg(concat_ws(':', i.legacy_no, v.vat_total, v.one_pct, v.one_pct_value), ' ' order by i.legacy_no)
               from ph.purchase_vat v join ph.purchase_invoices i on i.id = v.invoice_id), '504:0.00:t:21.00 505:119.00:f:0.00', 'ضريبة الفاتورة و«1% ضريبة»');
select tst.eq((select concat_ws(' / ', total, header_adjust) from ph.purchase_invoices where legacy_no = '505'), '830.00 / -20.00',
              'إجمالي الفاتورة وفرقها زي ما هم (الضريبة جوه الفرق زي فارما فلاي)');
select tst.eq(ph.import_vat()::text, '{"items": 1, "lines": 1, "types": 2, "one_pct": 1, "invoices": 1}', 'والنقل مرتين مابيكررش');
select tst.eq(ph.import_purchase_extras()::text, '{"ref2": 1, "patches": 1, "cost_mode": 1, "extra_charge": 1, "extra_discount": 1}',
              'فواتير الشرا: رقم التشغيلة لسطر P4، ورقم المنشأة والخصم والتكاليف لـ P3 (رقم المنشأة الفاضي اتساب)، و«بحساب سعر التكلفة» لـ P4');
select tst.eq((select string_agg(concat_ws(' / ', pp.patch_no, l.cost_total), ' ') from ph.purchase_line_patch pp join ph.purchase_invoice_lines l on l.id = pp.line_id),
              'LOT-7 / 850.00', 'رقم التشغيلة على سطره');
select tst.eq((select string_agg(concat_ws(':', i.legacy_no, coalesce(x.ref2, '-'), x.extra_discount, x.extra_charge, x.cost_mode), ' ' order by i.legacy_no)
               from ph.purchase_extras x join ph.purchase_invoices i on i.id = x.invoice_id),
              '504:REF-3:4.00:1.50:f 505:-:0.00:0.00:t', 'رقم المنشأة والخصم والتكاليف ونوع الفاتورة على فاتورتها');
select tst.eq(ph.import_purchase_extras()::text, '{"ref2": 1, "patches": 1, "cost_mode": 1, "extra_charge": 1, "extra_discount": 1}', 'والنقل مرتين مابيكررش');
create temp table sci_result as select ph.import_sci_names() as s;
create temp table cashx_result as select ph.import_cash_extras() as s;
create temp table ingr_result as select ph.import_ingredient_lines() as s;
select tst.eq((select concat_ws(' / ', s ->> 'names', s ->> 'items', s ->> 'sure', s ->> 'unsure', s ->> 'has_pharmafly_names', s ->> 'not_in_books', s ->> 'blank', s ->> 'lines') from ingr_result),
              '1 / 2 / 1 / 1 / 1 / 1 / 1 / 5', 'المواد الفعالة من السيستم: مجموعة واحدة على صنفين (واحد متأكد وواحد اتأكد)، واللي عنده اسم علمي من فارما فلاي والمش في الدفتر والفاضي اتساب');
select tst.eq((select string_agg(x.item_id || ':' || n.name || ':' || x.sure || ':' || coalesce(x.concentration::text, '-'), ' | ' order by x.item_id) from ph.item_sci x join ph.sci_names n on n.id = x.sci_id where n.source = 'asker'),
              '1060:testcillin 500mg · أقراص:true:- | 2001:testcillin 500mg · أقراص:false:-', 'الصنف بآخر سطر، والمسافات والحروف الكبيرة مابتفرقش مجموعة');
select tst.eq((select string_agg(n.source || ':' || count, ' ' order by n.source) from (select n.source, count(*) from ph.item_sci x join ph.sci_names n on n.id = x.sci_id where x.item_id = 1259 group by n.source) n), 'pharmafly:2', 'أسماء فارما فلاي لصنف 1259 زي ما هي (مفيش اسم من السيستم اتضاف عليها)');
select tst.eq(ph.import_ingredient_lines() ->> 'items', '2', 'النقل مرتين مابيكررش');
select tst.eq((select count(*)::int from ph.sci_names where source = 'asker'), 1, 'والمجموعة ماتتكررش');

create temp table flags_result as select ph.import_item_flags() as s;
select tst.eq((select concat_ws(' / ', s ->> 'reorder_general', s ->> 'min_stock', s ->> 'reorder_visible', s ->> 'bags', s ->> 'notes') from flags_result),
              '2 / 1 / 1 / 1 / 1', 'النواقص: العامة وحد الطلب وكل الشركات والحقيبة والملاحظة من كارت الصنف');
select tst.eq((select concat_ws(' / ', reorder_general, min_stock) from ph.items where id = 1259), 't / 2.00', 'والبنادول اتعلّم');
select tst.eq((select concat_ws(' / ', i.reorder_visible, s.name, i.reorder_note) from ph.items i join ph.suppliers s on s.id = i.bag_id where i.id = 1060),
              't / مخزن AMG / طلب من AMG يوم 08-12', 'الاوجمنتين: كل الشركات + حقيبة المورد + الملاحظة');
select tst.eq((select concat_ws(' / ', reorder_general, reorder_visible, coalesce(bag_id::text, '-')) from ph.items where id = 2001), 't / f / -', 'العام مالوش حقيبة');
create temp table card_result as select ph.import_item_card() as s;
select tst.eq((select string_agg(id || ':' || coalesce(has_expiry::text, '-'), ' ' order by id) from ph.items where id in (1060, 1259, 2001)),
              '1060:true 1259:- 2001:false', '«تطبيق تاريخ للصلاحية» من فارما فلاي، واللي مالوش علامة فاضي');
select tst.eq((select s::text from card_result), '{"rack": 1, "notes": 1, "weight": 1, "serials": 2, "name_old": 1, "max_stock": 1, "no_expiry": 1, "order_size": 1, "expiry_alert": 1, "sale_blocked": 1, "serial_items": 1, "profit_method": 1, "guaranty_items": 1}',
              'كارت الصنف: الرف وأقصى حد وحجم الطلب والتنبيه والحظر والاسم القديم');
select tst.eq((select concat_ws(' / ', rack, drawer, max_stock, order_size, expiry_alert_months, sale_blocked, active, name_old) from ph.items where id = 1060),
              '3 / 12 / 20.00 / 6.00 / 3 / t / t / AUGMENTIN 1GM 14 TAB', 'الاوجمنتين: المحظور بيعه لسه شغال، والاسم القديم من غير مسافات');
select tst.eq((select concat_ws(' / ', coalesce(name_old, '-'), max_stock) from ph.items where id = 1259), '- / 0.00', 'البنادول: الاسم القديم زي الحالي والحد بالسالب اتسابوا');
select tst.eq((select string_agg(id || ':' || coalesce(notes, '-'), ' | ' order by id) from ph.items where id in (1060, 1259)),
              '1060:DEMO: يتحفظ بعيد عن الشمس | 1259:-', '«ملاحظات» (xMemo) من غير المسافات، والفاضية مابتتنقلش');
select tst.eq((select string_agg(id || ':' || coalesce(profit_method || ' ' || profit_value, '-'), ' | ' order by id) from ph.items where id in (1060, 1259)),
              '1060:fixed 5.00 | 1259:-', '«حساب الارباح»: القيمة الثابتة اتنقلت، والنسبة اللي برّه الحد لأ');
select tst.eq((select concat_ws(' / ', has_serial, has_guaranty, guaranty_info) from ph.items where id = 1060), 't / t / DEMO: ضمان سنة من الوكيل',
              'الرقم المتسلسل والضمان ومعلوماته من غير المسافات');
select tst.eq((select string_agg(x.serial || ':' || x.sold || ':' || (x.customer_id is not null), ' | ' order by x.serial) from ph.item_serials x where x.item_id = 1060),
              'DEMO-SN-1:true:true | DEMO-SN-2:false:false', '«ارقام متسلسلة»: المباع بعميله، والمتكرر بحروف تانية والصنف اللي مش موجود مابيتنقلوش');
select tst.eq((select string_agg(id || ':' || coalesce(weight::text, '-'), ' | ' order by id) from ph.items where id in (1060, 1259)), '1060:12.346 | 1259:-', '«الوزن» بتلات أرقام عشرية');
create temp table gaps_result as select ph.import_ticket_gaps() as s;
select tst.eq((select concat_ws(' / ', s ->> 'gaps', s ->> 'missing') from gaps_result), '2 / 3', 'فجوات الترقيم: فجوتين، 3 تذاكر ضاعت');
select tst.eq((select string_agg(gap_from || '-' || gap_to || ' ' || to_char(after_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'), ', ' order by gap_from)
               from ph.pf_ticket_gaps), '1004-1004 2021-05-09 20:00, 1010-1011 2026-11-02 10:05', 'بأرقامها ووقت التذكرة اللي بعدها بساعة الصيدلية');
select tst.eq((ph.import_ticket_gaps() ->> 'gaps')::int, 2, 'ولو اتنده تاني مابيكررش');
create temp table groups_result as select ph.import_item_groups() as s;
select tst.eq((select s::text from groups_result), '{"sub": 3, "main": 2, "items_main": 2}', 'التصنيفات: 2 أساسي و3 فرعي');
create temp table tools_result as select ph.import_tools() as s;
select tst.eq((select s::text from tools_result), '{"notes": 2, "phones": 2, "tasks_open": 2, "reorder_notes": 1}', 'أدوات: مذكرتين، مهمتين مفتوحين، اسمين');
select tst.eq((ph.import_last_counted() ->> 'last_counted')::int, 1, 'آخر جرد: صنف واحد (التاريخ القديم أوي اتساب)');
select tst.eq((select to_char(last_counted at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.items where id = 1259), '2026-10-04 16:37', 'بنفس الساعة اللي في فارما فلاي');
select tst.eq((ph.import_last_counted() ->> 'last_counted')::int, 0, 'ولو اتنده تاني مابيغيرش حاجة');
select tst.eq(ph.import_staff_cards()::text, '{"delivery": 1, "employees": 2, "job_types": 2}', 'الموظفين: موظفين ومندوب ووظيفتين (الفاضي والقصير اتسابوا)');
select tst.eq(ph.import_staff_cards()::text, '{"delivery": 1, "employees": 2, "job_types": 2}', 'ولو اتنده تاني مابيكررش');
select tst.eq(ph.import_sale_pins()::text, '{"new": 2, "sales": 1, "returns": 1, "unknown": 1}', '«رقم التعريف»: بيعة ومرتجع اتربطوا بالموظف، والكارت اللي مش موجود اتساب');
select tst.eq(ph.import_sale_pins() ->> 'new', '0', 'ولو اتنده تاني مابيكررش');
select tst.eq(ph.import_reorder_dates()::text, '{"last_order": 1, "reorder_at": 1}', '«ناقص من» و«آخر وقت طلب»: الاوجمنتين (والتاريخ القديم أوي اتساب)');
select tst.eq((select to_char(reorder_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') || ' / ' || to_char(last_order_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI') from ph.items where id = 1060), '2026-11-30 13:45 / 2026-11-28 10:05', 'بنفس الساعة اللي في فارما فلاي');
select tst.eq((select count(*) from ph.items where reorder_at is not null)::int, 1, 'والباقي فاضي (مش «دلوقتي» من رجوع النواقص)');
select tst.eq(ph.import_reorder_dates()::text, '{"last_order": 0, "reorder_at": 0}', 'ولو اتنده تاني مابيغيرش حاجة');
-- التصنيع (ph.import_manufacture): الترامادول «يصنع من المكونات» (من البنادول)، البنادول «مادة خام»، وأمرين تشغيل للعرض
select tst.eq(ph.import_manufacture()::text, '{"lines": 1, "orders": 2, "recipes": 1, "manufactured": 1, "raw_material": 1, "lines_skipped": 2}',
              'التصنيع: العلامتين والوصفة (المكوّن اللي مش موجود والصنف اللي مش بيتصنع اتسابوا) والأوامر');
select tst.eq((select string_agg(concat_ws(' / ', o.no, o.run_day, o.source, coalesce(o.memo, '-'), (select string_agg(l.item_id || ':' || l.packs || ':' || coalesce(l.memo, '-'), ',') from ph.manufacture_lines l where l.order_id = o.id)), ' | ' order by o.pf_code)
               from ph.manufacture_orders o), '15 / 2026-10-01 / pharmafly / DEMO تشغيلة / 2001:5:DEMO | PF-7002 / 2026-10-02 / pharmafly / -',
              'الأمر برقمه من غير مسافات، واللي من غير رقم بكوده، والسطر اللي صنفه مش موجود أو عبواته صفر اتساب');
select tst.eq((select string_agg(master_item_id || '<' || item_id || ':' || qty_units, ' ') from ph.item_recipes), '2001<1259:3.0000', 'الوصفة');
select tst.eq(ph.import_manufacture() ->> 'orders', '0', 'ولو اتنده تاني مابيكررش');
select tst.eq((select concat_ws(' / ', (select e.no from ph.sales s join ph.sale_employees se on se.sale_id = s.id join ph.employees e on e.id = se.employee_id where s.legacy_no = '1008'),
                                (select e.no from ph.sale_returns r join ph.sale_return_employees re on re.return_id = r.id join ph.employees e on e.id = re.employee_id where r.legacy_no = '1007'),
                                (select count(*) from ph.sales s where s.legacy_no = '1005' and not exists (select 1 from ph.sale_employees se where se.sale_id = s.id)))), '501 / 502 / 1', 'كل تذكرة على كارتها');
select tst.eq((select string_agg(concat_ws(' / ', e.no, e.name, j.name, e.joined_on, e.salary, e.active), ' | ' order by e.no) from ph.employees e left join ph.job_types j on j.id = e.job_id),
              '501 / موظف تجربة / وظيفة تجربة / 2024-01-10 / 3000.00 / t | 502 / موظف ساب / وظيفة تانية / 2023-05-01 / 2500.00 / f | 503 / مندوب تجربة / 0.00 / t',
              'كل كارت برقمه في فارما فلاي ووظيفته وتاريخ التحاقه وراتبه');
select tst.eq((select string_agg(concat_ws(' / ', e.no, e.city, e.pin, array_to_string(e.phones, ','), e.phone), ' | ' order by e.no) from ph.employees e),
              '501 / مدينة تجربة / 7001 / 01000000001,01000000002 / 01000000001 | 502 /  | 503 / ',
              'المدينة ورقم التعريف وأرقام التليفون؛ رقم التعريف المتكرر في فارما فلاي مابيتنقلش');
select tst.eq((select string_agg(c.no || ':' || c.name_ar, ' | ' order by c.no) from ph.categories c), '5:Antibiotic | 7:Pain | 9:فئة فاضية', 'كل فئة برقمها، والفاضية كمان');
select tst.eq((select concat_ws(' / ', m.no, i.buy_discount, i.buy_extra_discount, i.buy_tax) from ph.items i join ph.main_categories m on m.id = i.main_category_id where i.id = 1259),
              '1 / 25.00 / 2.00 / 0.50', 'البنادول تحت نوعه وبخصم كارته');
select tst.eq((select concat_ws(' / ', s ->> 'hidden_accounts', s ->> 'settled_sales', s ->> 'delivery_sales') from cashx_result), '1 / 1 / 1',
              'بعد النقل: «درج 1» (مش في فارما فلاي ومالوش حركة) اتخبى، و1002 متحصّلة، و1006 توصيل طلبات');
select tst.eq((select listed from ph.cash_accounts where name = 'درج 1'), false, 'خزنة البداية مش في القوايم');
select tst.eq((select s::text from sci_result), '{"items": 2, "names": 2, "skipped": 2}', 'بدائل الأصناف: اسمين على صنف، واتساب 2');
select tst.eq((select string_agg(sci_id || ':' || item_id || ' ' || coalesce(concentration::text, '-'), ' | ' order by sci_id) from ph.item_sci where sci_id in (select id from ph.sci_names where source = 'pharmafly')), '23:1259 500.000 | 24:1259 -', 'كل صنف تحت اسمه بتركيزه (أسماء فارما فلاي)');
create temp table quick_result as select ph.import_quick_items() as s;
select tst.eq((select s::text from quick_result), '{"quick": 2, "skipped": 2}', 'الأزرار: اتنقل 2 واتساب 2');
select tst.eq((select string_agg(page || ':' || grid_row || ':' || grid_col || ' ' || item_id || ' ' || coalesce(label, '-'), ' | ' order by page) from ph.quick_items), '1:0:0 1259 بنادول زرار | 2:5:5 1060 -', 'كل زرار في خانته');
select tst.eq((select string_agg(name, ' | ' order by page) from ph.quick_pages where page <= 2), 'أقراص تجربة | صفحة 2', 'اسم الصفحة من فارما فلاي، والفاضي بيفضل');

-- ---------------------------------------------------------------- خانات الكروت
select tst.eq((select short || ' ' || phones[1] || ' ' || phone || ' ' || district || ' ' || check_name from ph.suppliers where legacy_id = 'V1'),
              'AMG 01012345678 201012345678 وسط AMG GROUP', 'كارت المورد: الرمز والتليفون والمنطقة واسمه على الشيك');
select tst.eq((select string_agg(legacy_id, ',') from ph.suppliers where not active), 'V2', 'المورد المتشال في فارما فلاي متشال عندنا');
select tst.eq((select max_ticket || ' ' || terms from ph.customers where legacy_id = 'C1'), '100.00 شروط تجربة', 'حد البيعة الواحدة وشروط التعاقد');
select tst.eq((select string_agg(legacy_id || ':' || is_credit || '/' || is_delivery || '/' || active, ' ' order by legacy_id) from ph.customers),
              'C1:true/false/true C2:false/true/true C3:true/false/false', 'آجل وتوصيل ومتشال زي فارما فلاي');
select tst.eq((select s.legacy_id from ph.items i join ph.suppliers s on s.id = i.supplier_id where i.id = 1259), 'V1', 'المورد المسجل للصنف');
select tst.eq((select count(*) from ph.settled_purchases), 2::bigint, 'المسدد في فارما فلاي متعلّم (فاتورة ومرتجع)');
select tst.eq((select s ->> 'settled_docs' from cards_result), '2', 'وملخص النقل بيقولهم');

-- ---------------------------------------------------------------- اللي اتنقل
select tst.eq((select (s ->> 'sales')::int from result), 6, 'اتنقلت 6 فواتير بيع');
select tst.eq((select (s ->> 'sale_returns')::int from result), 1, 'ومرتجع بيع');
select tst.eq((select (s ->> 'purchases')::int || '/' || (s ->> 'purchase_returns')::int from result), '5/1', '5 فواتير شرا ومرتجع للمورد');
select tst.eq((select (s ->> 'payments')::int from result), 4, '4 تحصيل وسداد');
select tst.eq((select (s ->> 'adjustments')::int from result), 3, 'تسويتين من فارمافلاي + تسوية النقل');
select tst.eq((select s ->> 'first_day' from result), '2018-03-01', 'البرنامج بيبدأ من أول مارس 2018');
select tst.eq((select s -> 'skipped' from result), '{"sales": 0, "payments": 0, "purchases": 0, "sale_lines": 0, "purchase_lines": 0}'::jsonb, 'مفيش ولا سطر اتساب');

-- ---------------------------------------------------------------- كأنه شغال من 2018
select tst.eq((select business_day from ph.sales where legacy_no = '1002'), '2018-03-02'::date, 'بيع 1:30 بالليل اتحسب على يوم 2 مارس');
select tst.eq((select string_agg(no, ',' order by at) from ph.sales),
              'S-2018-000001,S-2018-000002,S-2020-000001,S-2021-000001,S-2022-000001,S-2026-000001', 'أرقامنا مسلسلة لكل سنة');
select tst.eq((select no from ph.sales where legacy_no = '1006'), 'S-2022-000001', 'وتقدر تدوّر برقم تذكرة فارمافلاي');
select tst.eq((select real_discount from ph.purchase_invoice_lines l join ph.purchase_invoices i on i.id = l.invoice_id where i.legacy_no = '501'),
              0.3182, 'خصم فاتورة 2018 الفعلي بعد البونص');
select tst.eq((select min(at)::date || ' → ' || (select balance_after from ph.v_item_card where item_id = 1259 order by at desc, doc_id desc limit 1)
               from ph.v_item_card where item_id = 1259), '2018-03-01 → 117.00', 'كارت البنادول من 2018 لحد رصيده النهارده');
select tst.eq((select total from ph.v_sales_daily where business_day = '2018-03-02'), 140.00, 'تقرير البيع اليومي فيه 2018');
select tst.eq((select string_agg(amount::text, ',' order by at) from ph.v_party_statement
               where party_type = 'customer' and party_id = (select id from ph.customers where legacy_id = 'C1')),
              '60.00,-60.00,800.00,-300.00,-80.00,20.00,-20.00', 'كشف حساب الحاج سيد من 2018 كامل (وآخره خصم تحصيل)');
select tst.eq((select business_day || ' ' || amount || ' ' || note from ph.party_ledger where doc_type = 'adjust' and note like 'خصم تحصيل%'),
              '2024-04-02 -20.00 خصم تحصيل (فارما فلاي C16)', 'خصم التحصيل دخل حساب العميل بيومه وملاحظته');
select tst.eq((select count(*) from ph.money_moves where note like 'خصم تحصيل%'), 0::bigint, 'وخصم التحصيل مش فلوس: مالوش حركة خزنة');

-- ---------------------------------------------------------------- الأرصدة = فارمافلاي النهارده
select tst.eq((select string_agg(x, ' | ' order by x) from (
                 select i.name_en || ' @' || l.legacy_id || ' = ' || sum(b.qty_units) as x
                 from ph.stock_balances b join ph.items i on i.id = b.item_id join ph.locations l on l.id = b.location_id
                 group by i.name_en, l.legacy_id having sum(b.qty_units) <> 0) t),
              (select string_agg(x, ' | ' order by x) from (
                 select i.name_en || ' @' || c.location_code || ' = ' || sum(c.qty_units)::numeric(14, 2) as x
                 from stage.current_stock c join ph.items i on i.id = c.item_code group by i.name_en, c.location_code) t),
              'رصيد كل صنف في كل مكان = فارمافلاي');
select tst.eq((select qty_units from ph.stock_balances b join ph.batches t on t.id = b.batch_id where t.legacy_key = 'W2'), 27.00,
              'التشغيلة W2 = 27 زي فارمافلاي');
select tst.eq((select string_agg(coalesce(c.legacy_id, s.legacy_id) || '=' || b.balance, ',' order by coalesce(c.legacy_id, s.legacy_id))
               from ph.party_balances b
               left join ph.customers c on b.party_type = 'customer' and c.id = b.party_id
               left join ph.suppliers s on b.party_type = 'supplier' and s.id = b.party_id where b.balance <> 0),
              'C1=420.00,C2=15.00,V1=1670.00,V2=2100.00', 'حسابات العملاء والموردين = فارمافلاي');
-- المورد زي فارما فلاي: الإجمالي = AmountAdjustment، والفرق عن السطور في header_adjust (السطور وتكلفتها زي ما هي)
select tst.eq((select string_agg(legacy_no || ':' || total || '/' || header_adjust, ' ' order by legacy_no) from ph.purchase_invoices
               where legacy_no in ('505', '506')), '505:830.00/-20.00 506:500.00/500.00', 'خصم الفاتورة كلها وفاتورة القيمة اتنقلوا بإجمالي فارما فلاي');
select tst.eq((select count(*) from ph.purchase_invoice_lines l join ph.purchase_invoices i on i.id = l.invoice_id where i.legacy_no = '506'),
              0::bigint, 'فاتورة القيمة من غير سطور ولا حركة مخزون');
select tst.eq((select total || '/' || header_adjust from ph.purchase_returns where legacy_no = '503'), '110.00/-10.00', 'والمرتجع كمان');
select tst.eq((select sum(cost_total) from ph.purchase_invoice_lines l join ph.purchase_invoices i on i.id = l.invoice_id where i.legacy_no = '505'),
              850.00, 'وتكلفة السطور (قانون التكلفة) ماتغيرتش');
select tst.eq((select count(*) from ph.import_issues where kind = 'balance_reconciled' and detail ->> 'party_type' = 'supplier'), 0::bigint,
              'الموردين طلعوا من التاريخ لوحده من غير تسوية');
select tst.eq((select sum(qty_units) from ph.stock_moves), (select sum(qty_units) from ph.stock_balances), 'الرصيد = مجموع الدفتر');
select tst.eq((select i.track_stock::text || ' ' || count(m.id) from ph.items i left join ph.stock_moves m on m.item_id = i.id
               where i.id = 3001 group by i.track_stock), 'false 0',
              'كارت السحب اتباع من غير حركة مخزون ولا «بيع من غير رصيد» ولا تسوية');

-- ---------------------------------------------------------------- الخزن والمصروفات
select tst.eq((select s - 'entry_times' from cash_result),
              '{"moves": 9, "others": 3, "shifts": 3, "skipped": 0, "accounts": 2, "expenses": 1, "reconciled": 1, "shift_moves": 2, "payments_linked": 1}'::jsonb,
              'الخزن: خزنتين و9 حركات ومصروف و3 «متنوعة» ودفعة مربوطة و3 ورديات وحركتين تسليم وتسوية واحدة');
select tst.eq((select (s ->> 'entry_times')::bigint from cash_result), (select count(*) from ph.purchase_invoices) + (select count(*) from ph.purchase_returns),
              'وقت كتابة كل فاتورة شرا ومرتجع اتنقل');
select tst.eq((select string_agg(b.name || ':' || b.kind || '=' || b.balance, ' ' order by b.name) from ph.v_cash_balances b
               join ph.cash_accounts a using (id) where a.legacy_id is not null),
              'خزنة تجربة:safe=85.00 درج تجربة:drawer=20.00', 'رصيد كل خزنة = فارما فلاي');
select tst.eq((select string_agg(legacy_id || '=' || tab, ' ' order by legacy_id) from ph.cash_accounts where legacy_id is not null), 'B1=cash B2=bank',
              'كل خزنة في تبويبتها (النقدية / البنوك)');
select tst.eq((select string_agg(name || ':' || kind, ' | ' order by legacy_id) from ph.expense_categories where legacy_id in ('3', '4')), 'كهربا تجربة:out | إيراد تجربة:in',
              'البنود بنوعها: مدفوعات ومقبوضات');
select tst.eq((select string_agg(no || ' ' || kind || ' ' || amount || ' ' || coalesce(note, '-') || ' ' || legacy_no, ' | ' order by no) from ph.cash_others),
              'MC-2025-000001 owner_in 1500.00 تمويل تجربة F15 | MC-2025-000002 owner_out 300.00 سحب تجربة F16 | MC-2025-000003 revenue 40.00 - F17',
              'التمويل والسحب من صاحب المنشأة والمقبوضات اتنقلوا مستندات «متنوعة» ببيانهم');
select tst.eq((select string_agg(coalesce(legacy_id::text, '?') || ':' || status || ' ' || coalesce(expected_cash::text, '-') || '/' || coalesce(counted_cash::text, '-')
                                 || ' ' || coalesce(user_name, '-') || ' ' || coalesce(machine, '-'), ' | ' order by legacy_id) from ph.shifts),
              '5:closed -/- master POS | 6:closed 52.00/50.00 master POS | 7:closed 20.50/20.00 master POS', 'الورديات بالمتوقع والعد الفعلي والمستخدم والماكينة');
select tst.eq((select string_agg(m.amount || ' ' || sh.legacy_id, ' | ' order by m.amount) from ph.money_moves m join ph.shifts sh on sh.id = m.doc_id
               where m.doc_type = 'shift' and m.shift_id = sh.id), '-50.00 6 | 50.00 6', 'حركتين التسليم مربوطين بالوردية 6 (رغم فرق أجزاء الثانية)');
select tst.eq((select string_agg(legacy_id || ':' || opening_cash || '/' || left_cash, ' ' order by legacy_id) from ph.shifts where legacy_id is not null),
              '5:0.00/0.00 6:0.00/2.00 7:2.00/20.50', 'اللي فضل في الدرج = المتوقع + اللي خرج في التسليم، وفكّة البداية = اللي فضل من الوردية اللي قبلها');
select tst.eq((select a.legacy_id from ph.settings s join ph.cash_accounts a on a.id = s.handover_account), 'B2', 'التسليم الجديد بيروح الخزنة اللي كانت بتستلم');
select tst.eq((select no || ' ' || amount || ' ' || ec.name || ' ' || e.legacy_no || ' ' || e.business_day from ph.expenses e
               join ph.expense_categories ec on ec.id = e.category_id),
              'EX-2025-000001 200.00 كهربا تجربة F14 2025-03-01', 'المصروف اتنقل مستند ببنده ورقمه');
select tst.eq((select last_no from ph.doc_counters where doc_type = 'EX' and year = 2025), 1, 'وعداد المصروفات بيكمّل بعده');
select tst.eq((select p.legacy_no || ' ' || m.amount from ph.money_moves m join ph.payments p on p.id = m.doc_id where m.doc_type = 'payment'),
              'C11 -1000.00', 'دفع المورد في الخزنة مربوط بالدفعة نفسها');
select tst.eq((select string_agg(note, ' | ' order by at, id) from ph.money_moves where doc_type = 'import'),
              'بيع كاش · من فارما فلاي | تصحيح تسليم الوردية · من فارما فلاي · تصحيح | تسوية النقل: الرصيد = رصيد فارما فلاي وقت النسخة',
              'باقي الحركات بوصفها وبيانها، والتسوية في الآخر');
select tst.eq((select business_day from ph.money_moves where doc_type = 'import' and doc_id = 10), '2018-03-02'::date, 'الحركة على يومها');
select tst.eq((select party || ' ' || (detail ->> 'diff') || ' ' || (detail ->> 'history') from ph.import_issues where kind = 'cash_reconciled'),
              'خزنة تجربة -10.00 95.00', 'الخزنة اللي التاريخ ماوصلهاش اتسوّت بالفرق');
select tst.eq((select a.legacy_id from ph.payment_methods m join ph.cash_accounts a on a.id = m.account_id where m.code = 'cash'), 'B1',
              'الكاش في البيع الجديد بيدخل درج فارما فلاي');

-- ---------------------------------------------------------------- قواعد البيع من فارما فلاي
select tst.eq((select s from rules_result), '{"contents": 1, "variable_price": 1, "allow_negative_stock": true}'::jsonb,
              'قواعد البيع: صنف «سعر متغيّر»، ومحتوى الكارت، والبيع بالسالب اتفتح لأن التاريخ فيه بيع من غير رصيد');
select tst.eq((select master_item_id || '>' || item_id || ' ' || qty_units from ph.item_contents), '3001>1259 1.00000000', 'محتوى الكارت «بالقرص»');

-- ---------------------------------------------------------------- قانون التكلفة (آخر شرا يوم البيع أو قبله)
select tst.eq((select s from law_result), '{"lines": 7, "points": 5, "with_law_cost": 5, "pass_through_lines": 0}'::jsonb,
              'قانون التكلفة: 5 نقط شرا، و5 من 7 سطور بيع ليهم شرا قبلهم');
select tst.eq((select string_agg(x.legacy_no || '=' || coalesce(lc.law_cost::text, '-'), ' ' order by x.legacy_no, l.item_id)
               from ph.sale_lines l join ph.sales x on x.id = l.sale_id left join ph.sale_line_costs lc on lc.sale_line_id = l.id),
              '1001=15.0000 1002=15.0000 1003=15.0000 1005=- 1006=20.0000 1008=85.0000 1008=-',
              'تكلفة كل سطر = آخر شرا قبل يومه (من غير البونص)، وبيعة الأوجمنتين قبل فاتورته مالهاش');
select tst.eq((select no_law_lines from ph.v_sales_daily where business_day = '2026-11-01'), 0::bigint,
              'كارت السحب مااتشراش أبدًا: مش محسوب «مالوش شرا قبله»');
select tst.eq((select net_cost || ' ' || gross_profit || ' / ' || net_cost_batch || ' ' || gross_profit_batch
               from ph.v_sales_daily where business_day = '2018-03-02'), '105.00 35.00 / 95.46 44.54',
              'ربح 2 مارس 2018 بالقانون (وتكلفة التشغيلة جنبه)');
select tst.eq((select no_law_lines from ph.v_sales_daily where business_day = '2021-05-09'), 1::bigint,
              'السطر اللي مالوش شرا قبله ظاهر في عدده');

-- ---------------------------------------------------------------- اللي النقل لقاه في التاريخ
select tst.eq((select string_agg(kind, ',' order by kind) from ph.import_issues),
              'balance_reconciled,cash_reconciled,credit_without_customer,duplicate_barcode,duplicate_phone,missing_numbers,over_limit,sold_expired,sold_without_stock,stock_reconciled',
              'كل نوع مشكلة اتلقط مرة');
select tst.eq((select item_id || ' ' || at::date from ph.import_issues where kind = 'sold_without_stock'), '1060 2021-05-09',
              'بيع اوجمنتين قبل ما فاتورته تتدخل');
select tst.eq((select item_id from ph.import_issues where kind = 'sold_expired'), 1259::bigint, 'بيع بنادول من تشغيلة منتهية');
select tst.eq((select party || ' ' || (detail ->> 'max_balance') from ph.import_issues where kind = 'over_limit'), 'الحاج سيد 800.00',
              'الحاج سيد وصل 800 والحد 500');
select tst.eq((select detail ->> 'missing' || ' ' || (detail -> 'first' ->> 0) || ' ' || (detail -> 'first' ->> 1) from ph.import_issues where kind = 'missing_numbers'),
              '3 1004 1010..1011', 'التذاكر الناقصة من كل أرقام فارما فلاي (ضاعت قبل الحفظ، مش اتمسحت)');
select tst.eq((select item_id || ' ' || (detail ->> 'diff_units') from ph.import_issues where kind = 'stock_reconciled'), '2001 2',
              'الفرق الحقيقي الوحيد: ترامادول 2 مالهمش تاريخ (الأوجمنتين اختلف في التشغيلة بس)');
select tst.eq((select party || ' ' || (detail ->> 'diff') from ph.import_issues where kind = 'balance_reconciled'), 'مدام هالة 15',
              'حساب مدام هالة اتسوّى 15');
select tst.eq((select ref from ph.import_issues where kind = 'credit_without_customer'), '1001', 'تذكرة 1001 اتدفع فيها أقل ومفيش عميل');

-- ---------------------------------------------------------------- العملاء والباركود
select tst.eq((select phone || ' + ' || array_to_string(other_phones, ',') from ph.customers where legacy_id = 'C1'),
              '201001234567 + 201223334444', 'أرقام الحاج سيد اتظبطت');
select tst.eq((select coalesce(phone, '-') || ' + ' || array_to_string(other_phones, ',') from ph.customers where legacy_id = 'C2'),
              '- + 201001234567', 'الرقم المكرر راح لأول عميل بس');
select tst.eq((select item_id from ph.item_barcodes where barcode = '101060'), 1060::bigint, 'ستيكر فارمافلاي (100000 + الرقم) شغال');
select tst.eq((select item_id from ph.item_barcodes where barcode = '6221234500001'), 1060::bigint, 'باركود الشركة');

-- ---------------------------------------------------------------- بعد النقل: البرنامج بيشتغل عادي
select tst.eq((select import_mode from ph.settings), false, 'وضع النقل اتقفل');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.post_sale('{"client_uuid":"33333333-0000-0000-0000-000000000001","lines":[{"item_id":1259,"packs":1}],
  "payments":[{"method":"cash","amount":95}]}') ->> 'no'), 'S-2026-000002', 'أول بيعة بعد النقل: رقمها بيكمّل، ومن تشغيلة سليمة بسعرها 95');
select tst.eq((select level || ' ' || packs from ph.v_expiring where batch_id = (select id from ph.batches where legacy_key = 'W2')),
              'expired 9', 'الـ 9 علب المنتهية (W2) ظاهرين، ومااتباعوش');
select tst.eq((select count(*) > 0 from ph.import_issues), true, 'المالك شايف مشاكل النقل');
select tst.fails($$select count(*) from stage.items$$, 'permission denied', 'stage مقفولة على البرنامج');
select tst.fails($$select ph.import_history()$$, 'permission denied', 'النقل مش متاح من البرنامج');
select tst.fails($$select ph.import_cash_history()$$, 'permission denied', 'ولا نقل الخزن');
select tst.fails($$select ph.import_sale_rules()$$, 'permission denied', 'ولا قواعد البيع');
select tst.fails($$select ph.import_card_extras()$$, 'permission denied', 'ولا خانات الكروت');
select tst.fails($$select ph.import_customer_discounts()$$, 'permission denied', 'ولا خصم العملاء');
select tst.fails($$select ph.import_cash_customers()$$, 'permission denied', 'ولا العملاء النقدي');
select tst.fails($$select ph.import_customer_subs()$$, 'permission denied', 'ولا العملاء التابعين');
select tst.fails($$select ph.import_installments()$$, 'permission denied', 'ولا الأقساط');
select tst.fails($$select ph.import_customer_coverage()$$, 'permission denied', 'ولا نسبة التحمل');
select tst.fails($$select ph.import_hd_customers()$$, 'permission denied', 'ولا عنوان عملاء التوصيل');
select tst.fails($$select ph.import_patient_customers()$$, 'permission denied', 'ولا عملاء المستشفى');
select tst.fails($$select ph.import_wholesale_customers()$$, 'permission denied', 'ولا عملاء الجملة');
select tst.fails($$select ph.import_item_wholesale()$$, 'permission denied', 'ولا خصم الجملة');
select tst.fails($$select ph.import_vat()$$, 'permission denied', 'ولا ضريبة القيمة المضافة');
select tst.fails($$select ph.import_purchase_extras()$$, 'permission denied', 'ولا رقم التشغيلة والمنشأة والخصم والتكاليف');
select tst.fails($$select ph.import_cash_extras()$$, 'permission denied', 'ولا ترتيب النقدية بعد النقل');
select tst.fails($$select ph.import_item_flags()$$, 'permission denied', 'ولا علامات النواقص');
select tst.fails($$select ph.import_item_card()$$, 'permission denied', 'ولا خانات كارت الصنف');
select tst.fails($$select ph.import_ticket_gaps()$$, 'permission denied', 'ولا فجوات التذاكر');
select tst.fails($$select ph.import_item_groups()$$, 'permission denied', 'ولا التصنيفات');
select tst.fails($$select ph.import_tools()$$, 'permission denied', 'ولا أدوات');
select tst.fails($$select ph.import_last_counted()$$, 'permission denied', 'ولا آخر جرد');
select tst.fails($$select ph.import_staff_cards()$$, 'permission denied', 'ولا الموظفين');
select tst.fails($$select ph.import_sale_pins()$$, 'permission denied', 'ولا ربط رقم التعريف');
select tst.fails($$select ph.import_reorder_dates()$$, 'permission denied', 'ولا «ناقص من»');
select tst.fails($$select ph.import_manufacture()$$, 'permission denied', 'ولا التصنيع');
-- قايمة «أدوات»: المفكرة الأحدث فوق، المهام المفتوحة بس، والدليل بأرقامه
select tst.eq((select string_agg(x ->> 'body', ' | ' order by n) from jsonb_array_elements(ph.note_list('shift')) with ordinality e (x, n)),
              'مذكرة أحدث | مذكرة تجربة', 'مفكرة الأحوال');
select tst.eq((select string_agg(concat_ws(':', x ->> 'body', coalesce(x ->> 'item', '-')), ' | ' order by n) from jsonb_array_elements(ph.task_list()) with ordinality e (x, n)),
              'Expiry logic error for [GONE]:- | Negative sales for [PANADOL]:1259', 'قائمة المهام: الصنف المعروف بس');
select tst.eq((select concat_ws(' / ', p ->> 'name', p #>> '{numbers,0,tel}', p #>> '{numbers,1,tel}') from jsonb_array_elements(ph.phone_list() -> 'people') p where p ->> 'no' = '1'),
              'عم تجربة / 01000000001 / 0400000002', 'دليل التليفونات');
begin;
select tst.eq(jsonb_array_length(ph.note_save('shift', null, 'جديدة') -> 'list'), 3, 'اضافة مذكرة');
select tst.fails($$select ph.note_save('shift', null, '  ')$$, 'اكتب المذكرة', 'المذكرة الفاضية لأ');
select tst.eq(jsonb_array_length(ph.note_delete((select (x ->> 'id')::bigint from jsonb_array_elements(ph.note_list('shift')) x where x ->> 'body' = 'جديدة'))), 2, 'ومسحها');
select tst.eq(ph.task_done_all((select max((x ->> 'id')::bigint) from jsonb_array_elements(ph.task_list()) x)), 2, '«انهاء الكل»');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.task_list()) x where not (x ->> 'done')::boolean), 0, 'مفيش مهام مفتوحة');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.task_list()) x where (x ->> 'done')::boolean), 2, 'واللي خلصت النهارده لسه ظاهرة تحت (زي فارما فلاي)');
select tst.eq((select concat_ws(' / ', p ->> 'no', p ->> 'name', jsonb_array_length(p -> 'numbers'), p #>> '{numbers,0,tel}')
               from ph.phone_save(null, 'اسم جديد', '[{"kind":null,"tel":" 0100 "},{"kind":null,"tel":""}]') r, jsonb_array_elements(r #> '{list,people}') p
               where p ->> 'id' = r ->> 'id'), '3 / اسم جديد / 1 / 0100', 'اسم جديد في الدليل، والسطر الفاضي مايتسجلش');
select tst.eq((select jsonb_array_length(ph.phone_delete((p ->> 'id')::integer) -> 'people') from jsonb_array_elements(ph.phone_list() -> 'people') p where p ->> 'no' = '2'), 2, 'وحذف اسم');
rollback;
select tst.eq((select string_agg(x ->> 'name', ',') from jsonb_array_elements(ph.cash_accounts_list()) x where x ->> 'name' = 'درج 1'), null, 'و«حسابات الأموال» مابتعرضهاش');
select tst.eq((select string_agg(x ->> 'no', ',' order by x ->> 'no') from jsonb_array_elements(ph.customer_unsettled((select id from ph.customers where legacy_id = 'C1')) -> 'rows') x),
              '1006,1007', '«تصفية مبيعات أجلة»: فواتير العميل اللي لسه (1002 اتحصلت في فارما فلاي)');
select tst.eq((select concat_ws(' / ', r #>> '{sales,rows,1,label}', r #>> '{sales,rows,1,value}', r #>> '{sales,rows,2,value}')
               from ph.report_pnl('{"from":"2022-01-10","to":"2022-01-10"}') r), 'توصيل طلبات / 800.00 / 0', 'المكسب والخسارة: تذكرة التوصيل في صفها زي فارما فلاي');
select tst.eq((select r #>> '{sales,rows,2,value}' from ph.report_pnl('{"from":"2018-03-03","to":"2018-03-03"}') r), '60.00', 'وتذكرة العميل «أجلة»');
-- «خيارات مورد»: غير المسدد (450 + 830 + 500) والمديونية (رصيده) ورصيد بالحساب (الفرق)
select tst.eq((select concat_ws(' / ', m ->> 'unsettled', m ->> 'balance', m ->> 'account') from (select ph.supplier_card(id) -> 'money' as m
               from ph.suppliers where legacy_id = 'V1') x), '1780.00 / 1670.00 / 110.00', 'مديونية المورد زي شاشة فارما فلاي');
select tst.eq((select description || ' ' || balance_after from ph.v_cash_moves where doc_type = 'import' and doc_id = 10),
              'بيع كاش · من فارما فلاي 70.00', 'حركة الخزنة المنقولة بتبان بوصفها');
select tst.eq((select b.balance from ph.v_cash_balances b join ph.cash_accounts a using (id) where a.legacy_id = 'B1'), 115.00,
              'البيعة الجديدة دخلت درج فارما فلاي (20 + 95)');
select tst.eq((select lc.law_cost from ph.sale_line_costs lc join ph.sale_lines l on l.id = lc.sale_line_id join ph.sales x on x.id = l.sale_id
               where x.no = 'S-2026-000002'), 23.3333, 'البيعة الجديدة خدت تكلفتها بالقانون وقت الترحيل (آخر شرا 70 ÷ 3)');
select tst.eq((select (ph.rep_sales_summary('2018-03-02', '2018-03-02') #>> '{cur,profit}') || ' ' ||
                      (ph.rep_sales_summary('2018-03-02', '2018-03-02', 'batch') #>> '{cur,profit}') || ' ' ||
                      (ph.rep_sales_summary('2018-03-02', '2018-03-02') ->> 'basis')), '35.00 44.54 law',
              'ملخص المبيعات على القانون، والاختيار التاني (تكلفة التشغيلة) لما يتطلب');
select tst.eq((select cost || '/' || (select cost from ph.rep_item_profit('2018-03-01', '2018-03-31', 10, 'batch') where item_id = 1259)
               from ph.rep_item_profit('2018-03-01', '2018-03-31', 10) where item_id = 1259), '105.00/95.46', 'ربح الصنف بالقانون والاختيار التاني');
select tst.eq((ph.rep_sales_summary('2021-05-01', '2021-05-31') #>> '{cur,no_law_lines}')::int, 1, 'والملخص بيقول كام سطر مالوش شرا قبله');
-- «حساب المكسب والخسارة» على التاريخ المنقول: المصروفات والمقبوضات بالبند، والسحب والتمويل بره الدخل، والمشتريات بوقت كتابتها
select tst.eq((select concat_ws(' / ', r #>> '{expenses,total}', r #>> '{revenues,total}', r #>> '{owner,in}', r #>> '{owner,out}', r #>> '{expenses,rows,0,name}')
               from ph.report_pnl('{"from":"2025-03-01","to":"2025-03-31"}') r), '200.00 / 40.00 / 1500.00 / 300.00 / كهربا تجربة',
              'المكسب والخسارة: مصروف 200 ومقبوضات 40، والتمويل والسحب في اللينك');
select tst.eq((select concat_ws(' / ', r #>> '{purchases,unpaid}', r #>> '{purchases,paid}') from ph.report_pnl('{"from":"2025-01-15","to":"2025-01-15"}') r),
              '830.00 / 0', 'المشتريات بوقت كتابتها: الفاتورة غير المسددة يومها');
select tst.eq((select (r ->> 'income')::numeric = (r #>> '{sales,total,net}')::numeric - (r #>> '{purchases,total}')::numeric + (r #>> '{stock,diff}')::numeric
                      - (r #>> '{expenses,total}')::numeric + (r #>> '{revenues,total}')::numeric
               from ph.report_pnl('{"from":"2018-01-01","to":"2026-12-31"}') r), true, 'الدخل = صافي المبيعات − المشتريات + فرق المخزون − المصروفات + الإيرادات');
-- تسليم الدرج بعد النقل: فيه 115 (20 + البيعة الجديدة 95)، اتعد 110 ← الخزنة اللي بتستلم +110 والدرج صفر
-- (جوه transaction بترجع، عشان compare-checks.sql بتقارن أرصدة الخزن بعد البيعة بس)
begin;
select tst.eq((select concat_ws(' / ', r ->> 'expected', r ->> 'diff', r ->> 'safe') from ph.cash_handover('{"counted":110,"client_uuid":"44444444-0000-0000-0000-000000000001"}') r),
              '115.00 / -5.00 / خزنة تجربة', 'التسليم: المتوقع 115 والعجز 5');
select tst.eq((select string_agg(a.legacy_id || '=' || b.balance, ' ' order by a.legacy_id) from ph.v_cash_balances b join ph.cash_accounts a using (id) where a.legacy_id is not null),
              'B1=0.00 B2=195.00', 'الدرج رجع صفر والخزنة استلمت 110');
select tst.eq((select concat_ws(' / ', r #>> '{rows,0,open}', r #>> '{rows,0,expected}', r #>> '{rows,1,counted}', r #>> '{rows,2,no}') from ph.shift_list('{}') r),
              'true / 0.00 / 110.00 / 7', 'المتابعة: الوردية الجديدة شغالة، واللي اتسلمت، وبعدها ورديات فارما فلاي');
rollback;
select tst.fails($$select ph.rep_sales_summary(current_date, current_date, 'card')$$, 'أساس التكلفة', 'أساس تكلفة مش معروف: مرفوض');
-- «حساب معدل استهلاك صنف»: بيعة النهارده (علبة = 3) في «الشهر ده»، والتكلفة من آخر شرا (70)
select tst.eq((select concat_ws(' / ', r ->> 'units', r #>> '{months,0}', r #>> '{months,1}', r ->> 'cost', r ->> 'cost_basis', r ->> 'discount', r ->> 'extra', r ->> 'tax', r ->> 'supplier')
               from ph.item_consumption(1259) r), '114.00 / 3.00 / 0 / 70.00 / law / 25.00 / 2.00 / 0.50 / مخزن AMG', 'الاستهلاك: الموجود والشهور والتكلفة وخصم الكارت');
select tst.eq((select concat_ws(' / ', r ->> 'cost', r ->> 'cost_basis') from ph.item_consumption(2001) r), '50.00 / card', 'من غير فاتورة شرا: من الكارت وبيقول');
select tst.fails($$select ph.item_consumption(999999)$$, 'مفيش صنف', 'كود مش موجود');
-- «بيانات المخازن» و«تقرير قيمة المخزون»
select tst.eq((select string_agg(concat_ws(':', x ->> 'name', x ->> 'default', x ->> 'expired'), ' | ' order by x ->> 'name' desc) from jsonb_array_elements(ph.store_list()) x),
              'مخزن انتظار ابن سينا:false:false | المخزن الرئيسي:true:false', 'المخازن والافتراضى');
select tst.eq((select concat_ws(' / ', x ->> 'items', x ->> 'sales', x ->> 'cost') from jsonb_array_elements(ph.store_value()) x where x ->> 'name' = 'مخزن انتظار ابن سينا'),
              '1 / 190.00 / 140.00', 'قيمة مخزن الانتظار: بيع وتكلفة آخر شرا');
-- التعديلات (وبترجع عشان المقارنة اللي بعد كده)
begin;
select tst.fails(format('select ph.cat_active(''sub'', %s, false)', (select id from ph.categories where no = 7)), 'فيه 1 صنف', 'فئة تحتها أصناف ماتتحذفش');
select tst.eq((select concat_ws(' / ', r ->> 'moved', (select count(*) from jsonb_array_elements(r -> 'list') x where (x ->> 'items')::int > 0))
               from ph.cat_move((select id from ph.categories where no = 7), (select id from ph.categories where no = 5)) r), '1 / 1', 'تحويل أصناف الفئة');
select tst.eq((select string_agg(concat_ws(':', x ->> 'no', x ->> 'active'), ' ' order by (x ->> 'no')::int)
               from jsonb_array_elements(ph.cat_active('sub', (select id from ph.categories where no = 7), false)) x), '5:true 7:false 9:true', 'وبعدها تتحذف');
select tst.eq((select concat_ws(' / ', x ->> 'no', x ->> 'name', x ->> 'items') from jsonb_array_elements(ph.cat_save('sub', null, 'فئة جديدة') -> 'list') x where x ->> 'name' = 'فئة جديدة'),
              '10 / فئة جديدة / 0', 'الفئة الجديدة بالرقم اللي بعده');
select tst.fails($$select ph.cat_save('sub', null, 'antibiotic')$$, 'متسجل قبل كده', 'اسم متكرر');
select tst.fails(format('select ph.cat_active(''main'', %s, false)', (select id from ph.main_categories where no = 1)), 'مايتحذفش', '«غير مخصص» مايتحذفش');
select tst.eq((select string_agg(concat_ws(':', x ->> 'code', x ->> 'price', x ->> 'units', x ->> 'sales', x ->> 'cost'), ' ' order by x ->> 'code')
               from jsonb_array_elements(ph.cat_items((select id from ph.categories where no = 5))) x where x ->> 'code' = '1259'),
              '1259:95.00:114.00:3610.00:2660.00', '«اصناف هذه الفئة» بالرصيد وقيمته');
select tst.fails(format('select ph.store_delete(%s)', (select id from ph.locations where is_default_sale)), 'الافتراضى', 'الافتراضى مايتحذفش');
select tst.fails(format('select ph.store_delete(%s)', (select id from ph.locations where legacy_id = 'S2')), 'عليه حركة', 'مخزن عليه حركة مايتحذفش');
select tst.eq((select count(*) from jsonb_array_elements(ph.store_delete((ph.store_save(null, 'مخزن تجربة') ->> 'id')::integer))), 2::bigint, 'مخزن جديد من غير حركة بيتحذف');
select tst.eq((select concat_ws(':', x ->> 'expired', x ->> 'default') from jsonb_array_elements(ph.store_expired((select id from ph.locations where legacy_id = 'S2'), true)) x
               where x ->> 'name' = 'مخزن انتظار ابن سينا'), 'true:false', 'منتهى الصلاحية');
select tst.fails(format('select ph.store_default(%s)', (select id from ph.locations where legacy_id = 'S2')), 'مايبقاش افتراضى', 'ومايبقاش افتراضى');
rollback;
reset role;
select tst.fails($$select ph.import_cash_history()$$, 'فيه حركات', 'تاريخ الخزن مايتنقلش مرتين');
select tst.fails($$select ph.import_cost_points()$$, 'اتنقلت قبل كده', 'وتكلفة آخر شرا كمان');
select tst.fails($$select ph.import_sale_rules()$$, 'اتنقلت قبل كده', 'وقواعد البيع كمان');
select tst.fails($$select ph.import_card_extras()$$, 'اتنقلت قبل كده', 'وخانات الكروت كمان');
select tst.fails($$update ph.sales set total = 1 where legacy_no = '1006'$$, 'اترحّل', 'فواتير فارمافلاي المنقولة مابتتعدلش');
select tst.fails($$select ph.import_history()$$, 'فيها داتا', 'النقل مايتعملش مرتين على نفس القاعدة');
select tst.eq((select string_agg(check_name, '، ') from ph.health_check() where not ok), null, 'الفحص الذاتي سليم بعد النقل والبيع');

-- كارت كان بيتشرى بفاتورة قبل ما يبقى له مكونات: التكلفة بتتنقل الأول (import_cost_points) والمكونات بعدها (import_sale_rules)، وتكلفته بتروح على مكوناته مرة واحدة
begin;
delete from ph.item_cost_points;
truncate ph.sale_line_costs, ph.group_sale_lines, ph.item_contents;
insert into stage.cost_points (item_code, day, seq, pack_cost) values (3001, '2018-01-01', 0, 4);
insert into ph.sales (no, branch_id, location_id, at, business_day, status, subtotal, total, paid, client_uuid, source, posted_at)
select 'T-GRPI', s.branch_id, s.location_id, s.at, s.business_day, 'draft', 5, 5, 5, '22222222-0000-0000-0000-00000000f6b1', 'pharmafly', now() from ph.sales s where s.legacy_no = '1006';
insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost)
select s.id, x.item, (select min(b.id) from ph.batches b where b.item_id = x.item), 1, x.v, x.v, 4 from ph.sales s cross join (values (1, 3001, 5), (2, 1259, 0)) x(ord, item, v) where s.no = 'T-GRPI' order by x.ord;
update ph.sales set status = 'posted' where no = 'T-GRPI';
select ph.import_cost_points();
select tst.eq((select string_agg(l.item_id || ':' || c.law_cost, ' ' order by l.id) from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.sale_line_costs c on c.sale_line_id = l.id where s.no = 'T-GRPI'),
  '3001:4.0000 1259:20.0000', 'قبل المكونات: الكارت بتكلفة شراه');
select ph.import_sale_rules();
select tst.eq((select string_agg(l.item_id || ':' || c.law_cost, ' ' order by l.id) from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.sale_line_costs c on c.sale_line_id = l.id where s.no = 'T-GRPI'),
  '3001:0.0000 1259:20.0000', 'وبعدها: على مكوّنه بس');
select tst.eq((select string_agg(c.law_cost::text, ' ') from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.sale_line_costs c on c.sale_line_id = l.id where s.legacy_no = '1008' and l.item_id = 3001),
  '4.0000', 'والبيعة اللي نزل فيها الكارت من غير مكوّن فضلت على تكلفة شراه');
-- والكارت متعلّم «صنف خدمة» في فارما فلاي: التذكرة القديمة على مكوّنها زي ما هي، والبيع الجديد مابينقصش العلبة
truncate ph.group_sale_lines, ph.item_contents;
update stage.item_contents set service = true where master_code = 3001;
select ph.import_sale_rules();
select tst.eq((select count(*) from ph.item_contents), 0::bigint, 'كارت الخدمة مالوش مكونات في البيع الجديد');
select tst.eq((select count(*) from ph.group_sale_lines g join ph.sale_lines l on l.id = g.sale_line_id join ph.sales s on s.id = l.sale_id where s.no = 'T-GRPI'), 1::bigint, 'والتذكرة القديمة اللي نزل فيها مكوّنه متعلّمة');
rollback;
