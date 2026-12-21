-- اختبار يوم شغل كامل على داتا تجريبية: شرا ← بيع ← آجل ← تحصيل ← مرتجع ← وردية ← مرتجع للمورد ← تحويل ← جرد
-- ← صلاحية ← نواقص ← عروض ← تقارير ← صلاحيات ← الموقع ← حماية الدفاتر. أي نتيجة غلط بتوقف التشغيل.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

\ir helpers.sql

-- ---------------------------------------------------------------- داتا أساسية (كـ superuser)
insert into ph.settings (pharmacy_name) values ('صيدلية عسكر');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into auth.users (id, username, password_hash, kind) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner', '-', 'person'), ('00000000-0000-0000-0000-0000000000c1', 'cashier', '-', 'person'),
  ('00000000-0000-0000-0000-0000000000b1', 'pharmacist', '-', 'person'), ('00000000-0000-0000-0000-0000000000d1', 'stranger', '-', 'person'),
  ('00000000-0000-0000-0000-0000000000e1', 'bot', null, 'bot');
insert into ph.staff (user_id, branch_id, name, role, can_override_limit) values
  ('00000000-0000-0000-0000-0000000000a1', 1, 'المالك', 'owner', true),
  ('00000000-0000-0000-0000-0000000000c1', 1, 'كاشير', 'cashier', false),
  ('00000000-0000-0000-0000-0000000000b1', 1, 'صيدلي', 'pharmacist', false);
insert into ph.suppliers (code, name, kind) values ('AMG', 'مخزن AMG', 'warehouse'), ('IBNSINA', 'ابن سينا', 'company');
insert into ph.locations (branch_id, name, kind, is_default_sale) values (1, 'الرئيسي', 'main', true);
insert into ph.locations (branch_id, name, kind, supplier_id, counts_as_stock) values (1, 'انتظار ابن سينا', 'waiting', 10001, false);
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'درج 1', 'drawer'), (1, 'الخزنة', 'safe'), (1, 'فيزا', 'bank'), (1, 'محفظة', 'wallet');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('card', 'فيزا', 3), ('wallet', 'محفظة', 4), ('credit', 'آجل', null);
insert into ph.categories (code, name_ar) values ('pain_fever', 'مسكنات');
insert into ph.items (id, name_en, name_ar, pack_parts, public_price, category_id) values (1259, 'PANADOL EXTRA 24 TAB', 'بنادول اكسترا', 3, 90, 1);
insert into ph.items (id, name_en, pack_parts, public_price, is_controlled, sell_by_unit) values (2001, 'TRAMADOL 50MG 10 CAP', 1, 50, true, false);
insert into ph.items (name_en, pack_parts, public_price) values ('NEW ITEM SYRUP', 1, 40);
insert into ph.item_barcodes values ('6221234567890', 1259);
insert into ph.customers (name, phone, credit_limit) values ('الحاج سيد', '201000000001', 100);
insert into ph.expense_categories (name) values ('كهربا');
select tst.eq((select id from ph.items where name_en = 'NEW ITEM SYRUP'), 1000000::bigint, 'الصنف الجديد بياخد رقم من مليون (القديم برقم فارمافلاي)');

set role authenticated;

-- ---------------------------------------------------------------- الشرا (المالك)
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id) values (10000, 'A-77', 1);
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry) values
  (1, 1259, 10, 1, 95, 750, current_date + 400),
  (1, 1259, 2, 0, 80, 120, current_date + 60),       -- تشغيلة قديمة بسعرها القديم
  (1, 2001, 5, 0, 50, 200, current_date + 300);
select tst.eq(ph.post_purchase_invoice(1) like 'PI-%-000001', true, 'ترحيل فاتورة الشرا ورقمها');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 1259), 39.00, 'الرصيد: (10+1+2) علبة × 3 = 39 شريط');
select tst.eq((select public_price from ph.items where id = 1259), 95.00, 'السعر الرسمي زاد لـ 95 (التشغيلة القديمة فضلت 80)');
select tst.eq((select count(*) from ph.price_changes where item_id = 1259 and source = 'purchase'), 1::bigint, 'تغيير السعر اتسجل');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = 10000), 1070.00, 'علينا للمورد 750 + 120 + 200');
select tst.eq((select real_discount from ph.purchase_invoice_lines where id = 1), 0.2823, 'الخصم الفعلي بعد البونص 28.23%');
select tst.fails($$update ph.purchase_invoices set supplier_doc_no = 'X' where id = 1$$, 'اترحّل', 'الفاتورة المرحّلة مابتتعدلش');
select tst.fails($$insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, public_price, cost_total) values (1, 1259, 1, 95, 70)$$,
                     'مرحّل', 'مفيش سطر يتضاف لفاتورة مرحّلة');
-- نفس رقم فاتورة المورد مسموح في الجدول زي فارما فلاي (2026-12-17، 202612170300): الحفظ (ph.save_purchase) بيرفضه إلا بعد
-- «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم. التجربة جوه بلوك بيرجع في الآخر
select tst.fails($q$do $d$ begin insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id) values (10000, 'A-77', 1);
                     raise exception 'اتحفظت بنفس الرقم'; end $d$$q$,
                     'اتحفظت بنفس الرقم', 'نفس رقم فاتورة المورد بيتحفظ في الجدول (القرار في شاشة الحفظ)');
select tst.fails($$insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id) values (1259, 1, 1, 5, 'purchase', 1)$$,
                     'permission denied', 'حتى المالك مايكتبش في دفتر المخزون مباشرة');

-- ---------------------------------------------------------------- البيع (الكاشير)
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.open_shift(1::smallint, 200)$$, 'permission denied', 'فتح الوردية القديم مقفول (202612211100): «تسليم الوردية» مكانه');
reset role;
select tst.eq(ph.open_shift(1::smallint, 200), 1::bigint, 'الكاشير فتح وردية');
set role authenticated;
select tst.eq((ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000001","shift_id":1,
  "lines":[{"item_id":1259,"packs":1,"units":1}],"payments":[{"method":"cash","amount":126.65}]}') ->> 'total')::numeric,
  126.65, 'بيع علبة + شريط من التشغيلة الأقرب صلاحية بسعر الصنف الواحد: 95 + 95÷3 مقرّب لأقرب 5 قروش (31.65) زي فارما فلاي');
select tst.eq((select qty_units from ph.stock_balances where batch_id = 2), 2.00, 'التشغيلة القديمة فضل فيها 2 شريط');
-- قانون التكلفة: ترحيل الشرا سجّل تكلفة الوحدة من كل سطر (750 ÷ 10 ÷ 3 و 120 ÷ 2 ÷ 3، من غير البونص)، والبيعة خدت آخر سطر
select tst.eq((select string_agg(unit_cost::text, ',' order by id) from ph.item_cost_points where item_id = 1259), '25.0000,20.0000',
              'ترحيل الشرا سجّل تكلفة كل سطر لقانون التكلفة');
select tst.eq((select lc.law_cost from ph.sale_line_costs lc join ph.sale_lines l on l.id = lc.sale_line_id order by l.id limit 1), 20.0000,
              'والبيعة خدت تكلفتها بالقانون وقت الترحيل');
select tst.eq((ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000001","shift_id":1,
  "lines":[{"item_id":1259,"packs":1,"units":1}],"payments":[{"method":"cash","amount":126.65}]}') ->> 'repeat')::boolean,
  true, 'نفس الفاتورة اتبعتت تاني (النت قطع): ماتسجلتش مرتين');
select tst.eq((select qty_units from ph.stock_balances where batch_id = 2), 2.00, 'والرصيد ماتغيرش');
select tst.eq((ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000002","shift_id":1,
  "lines":[{"item_id":1259,"packs":1}],"payments":[{"method":"card","amount":95}]}') ->> 'total')::numeric,
  95.00, 'علبة من تشغيلتين بسعر الصنف الواحد 95 (فارما فلاي مابيسعّرش كل تشغيلة لوحدها)');
select tst.eq((select count(*) from ph.sale_lines where sale_id = 2), 2::bigint, 'الفاتورة فيها سطر لكل تشغيلة');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000003","lines":[{"item_id":1259,"packs":100}],"payments":[]}')$$,
                     'الرصيد مايكفيش', 'مفيش بيع أكتر من الرصيد');
select tst.eq((select count(*) from ph.sales where client_uuid = '11111111-0000-0000-0000-000000000003'), 0::bigint, 'والفاتورة اللي فشلت ماتسجلش منها حاجة');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000004","lines":[{"item_id":2001,"packs":1}],"payments":[{"method":"cash","amount":50}]}')$$,
                     'صنف جدول', 'صنف جدول من غير روشتة مايتباعش');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000005","rx":{"patient":"م","doctor":"د"},"lines":[{"item_id":2001,"units":1}],"payments":[]}')$$,
                     'مابيتباعش', 'صنف مابيتباعش بالوحدة');
select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000006","shift_id":1,"rx":{"patient":"مريض","doctor":"د. علي","no":"55"},
  "lines":[{"item_id":2001,"packs":1}],"payments":[{"method":"cash","amount":50}]}');
select tst.eq((select count(*) from ph.controlled_register), 0::bigint, 'الكاشير مايشوفش سجل الجدول');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select patient from ph.controlled_register), 'مريض', 'صنف الجدول اتسجل في السجل لوحده (الصيدلي شايفه)');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');

-- ---------------------------------------------------------------- الآجل وحد العميل
select tst.eq((ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000007","customer_id":100000,
  "lines":[{"item_id":1259,"packs":1}],"payments":[]}') ->> 'on_credit')::numeric, 95.00, 'بيع آجل 95 والحد 100');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000008","customer_id":100000,"lines":[{"item_id":1259,"units":1}],"payments":[]}')$$,
                     'هيعدّي حده', 'الآجل فوق الحد مايعدّيش');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000008","customer_id":100000,"override_limit":true,"lines":[{"item_id":1259,"units":1}],"payments":[]}')$$,
                     'هيعدّي حده', 'والكاشير مايقدرش يتخطى الحد');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000009","lines":[{"item_id":1259,"units":1}],"payments":[{"method":"cash","amount":10}]}')$$,
                     'ومفيش عميل', 'فاضل فلوس من غير عميل = مايتسجلش');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000009","lines":[{"item_id":1259,"units":1}],"payments":[{"method":"cash","amount":500}]}')$$,
                     'أكتر من الإجمالي', 'المدفوع مايزيدش عن الإجمالي');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000008","customer_id":100000,"override_limit":true,
  "lines":[{"item_id":1259,"units":1}],"payments":[]}');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = 100000), 126.65, 'المالك عدّى الحد بصلاحيته: عليه 126.65');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select ph.post_payment('{"kind":"from_customer","party_id":100000,"amount":50,"shift_id":1}');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = 100000), 76.65, 'العميل دفع 50 في الدرج');
select tst.fails($$select ph.post_payment('{"kind":"to_supplier","party_id":10000,"amount":10,"account_id":1}')$$,
                     'مش مسموح', 'الكاشير مايدفعش لمورد');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-000000000001","sale_id":1,"lines":[{"sale_line_id":1,"qty_units":1}]}')$$,
                     'مش مسموح', 'الكاشير مايعملش مرتجع');

-- ---------------------------------------------------------------- مرتجع البيع (الصيدلي) وقفل الوردية
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-000000000001","sale_id":1,"shift_id":1,
  "lines":[{"sale_line_id":1,"qty_units":1}]}') ->> 'total')::numeric, 31.66, 'مرتجع شريط بسعر البيع (126.65 ÷ 4)');
select tst.eq((select qty_units from ph.stock_balances where batch_id = 2), 1.00, 'الشريط رجع لنفس التشغيلة');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-000000000002","sale_id":1,"lines":[{"sale_line_id":1,"qty_units":4}]}')$$,
                     'مايتنفعش', 'مايرجعش أكتر من اللي اتباع');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- المفروض في الدرج = 200 + 126.65 + 50 (جدول) + 50 (تحصيل) − 31.66 (مرتجع) = 394.99
select tst.fails($$select ph.close_shift(1, 0)$$, 'permission denied', 'وقفلها القديم كمان: كان بيكتب فرق في الدرج');
reset role;
select tst.eq((ph.close_shift(1, 393.99) ->> 'expected')::numeric, 394.99, 'قفل الوردية: المفروض 394.99');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select balance from ph.v_cash_balances where id = 1), 193.99, 'الدرج = حركات اليوم − 1 جنيه عجز');

-- ---------------------------------------------------------------- المورد: سداد ومرتجع ومصروف (المالك)
select ph.post_payment('{"kind":"to_supplier","party_id":10000,"amount":500,"account_id":2,"receipt_no":"R-9"}');
insert into ph.purchase_returns (supplier_id, location_id, reason) values (10000, 1, 'damaged');
insert into ph.purchase_return_lines (return_id, batch_id, qty_units) values (1, 3, 1);
select ph.post_purchase_return(1);
select tst.eq((select balance from ph.v_supplier_balances where id = 10000), 530.00, 'المورد: 1070 − 500 سداد − 40 مرتجع');
select ph.post_expense('{"category_id":1,"amount":300,"account_id":2,"note":"كهربا نوفمبر"}');
select tst.eq((select balance from ph.v_cash_balances where id = 2), -800.00, 'الخزنة: سداد 500 + كهربا 300');

-- ---------------------------------------------------------------- تحويل لمخزن الانتظار وجرد
insert into ph.transfers (from_location, to_location) values (1, 2);
insert into ph.transfer_lines values (1, 1259, 3);
select ph.post_transfer(1);
select tst.eq((select units from ph.v_onhand where item_id = 1259), 26.00, 'مخزن الانتظار مابيتحسبش في الرصيد');
insert into ph.stock_counts (location_id, scope) values (1, 'رف المسكنات');
insert into ph.stock_count_lines (count_id, item_id, batch_id, counted_units)
  select 1, 1259, 1, qty_units - 1 from ph.stock_balances where batch_id = 1 and location_id = 1;
select ph.post_stock_count(1);
select tst.eq((select qty_units from ph.stock_moves where doc_type = 'count'), -1.00, 'الجرد سجّل عجز شريط');
select tst.eq((select balance_after from ph.v_item_card where item_id = 1259 order by at desc, doc_id desc limit 1),
                  (select sum(qty_units) from ph.stock_balances where item_id = 1259), 'كارت الصنف = الرصيد');

-- ---------------------------------------------------------------- الصلاحية والمنتهي
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 1000000, 'packs', 2, 'expiry', current_date - 5, 'unit_cost', 30),
  jsonb_build_object('item_id', 1000000, 'packs', 1, 'expiry', current_date + 10, 'unit_cost', 30)));
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000010","lines":[{"item_id":1000000,"packs":2}],"payments":[]}')$$,
                     'الرصيد مايكفيش', 'المنتهي مايتباعش');
select tst.eq((select string_agg(level, ',' order by expiry) from ph.v_expiring where item_id = 1000000), 'expired,red', 'الصلاحية: منتهي + أحمر');
select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000011","lines":[{"item_id":1000000,"packs":1}],"payments":[{"method":"cash","amount":40}]}');

-- ---------------------------------------------------------------- النواقص (من غير ملف ولا لاب)
insert into ph.item_stock_rules (item_id, min_units) values (1000000, 5);
select tst.eq((select order_packs from ph.v_shortages where item_id = 1000000), 1::numeric, 'ناقص لوحده: الرصيد الصالح 0 والحد 5');
select tst.eq((select count(*) from ph.v_shortages where item_id = 1259), 0::bigint, 'البنادول مش ناقص');
insert into ph.shortage_marks (item_id, order_packs) values (1000000, 6);
select tst.eq((select order_packs from ph.v_shortages where item_id = 1000000), 6::numeric, 'الكمية اللي المالك كتبها بتكسب');
insert into ph.purchase_orders (supplier_id, status, sent_at) values (10000, 'sent', now());
insert into ph.purchase_order_lines (order_id, item_id, packs) values (1, 1000000, 6);
select tst.eq((select ordered_today_from from ph.v_shortages where item_id = 1000000), 'مخزن AMG', '«اتطلب النهارده من …»');
update ph.shortage_marks set deferred_until = current_date + 3 where item_id = 1000000;
select tst.eq((select count(*) from ph.v_shortages where item_id = 1000000), 0::bigint, 'المؤجّل مابيظهرش');

-- ---------------------------------------------------------------- عروض الموردين وأحسن خصم
insert into ph.supplier_offers (supplier_id, item_id, source, discount_pct, raw_text) values
  (10000, 1259, 'whatsapp', 28, 'بنادول اكسترا خصم 28'), (10001, 1259, 'list', 25, 'PANADOL EXTRA');
select tst.eq((select best_pct || '/' || second_pct || '/' || gap_pct from ph.v_best_offer where item_id = 1259),
                  '28.00/25.00/3.00', 'أحسن خصم: AMG 28 وبعده ابن سينا 25');

-- ---------------------------------------------------------------- التقارير
select tst.eq((select net_sales from ph.v_sales_daily where business_day = ph.business_day()),
                  (select sum(total) from ph.sales) - (select sum(total) from ph.sale_returns), 'البيع الصافي = البيع − المرتجع');
select tst.eq((select gross_profit > 0 and gross_profit = net_sales - net_cost from ph.v_sales_daily where business_day = ph.business_day()),
                  true, 'الربح = الصافي − التكلفة');
select tst.eq((select balance || '/' || over_limit from ph.v_customer_dues), '76.65/false', 'العملاء اللي عليهم فلوس');
update ph.customers set credit_limit = 50 where id = 100000;
select tst.eq((select over_limit from ph.v_customer_dues), true, 'لما الحد قل بقى «عدّى الحد»');
select tst.eq((select count(*) from ph.audit_log where table_name = 'customers'), 1::bigint, 'تغيير حد العميل اتسجل');
select tst.eq((select string_agg(no, ',' order by id) from ph.sales),
                  (select string_agg(n, ',') from (select 'S-' || extract(year from ph.business_day()) || '-' || lpad(g::text, 6, '0') n
                                                   from generate_series(1, 6) g) x), 'أرقام الفواتير مسلسلة من غير فراغات');

-- ---------------------------------------------------------------- الصلاحيات
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select count(*) from ph.purchase_invoices), 0::bigint, 'الكاشير مايشوفش فواتير الشرا');
select tst.eq((select count(*) from ph.money_moves), 0::bigint, 'ولا حركة الخزن');
select tst.eq((select count(*) from ph.party_balances where party_type = 'supplier'), 0::bigint, 'ولا حسابات الموردين');
select tst.eq((select count(*) from ph.items), 3::bigint, 'بس بيشوف الأصناف');
select tst.eq((select id from ph.find_items('6221234567890')), 1259::bigint, 'البحث بالباركود');
select tst.eq((select id from ph.find_items('panadol') limit 1), 1259::bigint, 'البحث بجزء من الاسم');
update ph.items set public_price = 1 where id = 1259;
select tst.eq((select public_price from ph.items where id = 1259), 95.00, 'الكاشير مايغيّرش سعر (التعديل مابيلمسش ولا صف)');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.post_expense('{"category_id":1,"amount":5,"account_id":2}')$$, 'مش مسموح', 'الصيدلي مايسجلش مصروف');
select tst.as_user('00000000-0000-0000-0000-0000000000d1');
select tst.eq((select count(*) from ph.items), 0::bigint, 'حساب مش موظف مابيشوفش حاجة');
select tst.fails($$select ph.post_sale('{"client_uuid":"11111111-0000-0000-0000-000000000099","lines":[{"item_id":1259,"units":1}]}')$$,
                     'مش مسموح', 'ومايبيعش');

-- ---------------------------------------------------------------- البوت (يوزر من نوع bot)
reset role;
insert into ph.staff (user_id, branch_id, name, role) values ('00000000-0000-0000-0000-0000000000e1', 1, 'بوت النواقص', 'bot');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000e1');
select tst.eq((select count(*) > 0 from ph.v_stock), true, 'البوت شايف الرصيد');
select tst.eq((select best_pct from ph.v_best_offer where item_id = 1259), 28.00, 'والنواقص وأحسن خصم');
select tst.eq((select count(*) from ph.v_shortages) >= 0, true, 'النواقص بتشتغل للبوت من غير جداول البيع');
insert into ph.supplier_offers (supplier_id, item_id, source, discount_pct, raw_text) values (10001, 1259, 'whatsapp', 30, 'بنادول 30');
select tst.eq((select best_supplier_id || '/' || best_pct from ph.v_best_offer where item_id = 1259), '10001/30.00', 'البوت كتب عرض من الواتس واتحسب');
insert into ph.purchase_orders (supplier_id, status, sent_at) values (10001, 'sent', now());
select tst.eq((select count(*) from ph.purchase_orders where supplier_id = 10001), 1::bigint, 'وعلّم «اتطلب»');
select tst.eq((select count(*) from ph.customers) + (select count(*) from ph.sales) + (select count(*) from ph.money_moves)
              + (select count(*) from ph.purchase_invoices) + (select count(*) from ph.party_balances), 0::bigint,
              'البوت مايشوفش عملاء ولا فواتير ولا فلوس');
select tst.fails($$select ph.post_sale('{"client_uuid":"44444444-0000-0000-0000-000000000001","lines":[{"item_id":1259,"units":1}]}')$$,
                 'مش مسموح', 'البوت مايبيعش');
select tst.fails($$select ph.issue_bot_token('bot')$$, 'مش مسموح', 'البوت مايطلّعش مفاتيح');

-- ---------------------------------------------------------------- الموقع (من غير تسجيل دخول)
reset role;
set role anon;
select tst.fails($$select * from ph.store_catalog('PANADOL')$$, 'permission denied', 'الموقع على سيرفر تاني: الدفتر مقفول من غير دخول (202612211100)');
reset role;
select tst.eq((select available from ph.store_catalog('PANADOL')), true, 'الموقع: البنادول متاح (من غير ما يبان الرصيد)');
select tst.eq((select count(*) from ph.store_catalog('TRAMADOL')), 0::bigint, 'صنف الجدول مش على الموقع');
set role anon;
select tst.fails($$select count(*) from ph.items$$, 'permission denied', 'الموقع مايقراش جدول الأصناف');
reset role;
select ph.store_place_order('{"name":"عميل الموقع","phone":"01000000002","address":"شارع النيل 5","items":[{"id":1259,"qty":2,"price":1}]}');
reset role;
select tst.eq((select total from ph.online_orders), 190.00, 'سعر الطلب من القاعدة مش من المتصفح');

-- ---------------------------------------------------------------- فاتورة المورد زي فارما فلاي: اللي على الفاتورة كلها (header_adjust)
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id, header_adjust) values (10001, 'IS-500', 1, -15);
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, public_price, cost_total, expiry)
  values ((select id from ph.purchase_invoices where supplier_doc_no = 'IS-500'), 1259, 2, 95, 150, current_date + 300);
select ph.post_purchase_invoice((select id from ph.purchase_invoices where supplier_doc_no = 'IS-500'));
select tst.eq((select total from ph.purchase_invoices where supplier_doc_no = 'IS-500'), 135.00, 'خصم 15 على الفاتورة كلها: الإجمالي 150 − 15');
select tst.eq((select unit_cost from ph.batches b join ph.purchase_invoice_lines l on l.batch_id = b.id
               join ph.purchase_invoices i on i.id = l.invoice_id where i.supplier_doc_no = 'IS-500'), 25.0000,
              'وتكلفة السطر زي ما هي (150 ÷ 6 شرايط)');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id, header_adjust) values (10001, 'IS-501', 1, 300);
select ph.post_purchase_invoice((select id from ph.purchase_invoices where supplier_doc_no = 'IS-501'));
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = 10001), 435.00,
              'فاتورة قيمة من غير أصناف (300) اترحّلت: ابن سينا 135 + 300');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id) values (10001, 'IS-502', 1);
select tst.fails($$select ph.post_purchase_invoice((select id from ph.purchase_invoices where supplier_doc_no = 'IS-502'))$$,
                 'فاضية', 'فاتورة من غير سطور ولا قيمة مابتترحّلش');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id, header_adjust) values (10001, 'IS-503', 1, -200);
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, public_price, cost_total, expiry)
  values ((select id from ph.purchase_invoices where supplier_doc_no = 'IS-503'), 1259, 1, 95, 75, current_date + 300);
select tst.fails($$select ph.post_purchase_invoice((select id from ph.purchase_invoices where supplier_doc_no = 'IS-503'))$$,
                 'بالسالب', 'خصم أكبر من الفاتورة مايترحّلش');
insert into ph.purchase_returns (supplier_id, location_id, reason, header_adjust) values (10001, 1, 'other', -5);
insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
  values ((select max(id) from ph.purchase_returns),
          (select l.batch_id from ph.purchase_invoice_lines l join ph.purchase_invoices i on i.id = l.invoice_id where i.supplier_doc_no = 'IS-500'),
          3, 75);
select ph.post_purchase_return((select max(id) from ph.purchase_returns));
select tst.eq((select total from ph.purchase_returns where id = (select max(id) from ph.purchase_returns)), 70.00, 'مرتجع بخصم 5: 75 − 5');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = 10001), 365.00, 'ابن سينا 435 − 70');
delete from ph.purchase_invoice_lines where invoice_id in (select id from ph.purchase_invoices where supplier_doc_no in ('IS-502', 'IS-503'));
delete from ph.purchase_invoices where supplier_doc_no in ('IS-502', 'IS-503');
reset role;

-- ---------------------------------------------------------------- الدفاتر مابتتعدلش ولا من superuser
select tst.fails($$update ph.stock_moves set qty_units = 1 where id = 1$$, 'مابيتعدلش', 'دفتر المخزون مابيتعدلش');
select tst.fails($$delete from ph.money_moves where id = 1$$, 'مابيتعدلش', 'دفتر الخزن مابيتمسحش');
select tst.fails($$update ph.party_ledger set amount = 1 where id = 1$$, 'مابيتعدلش', 'دفتر الحسابات مابيتعدلش');
select tst.fails($$update ph.sales set total = 1 where id = 1$$, 'اترحّل', 'فاتورة البيع المرحّلة مابتتعدلش');
select tst.eq((select sum(qty_units) from ph.stock_moves), (select sum(qty_units) from ph.stock_balances), 'الرصيد = مجموع الدفتر');
select tst.eq((select sum(amount) from ph.party_ledger where party_type = 'customer'),
                  (select sum(balance) from ph.party_balances where party_type = 'customer'), 'رصيد العملاء = مجموع الدفتر');

-- ---------------------------------------------------------------- الفحص الذاتي وسجل المشاكل
select set_config('request.jwt.claim.sub', '', false);   -- اتصال مباشر بالقاعدة زي سكريبت اللاب
select tst.eq((select string_agg(check_name, '، ') from ph.health_check() where not ok), null, 'الفحص الذاتي: كل القواعد سليمة بعد يوم الشغل');
update ph.stock_balances set qty_units = qty_units + 1 where batch_id = 1 and location_id = 1;   -- نبوّظ رصيد بإيدنا
update ph.party_balances set balance = balance + 5 where party_type = 'customer';
select tst.eq((select string_agg(check_name, '، ' order by check_name) from ph.health_check() where not ok),
              'الحسابات = دفتر الحسابات، الرصيد = دفتر الحركة', 'الفحص الذاتي مسك الرصيد والحساب المتبوّظين');
update ph.stock_balances set qty_units = qty_units - 1 where batch_id = 1 and location_id = 1;
update ph.party_balances set balance = balance - 5 where party_type = 'customer';
select tst.eq((select count(*) from ph.health_check() where not ok), 0::bigint, 'ورجع سليم');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select * from ph.health_check()$$, 'مش مسموح', 'الكاشير مايشغّلش الفحص');
insert into ph.trial_notes (area, severity, note) values ('sales', 'bug', 'الشريط اتحسب بسعر العلبة');
update ph.trial_notes set status = 'fixed' where id = 1;
select tst.eq((select status from ph.trial_notes where id = 1), 'open', 'الكاشير سجّل مشكلة ومايقدرش يقفلها');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
update ph.trial_notes set status = 'fixed', fixed_note = 'اتصلح', fixed_at = now() where id = 1;
select tst.eq((select status from ph.trial_notes where id = 1), 'fixed', 'المالك قفلها');
select tst.eq((select count(*) from ph.health_check()), 12::bigint, 'المالك بيشغّل الفحص (12 قاعدة: آخرها حساب مبيعات التوصيل)');

-- ---------------------------------------------------------------- «أصناف متنوعة» (pass_through): ربحها صفر
-- حاجة اتشرت للعميل بنفس المبلغ: حتى لو ليها فاتورة شرا، تكلفتها بالقانون = سعرها.
-- من 2026-12-17 («فاتورة بالقيمة» زي فارما فلاي) شرا الصنف ده مابيدخلش مخزون، فبيعه «/» (من غير مخزون)
reset role;
insert into ph.items (name_en, name_ar, pack_parts, public_price, pass_through) values ('MISC TEST', 'أصناف متنوعة تجربة', 1, 30, true);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, location_id) values (10000, 'MISC-1', 1);
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, expiry)
select i.id, m.id, 2, 0, 30, 20, current_date + 100 from ph.purchase_invoices i, ph.items m
where i.supplier_doc_no = 'MISC-1' and m.name_en = 'MISC TEST';
select tst.eq(ph.post_purchase_invoice((select id from ph.purchase_invoices where supplier_doc_no = 'MISC-1')) like 'PI-%', true,
              'شرا «أصناف متنوعة» اترحّل (تكلفة العلبة 10)');
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '11111111-0000-0000-0000-0000000000f1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select id from ph.items where name_en = 'MISC TEST'), 'packs', 1, 'no_stock', true)),
  'payments', '[{"method":"cash","amount":30}]'::jsonb)) ->> 'total')::numeric, 30.00, 'واتباع بـ 30');
select tst.eq((select lc.law_cost from ph.sale_line_costs lc join ph.sale_lines l on l.id = lc.sale_line_id join ph.items m on m.id = l.item_id
               where m.name_en = 'MISC TEST'), 30.0000, 'تكلفته بالقانون = سعره، مش 10 بتاعة فاتورة الشرا');
select tst.eq((select profit from ph.v_top_items_30d t join ph.items m on m.id = t.item_id where m.name_en = 'MISC TEST'), 0.00,
              'وربحه صفر زي صفحة «اليوم»');
reset role;

-- ---------------------------------------------------------------- البيع زي فارما فلاي
-- الصلاحية المختارة، والسعر الواحد، و«سعر متغيّر»، و«/»، والكارت «بالقرص»، و«الزيادة»، والبيع بالسالب، والمرتجع لوحده
insert into ph.items (name_en, pack_parts, public_price, variable_price) values ('VAR PRICE CREAM', 1, 40, true);
insert into ph.items (name_en, name_ar, pack_parts, public_price, track_stock) values ('TEST BY TAB', 'بالقرص تجربة', 1, 3, false);
insert into ph.item_contents (master_item_id, item_id, qty_units) select id, 1259, 1 from ph.items where name_en = 'TEST BY TAB';
create temp table ids as select
  (select id from ph.items where name_en = 'VAR PRICE CREAM') as var, (select id from ph.items where name_en = 'TEST BY TAB') as tab,
  (select id from ph.items where name_en = 'MISC TEST') as misc;
grant select on ids to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', (select var from ids), 'packs', 1,
                                                                                'expiry', current_date + 200, 'unit_cost', 20)));
-- رصيد «أصناف متنوعة» من أول المدة (شراه «بالقيمة» مابيدخلش مخزون من 2026-12-17)
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', (select misc from ids), 'packs', 1, 'unit_cost', 30)));

select tst.eq((ph.post_sale('{"client_uuid":"55555555-0000-0000-0000-000000000001","lines":[{"item_id":1259,"units":1,"batch_id":1}],
  "payments":[{"method":"cash","amount":31.65}]}') ->> 'total')::numeric, 31.65, 'شريط من الصلاحية اللي الكاشير اختارها بسعر الصنف');
select tst.eq((select batch_id from ph.sale_lines l join ph.sales s on s.id = l.sale_id where s.client_uuid = '55555555-0000-0000-0000-000000000001'),
              1::bigint, 'وطلع من الصلاحية دي مش الأقرب');
select tst.fails($$select ph.post_sale('{"client_uuid":"55555555-0000-0000-0000-000000000002","lines":[{"item_id":1259,"packs":1,"price":10}],"payments":[]}')$$,
                 'ثابت', 'سعر الصنف العادي مايتغيّرش من شاشة البيع');
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000003',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select var from ids), 'packs', 1, 'price', 35)),
  'payments', '[{"method":"cash","amount":35}]'::jsonb)) ->> 'total')::numeric, 35.00, '«سعر متغيّر»: اتباع بالسعر اللي اتكتب');

select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000004',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select misc from ids), 'packs', 1, 'price', 12.5, 'no_stock', true)),
  'payments', '[{"method":"cash","amount":12.5}]'::jsonb)) ->> 'total')::numeric, 12.50, '«/» مبيعات غير مكودة بالمبلغ اللي اتكتب');
select tst.eq((select count(*) from ph.stock_moves m join ph.sales s on s.id = m.doc_id and m.doc_type = 'sale'
               where s.client_uuid = '55555555-0000-0000-0000-000000000004'), 0::bigint, 'و«/» مالمسش المخزون');
select ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000005',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select misc from ids), 'packs', 1)), 'payments', '[{"method":"cash","amount":30}]'::jsonb));
select tst.eq((select string_agg(m.qty_units::text, ',') from ph.stock_moves m join ph.sales s on s.id = m.doc_id and m.doc_type = 'sale'
               where s.client_uuid = '55555555-0000-0000-0000-000000000005'), '-1.00', 'والبيع بكود «أصناف متنوعة» طلّع من رصيدها');
select tst.fails($$select ph.post_sale('{"client_uuid":"55555555-0000-0000-0000-000000000006","lines":[{"item_id":1259,"packs":1,"no_stock":true}],"payments":[]}')$$,
                 'أصناف متنوعة', '«/» على «أصناف متنوعة» بس');

select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000007', 'discount', -4,
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select tab from ids), 'packs', 2)),
  'payments', '[{"method":"cash","amount":10}]'::jsonb)) ->> 'total')::numeric, 10.00, 'الكارت «بالقرص» 2 × 3 + «زيادة» 4 (خصم بالسالب)');
select tst.eq((select string_agg(l.item_id || ' ' || l.qty_units || ' ' || l.line_total, ',') from ph.sale_lines l join ph.sales s on s.id = l.sale_id
               where s.client_uuid = '55555555-0000-0000-0000-000000000007' and l.content_of is not null), '1259 2.00 0.00',
              'والمحتوى طلع من الصنف الأصلي على سطر بسعر صفر');
select tst.eq((select string_agg(m.item_id || ':' || m.qty_units, ',') from ph.stock_moves m join ph.sales s on s.id = m.doc_id and m.doc_type = 'sale'
               where s.client_uuid = '55555555-0000-0000-0000-000000000007'), '1259:-2.00', 'والكارت نفسه مالوش حركة مخزون');
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000001',
  'sale_id', (select id from ph.sales where client_uuid = '55555555-0000-0000-0000-000000000007'),
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select l.id from ph.sale_lines l join ph.sales s on s.id = l.sale_id
           where s.client_uuid = '55555555-0000-0000-0000-000000000007' and l.content_of is null), 'qty_units', 1)))) ->> 'total')::numeric,
  3.00, 'مرتجع كارت من الفاتورة بسعره («الزيادة» مابترجعش)');
select tst.eq((select string_agg(m.item_id || ':' || m.qty_units, ',') from ph.stock_moves m join ph.sale_returns r on r.id = m.doc_id
               and m.doc_type = 'sale_return' where r.client_uuid = '66666666-0000-0000-0000-000000000001'), '1259:1.00',
              'والمحتوى رجع للصنف الأصلي');
select tst.fails($$select ph.post_sale_return(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000002',
  'sale_id', (select id from ph.sales where client_uuid = '55555555-0000-0000-0000-000000000007'),
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select l.id from ph.sale_lines l join ph.sales s on s.id = l.sale_id
           where s.client_uuid = '55555555-0000-0000-0000-000000000007' and l.content_of is not null), 'qty_units', 1))))$$,
                 'الكارت نفسه', 'سطر المحتوى مايترجعش لوحده');

select tst.fails($$select ph.post_sale('{"client_uuid":"55555555-0000-0000-0000-000000000008","lines":[{"item_id":1259,"units":500,"batch_id":1}],"payments":[]}')$$,
                 'الرصيد مايكفيش', 'من غير إعداد البيع بالسالب: الصلاحية المختارة لازم يبقى فيها');
update ph.settings set allow_negative_stock = true where id = 1;
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000009',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select var from ids), 'packs', 3)),
  'payments', '[{"method":"cash","amount":120}]'::jsonb)) ->> 'total')::numeric, 120.00, 'البيع بالسالب زي فارما فلاي (الإعداد مفتوح)');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = (select var from ids)), -3.00, 'والرصيد نزل بالسالب');

select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000003',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select var from ids), 'packs', 1)))) ->> 'total')::numeric,
  40.00, 'مرتجع لوحده من غير فاتورة أصلية بسعر الصنف');
select tst.eq((select (r.sale_id is null)::text || ' ' || (select sum(qty_units) from ph.stock_balances where item_id = (select var from ids))
               from ph.sale_returns r where r.client_uuid = '66666666-0000-0000-0000-000000000003'), 'true -2.00', 'والعلبة رجعت للرصيد');
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000004',
  'lines', jsonb_build_array(jsonb_build_object('item_id', (select tab from ids), 'packs', 1)))) ->> 'total')::numeric,
  3.00, 'مرتجع كارت «بالقرص» لوحده');
select tst.eq((select string_agg(m.item_id || ':' || m.qty_units, ',') from ph.stock_moves m join ph.sale_returns r on r.id = m.doc_id
               and m.doc_type = 'sale_return' where r.client_uuid = '66666666-0000-0000-0000-000000000004'), '1259:1.00',
              'ومحتواه رجع للصنف الأصلي');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"66666666-0000-0000-0000-000000000005","refund":"credit","lines":[{"item_id":1259,"units":1}]}')$$,
                 'محتاج عميل', 'مرتجع على الحساب من غير عميل مايتسجلش');
select tst.eq((select string_agg(check_name, '، ') from ph.health_check() where not ok), null, 'الفحص الذاتي سليم بعد البيع زي فارما فلاي');
reset role;
