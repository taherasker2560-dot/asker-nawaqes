-- أجزا (2026-12-06): طلبات التحديث من الشاشة، وشاشة «عن البرنامج»، ومين يقدر.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

\ir helpers.sql

insert into ph.settings (pharmacy_name) values ('صيدلية تجربة');
insert into ph.branches (name) values ('الفرع الرئيسي');
insert into auth.users (id, username, password_hash, kind) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner', '-', 'person'), ('00000000-0000-0000-0000-0000000000c1', 'cashier', '-', 'person');
insert into ph.staff (user_id, branch_id, name, role, can_override_limit) values
  ('00000000-0000-0000-0000-0000000000a1', 1, 'المالك', 'owner', true),
  ('00000000-0000-0000-0000-0000000000c1', 1, 'كاشير', 'cashier', false);
insert into ph.import_runs (source, finished_at) values ('pharmafly 2026-12-06 16:00', now());
insert into ph.compare_runs (data_at, summary) values ('2026-12-06 15:37', '{"customers": {"n": 3, "diff": 1}}');

set role authenticated;

select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.request_refresh('data') ->> 'repeat')::boolean, false, 'المالك طلب تحديث الداتا');
select tst.eq((ph.request_refresh('data') ->> 'repeat')::boolean, true, 'الدوسة التانية بترجع نفس الطلب، مش طلب جديد');
select tst.eq((ph.request_refresh('program') ->> 'repeat')::boolean, false, 'وطلب تحديث البرنامج لوحده');
select tst.eq((select count(*) from ph.refresh_requests where done_at is null), 2::bigint, 'طلبين مستنيين بس');
select tst.fails($$select ph.request_refresh('everything')$$, 'نوع تحديث مش معروف', 'نوع غلط مرفوض');
select tst.eq((select last_import ->> 'source' from ph.v_about), 'pharmafly 2026-12-06 16:00', '«عن البرنامج» بيقول آخر نقل');
select tst.eq((select (last_compare #>> '{summary,customers,diff}')::int from ph.v_about), 1, 'وآخر مقارنة بأرقامها');
select tst.eq((select jsonb_array_length(pending) from ph.v_about), 2, 'والطلبات اللي لسه');

select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.request_refresh('data')$$, 'مش مسموح', 'الكاشير مايطلبش تحديث');
select tst.eq((select count(*) from ph.refresh_requests), 0::bigint, 'والكاشير مايشوفش الطلبات');
select tst.fails($$insert into ph.refresh_requests (kind) values ('data')$$, 'permission denied', 'ولا يكتب في الجدول على طول');

reset role;
select tst.eq((select count(*) from ph.refresh_requests), 2::bigint, 'مفيش طلب اتسجل من الكاشير');

-- شاشة الأصناف (المرحلة 3): الباركود يتمسح من كارت الصنف للمالك والصيدلي، والكاشير لأ
insert into auth.users (id, username, password_hash, kind) values ('00000000-0000-0000-0000-0000000000b1', 'pharmacist', '-', 'person');
insert into ph.staff (user_id, branch_id, name, role, can_override_limit) values ('00000000-0000-0000-0000-0000000000b1', 1, 'صيدلي', 'pharmacist', false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
insert into ph.items (name_en) values ('TEST ITEM');
insert into ph.item_barcodes (barcode, item_id) select b, (select max(id) from ph.items) from unnest(array['1111111', '2222222', '3333333']) b;
delete from ph.item_barcodes where barcode = '1111111';
select tst.eq((select count(*) from ph.item_barcodes), 2::bigint, 'المالك مسح باركود من كارت الصنف');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
delete from ph.item_barcodes where barcode = '2222222';
select tst.eq((select count(*) from ph.item_barcodes), 1::bigint, 'والصيدلي كمان');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
delete from ph.item_barcodes where barcode = '3333333';
reset role;
select tst.eq((select count(*) from ph.item_barcodes), 1::bigint, 'والكاشير لأ: الباركود فضل');

-- شاشة البيع والمرتجع (المرحلة 3): الصنف بكوده (حتى الكود 1) أو باركوده، بصلاحياته المتاحة للبيع بس، والفاتورة زي ما الشاشة بتبعتها
insert into ph.locations (branch_id, name, kind, is_default_sale) values (1, 'الرئيسي', 'main', true);
insert into ph.cash_accounts (branch_id, name, kind) values (1, 'الخزنة', 'safe');
insert into ph.payment_methods values ('cash', 'كاش', 1), ('credit', 'آجل', null);
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false);
insert into ph.items (id, name_en, pack_parts, public_price) values (500, 'DEMO TAB', 3, 30);
insert into ph.item_barcodes values ('6220000000017', 500);
insert into ph.customers (name, phone, credit_limit) values ('عميل تجربة', '201000000009', 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 500, 'packs', 2, 'expiry', current_date - 5, 'unit_cost', 20),
  jsonb_build_object('item_id', 500, 'packs', 1, 'expiry', current_date + 400, 'unit_cost', 20),
  jsonb_build_object('item_id', 500, 'packs', 3, 'expiry', current_date + 100, 'unit_cost', 20)));
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((ph.pos_item('1') ->> 'pass_through')::boolean, true, 'الكود 1 (أصناف متنوعة) بيتلاقي بكوده');
select tst.eq((ph.pos_item('6220000000017') ->> 'id')::bigint, 500::bigint, 'والصنف بباركوده');
select tst.eq(jsonb_array_length(ph.pos_item(' 500 ') -> 'batches'), 2, 'الصلاحيات المتاحة بس: المنتهية مش فيها');
select tst.eq((ph.pos_item('500') #>> '{batches,0,expiry}')::date, current_date + 100, 'والأقرب الأول');
select tst.eq((ph.pos_item('500') ->> 'onhand')::numeric, 12::numeric, 'والموجود من غير المنتهي');
select tst.eq(ph.pos_item('999999'), null::jsonb, 'كود مش موجود = فاضي');
select tst.eq(ph.pos_item('abc'), null::jsonb, 'كلام مش كود = فاضي');
-- الكاشير: شريطين من الصلاحية اللي اختارها + «/» بـ 7.5؛ الشريط = 30 ÷ 3 = 10، فالإجمالي 27.5 والمدفوع كله كاش
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-000000000001',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 500, 'packs', 0, 'units', 2, 'batch_id', (select b.id from ph.batches b where b.item_id = 500 and b.expiry = current_date + 400)),
    jsonb_build_object('item_id', 1, 'packs', 1, 'price', 7.5, 'no_stock', true)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 27.5)))) ->> 'on_credit')::numeric, 0::numeric, 'فاتورة الشاشة: 27.5 كاش ومفيش آجل');
select tst.eq((select qty_units from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id = 500 and b.expiry = current_date + 400),
  1::numeric, 'والشريطين طلعوا من الصلاحية اللي اتختارت');
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-000000000004',
  'customer_id', (select id from ph.customers where name = 'عميل تجربة'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1)), 'payments', '[]'::jsonb)) ->> 'on_credit')::numeric,
  30::numeric, 'حد الآجل 0 = مفيش حد زي فارما فلاي: العميل اشترى آجل من غير موافقة');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-000000000002","refund":"cash","lines":[{"item_id":500,"packs":1}]}')$$,
  'مش مسموح', 'الكاشير مايعملش مرتجع');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-000000000003","refund":"cash","lines":[{"item_id":500,"packs":1}]}') ->> 'total')::numeric,
  30::numeric, 'والصيدلي يعمل مرتجع لوحده بسعر الصنف');
reset role;

-- متابعة المبيعات (المرحلة 3): فواتير ومرتجعات فترة بفلتر النوع والعميل والصنف والرقم، وسطور الفاتورة؛ للمالك والمدير والصيدلي بس
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.sales_follow('{}')$$, 'مش مسموح', 'الكاشير مايشوفش متابعة المبيعات');
select tst.fails($$select ph.sales_follow_items('{}')$$, 'مش مسموح', 'ولا تقرير الأصناف');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.sales_follow('{}') ->> 'n')::int, 3, 'النهارده: فاتورتين بيع ومرتجع');
select tst.eq((ph.sales_follow_items('{}') ->> 'from'), ph.sales_follow('{}') ->> 'from', 'تقرير الأصناف: نفس الفترة');
select tst.eq((select count(distinct (r ->> 'kind') || (r ->> 'no'))::int from jsonb_array_elements(ph.sales_follow_items('{}') -> 'rows') r), 3, 'تقرير الأصناف: كل فاتورة ومرتجع بأصنافه');
select tst.eq((select sum((r ->> 'value')::numeric) from jsonb_array_elements(ph.sales_follow_items('{}') -> 'rows') r where r ->> 'kind' = 'sale'), (ph.sales_follow('{}') ->> 'sales_total')::numeric + (select coalesce(sum((r ->> 'discount')::numeric), 0) from jsonb_array_elements(ph.sales_follow('{}') -> 'rows') r where r ->> 'kind' = 'sale'), 'تقرير الأصناف: مجموع السطور = البيع قبل خصم الإجمالي');
select tst.eq((ph.sales_follow('{}') ->> 'sales_total')::numeric, 57.5::numeric, 'إجمالي البيع 27.5 + 30');
select tst.eq((ph.sales_follow('{"kind":"credit"}') ->> 'on_credit')::numeric, 30::numeric, 'الآجل: فاتورة العميل بس');
select tst.eq((ph.sales_follow('{"kind":"cash"}') ->> 'sales_n')::int, 1, 'النقدي: فاتورة واحدة');
select tst.eq((ph.sales_follow('{"kind":"return"}') ->> 'returns_total')::numeric, 30::numeric, 'المرتجع لوحده');
select tst.eq((ph.sales_follow('{"kind":"return"}') ->> 'sales_n')::int, 0, 'ومفيش بيع في فلتر المرتجع');
select tst.eq((ph.sales_follow('{"item_id":500}') ->> 'n')::int, 3, 'فلتر الصنف 500: البيعتين والمرتجع');
select tst.eq((ph.sales_follow('{"item_id":1}') ->> 'n')::int, 1, 'فلتر أصناف متنوعة: فاتورة واحدة');
select tst.eq((ph.sales_follow(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'))) ->> 'n')::int, 1, 'فلتر العميل');
select tst.eq((ph.sales_follow(jsonb_build_object('q', (select no from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000001'))) ->> 'n')::int, 1, 'فلتر رقم الفاتورة');
select tst.eq((ph.sales_follow('{"from":"2001-01-01","to":"2001-01-02"}') ->> 'n')::int, 0, 'فترة فاضية');
-- زي فارما فلاي: من الأقدم للأحدث، ولو أكتر من الحد = آخر الحد (الأحدث)
select tst.eq((ph.sales_follow('{"limit":1}') -> 'rows' -> 0 ->> 'no'), (select (ph.sales_follow('{}') -> 'rows' -> 2 ->> 'no')), 'الحد بياخد الأحدث');
select tst.eq((select bool_and((a.x ->> 'at')::timestamptz <= (b.x ->> 'at')::timestamptz) from jsonb_array_elements(ph.sales_follow('{}') -> 'rows') with ordinality a (x, n)
  join jsonb_array_elements(ph.sales_follow('{}') -> 'rows') with ordinality b (x, n) on b.n = a.n + 1), true, 'الصفوف من الأقدم للأحدث');
select tst.eq((ph.sales_follow('{}') ->> 'limit')::int, 2000, 'الحد الافتراضي 2000');
select tst.eq((ph.sales_follow('{"limit":99999}') ->> 'limit')::int, 5000, 'وأقصاه 5000');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.sales_follow('{}') -> 'rows') x where x ? 'items_discount' and x ? 'subtotal' and x ? 'note'), 3, 'كل فاتورة معاها خصم الأصناف وقبل الخصم والمذكرة');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.sale_follow_detail('sale', (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000001')) -> 'lines') x where x ? 'offer_pct'), 2, 'وسطورها معاها نسبة خصم الصنف');
select tst.eq(jsonb_array_length(ph.sales_follow('{"limit":1}') -> 'rows'), 1, 'والعدد المعروض بحد الصفوف');
select tst.eq((ph.sales_follow('{"limit":1}') ->> 'n')::int, 3, 'والإجمالي على كل اللي طابق مش على المعروض بس');
select tst.fails($$select ph.sales_follow('{"kind":"x"}')$$, 'نوع الفاتورة', 'نوع مش معروف');
select tst.eq(jsonb_array_length(ph.sale_follow_detail('sale', (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000001')) -> 'lines'), 2, 'سطرين في فاتورة 27.5');
select tst.eq((ph.sale_follow_detail('sale', (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000001')) #>> '{payments,0,amount}')::numeric, 27.5::numeric, 'ودفع كاش 27.5');
select tst.eq((select sum((x ->> 'line_total')::numeric) from jsonb_array_elements(ph.sale_follow_detail('sale', (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000001')) -> 'lines') x),
  27.5::numeric, 'مجموع السطور = إجمالي الفاتورة');
select tst.eq(ph.sale_follow_detail('sale', (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-000000000004')) ->> 'customer', 'عميل تجربة', 'اسم العميل في الفاتورة الآجل');
select tst.eq(jsonb_array_length(ph.sale_follow_detail('return', (select id from ph.sale_returns where client_uuid = '22222222-0000-0000-0000-000000000003')) -> 'lines'), 1, 'سطر المرتجع');
select tst.eq(ph.sale_follow_detail('sale', -1), null::jsonb, 'فاتورة مش موجودة = فاضي');
select tst.fails($$select ph.sale_follow_detail('x', 1)$$, 'نوع غلط', 'نوع مش معروف في السطور');
reset role;

-- فواتير المشتريات ومرتجعها (المرحلة 3): الفاتورة كلها في نداء، التكلفة بالخصمين والبونص من غير تكلفة، «اجمالي قيمة الفاتورة» = الإجمالي،
-- الإشعار («−») بيرجع للمورد في مرتجع مربوط ومش شرا في قانون التكلفة، والمرتجع المستقل من الموجود في المخزن بس
insert into ph.suppliers (name, kind, legacy_id) values ('مورد تجربة', 'warehouse', '9001');
insert into ph.items (id, name_en, pack_parts, public_price) values (600, 'DEMO SYRUP', 1, 50);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.save_purchase('{"client_uuid":"33333333-0000-0000-0000-000000000009"}')$$, 'مش مسموح', 'الكاشير مايدخّلش فاتورة شرا');
select tst.eq(ph.purchase_item('500'), null::jsonb, 'ولا يشوف بيانات الشرا');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.purchase_item('500') ->> 'has_expiry')::boolean, true, 'DEMO TAB له تاريخ من رصيده');
select tst.eq(ph.purchase_item('600') ->> 'has_expiry', null::text, 'صنف مالوش تشغيلات: «له تاريخ» مش معروف');
select tst.eq(ph.purchase_item('6220000000017') -> 'last', 'null'::jsonb, 'بالباركود، ومفيش شرا قبل كده');
-- 2 علبة × 30 بخصم 25 + 10 = 40.50 وبونص علبة؛ 4 × 50 بخصم 20 = 160؛ وعلبة إشعار بـ 40. السطور 240.50 والمكتوب في «انهاء» 230
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000001',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-1', 'net_total', 230,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 500, 'packs', 2, 'bonus', 1, 'disc', 25, 'disc2', 10, 'expiry', to_char(current_date + 500, 'YYYY-MM-28')),
    jsonb_build_object('item_id', 600, 'packs', 4, 'disc', 20, 'expiry', to_char(current_date + 700, 'YYYY-MM-28')),
    jsonb_build_object('item_id', 600, 'packs', 1, 'disc', 20, 'expiry', to_char(current_date + 700, 'YYYY-MM-28'), 'returned', true)))) ->> 'header_adjust')::numeric,
  -10.5::numeric, 'فاتورة الشرا: الفرق عن السطور (-10.50) على الفاتورة كلها');
select tst.eq((select total from ph.purchase_invoices where client_uuid = '33333333-0000-0000-0000-000000000001'), 230::numeric, 'وإجماليها 230 زي «انهاء»');
select tst.eq((select cost_total from ph.purchase_invoice_lines l join ph.purchase_invoices h on h.id = l.invoice_id
  where h.client_uuid = '33333333-0000-0000-0000-000000000001' and l.item_id = 500), 40.5::numeric, 'تكلفة السطر بالخصمين: 2 × 30 × 0.75 × 0.9');
select tst.eq((select sb.qty_units from ph.stock_balances sb join ph.purchase_invoice_lines l on l.batch_id = sb.batch_id
  join ph.purchase_invoices h on h.id = l.invoice_id where h.client_uuid = '33333333-0000-0000-0000-000000000001' and l.item_id = 500),
  9::numeric, 'والمخزون زاد العلبتين والبونص: 3 علب × 3 شرايط');
select tst.eq((select count(*) from ph.purchase_returns r join ph.purchase_invoices h on h.id = r.purchase_id
  where h.client_uuid = '33333333-0000-0000-0000-000000000001' and r.credit_note_no = '~T-1' and r.total = 40), 1::bigint, 'الإشعار: مرتجع ~T-1 بـ 40 مربوط بالفاتورة');
select tst.eq((select sum(sb.qty_units) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id = 600), 4::numeric,
  'وعلبة الإشعار دخلت وطلعت: الموجود 4');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');   -- حسابات الموردين للمالك والمدير
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select id from ph.suppliers where legacy_id = '9001')),
  190::numeric, 'حساب المورد = 230 − الإشعار 40');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.law_unit_cost(500, current_date), 6.75::numeric, 'قانون التكلفة: الشريط = 40.50 ÷ (2 × 3)، والبونص مش داخل');
select tst.eq((select count(*) from ph.item_cost_points where item_id = 600), 1::bigint, 'وسطر الإشعار مش شرا: نقطة واحدة للصنف 600');
select tst.eq((ph.purchase_item('500', (select id from ph.suppliers where legacy_id = '9001')) #>> '{last,disc}')::numeric, 32.5::numeric,
  'آخر شرا من نفس المورد: الخصم 1 − 40.50 ÷ 60');
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000001')) ->> 'repeat')::boolean, true,
  'نفس الفاتورة اتبعتت تاني: بترجع اللي اتسجل');
select tst.eq(ph.purchase_doc_used((select id from ph.suppliers where legacy_id = '9001'), ' T-1 '),
  (select no from ph.purchase_invoices where client_uuid = '33333333-0000-0000-0000-000000000001'), 'رقم فاتورة المورد المكرر بيتعرف قبل الكتابة (برقم فاتورتنا)');
select tst.eq(ph.purchase_doc_used((select id from ph.suppliers where legacy_id = '9001'), 'T-2'), null::text, 'والرقم الجديد فاضي');
select tst.eq(ph.purchase_item('500') ? 'supplier', true, 'مربع الصنف في الشرا معاه «المورد الاساسى»');
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 1))))$$, 'اتسجلت قبل كده', 'نفس رقم فاتورة المورد مايتدخلش مرتين من غير سؤال');
-- زي فارما فلاي (2026-12-17): «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم (dup_ok) = نفس الرقم بيتحفظ لفاتورة تانية.
-- التجربة جوه بلوك بيرجع في الآخر، فباقي الاختبارات شايفة نفس الدفتر
select tst.fails($q$do $d$ begin
  perform ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-0000000000d1',
    'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-1', 'dup_ok', true, 'net_total', 50,
    'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 1, 'expiry', to_char(current_date + 700, 'YYYY-MM-28')))));
  raise exception 'اتحفظت: % فاتورة بالرقم T-1', (select count(*) from ph.purchase_invoices
    where supplier_id = (select id from ph.suppliers where legacy_id = '9001') and supplier_doc_no = 'T-1' and status = 'posted');
end $d$$q$, 'اتحفظت: 2 فاتورة بالرقم T-1', '«نعم» على «هل تريد استخدام هذا الرقم لفاتورة اخرى؟»: الفاتورة التانية بنفس الرقم بتتحفظ');
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000003',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-3',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1))))$$, 'له تاريخ صلاحية', 'صنف له تاريخ من غير صلاحية مرفوض');
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000004',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 1))))$$, 'رقم فاتورة المورد', 'من غير رقم فاتورة المورد مرفوض');
-- السعر الجديد بـ I بيتكتب في الكارت؛ وسعر مختلف من غير I = الكارت اتغيّر من ساعة ما الشاشة عرضته: يترفض عشان يراجع
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000006',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-6',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1, 'price', 99, 'expiry', to_char(current_date + 500, 'YYYY-MM-28')))))$$,
  'اتغيّر', 'سعر غير سعر الكارت من غير I مرفوض');
select tst.eq((select count(*) from ph.purchase_invoices where supplier_doc_no = 'T-6'), 0::bigint, 'ومفيش حاجة اتسجلت منها');
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000005',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-2',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 600, 'packs', 1, 'price', 55, 'set_price', true, 'expiry', to_char(current_date + 700, 'YYYY-MM-28')),
    jsonb_build_object('item_id', 500, 'packs', 1, 'price', 30, 'expiry', to_char(current_date + 500, 'YYYY-MM-28'))))) ->> 'total')::numeric,
  85::numeric, 'فاتورة تانية من غير خصم: 55 + 30');
select tst.eq((select public_price from ph.items where id = 600), 55::numeric, 'السعر الجديد اتحفظ في كارت الصنف');
-- المرتجع المستقل: المالك أو المدير بس، ومن الموجود في الصلاحية
select tst.fails($$select ph.save_purchase_return(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000009',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'batch_id', (select max(id) from ph.batches where item_id = 600), 'packs', 1))))$$,
  'مش مسموح', 'الصيدلي مايعملش مرتجع مشتريات مستقل');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.save_purchase_return(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000008',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'batch_id', (select l.batch_id from ph.purchase_invoice_lines l join ph.purchase_invoices h on h.id = l.invoice_id
     where h.client_uuid = '33333333-0000-0000-0000-000000000001' and l.item_id = 500), 'packs', 4))))$$, 'أكتر من الموجود', 'مايرجعش أكتر من الموجود في الصلاحية');
select tst.eq((ph.save_purchase_return(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000001',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'credit_note_no', 'R-1',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 500, 'batch_id', (select l.batch_id from ph.purchase_invoice_lines l join ph.purchase_invoices h on h.id = l.invoice_id
       where h.client_uuid = '33333333-0000-0000-0000-000000000001' and l.item_id = 500), 'packs', 1, 'disc', 25),
    jsonb_build_object('item_id', 500, 'batch_id', (select l.batch_id from ph.purchase_invoice_lines l join ph.purchase_invoices h on h.id = l.invoice_id
       where h.client_uuid = '33333333-0000-0000-0000-000000000001' and l.item_id = 500), 'packs', 1, 'disc', 25)))) ->> 'total')::numeric,
  45::numeric, 'مرتجع مستقل: علبتين من نفس الصلاحية في سطرين = 2 × 30 × 0.75');
select tst.eq((select count(*) from ph.purchase_return_lines rl join ph.purchase_returns r on r.id = rl.return_id
  where r.client_uuid = '44444444-0000-0000-0000-000000000001' and rl.qty_units = 6 and r.reason = 'other'), 1::bigint, 'السطرين اتجمعوا في سطر واحد (6 شرايط)، والسبب «تاني»');
select tst.eq(ph.purchase_return_doc_used(' R-1 '), (select no from ph.purchase_returns where client_uuid = '44444444-0000-0000-0000-000000000001'),
  'رقم الاشعار المكرر بيتعرف بعد Enter عليه زي فارما فلاي (برقم اشعارنا)');
select tst.eq(ph.purchase_return_doc_used('R-9'), null::text, 'والرقم الجديد فاضي');
select tst.eq((ph.save_purchase_return(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'batch_id', (select id from ph.batches where item_id = 500 and expiry = current_date - 5), 'packs', 1))))
  ->> 'total')::numeric, 30::numeric, 'مرتجع علبة منتهية من غير خصم = 30');
select tst.eq((select reason from ph.purchase_returns where client_uuid = '44444444-0000-0000-0000-000000000002'), 'expiry', 'وسببه «صلاحية» لوحده');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select id from ph.suppliers where legacy_id = '9001')),
  200::numeric, 'حساب المورد: 190 + 85 − 45 − 30');
-- «بحث» في الشرا والمرتجع زي فارما فلاي: بالكود بالظبط، وبعدين جزء منه، وفاضي = آخر الفواتير؛ والفاتورة بسطورها للطباعة
select tst.eq((select concat_ws(' / ', f ->> 'how', jsonb_array_length(f -> 'rows'), f #>> '{rows,0,supplier}', f #>> '{rows,0,value}')
  from ph.purchase_find('{"q":" t-1 "}') f), 'exact / 1 / مورد تجربة / 230.00', 'بحث بكود الفاتورة بالظبط (حروف صغيرة ومسافات عادي)');
select tst.eq((select concat_ws(' / ', f ->> 'how', jsonb_array_length(f -> 'rows')) from ph.purchase_find('{"q":"T-"}') f), 'part / 2', 'مفيش بالظبط: اللي فيها جزء من الكود');
select tst.eq((select concat_ws(' / ', f ->> 'how', jsonb_array_length(f -> 'rows')) from ph.purchase_find('{"q":"T_%"}') f), 'none / 0', '% و_ حروف عادية مش أي حاجة');
select tst.eq((ph.purchase_find('{}') ->> 'how'), 'last', 'من غير كود: آخر الفواتير');
select tst.eq((select concat_ws(' / ', v ->> 'code', v ->> 'total', v ->> 'adjust', jsonb_array_length(v -> 'lines'), v ->> 'return_no', v ->> 'supplier')
  from ph.purchase_view('purchase', (select id from ph.purchase_invoices where client_uuid = '33333333-0000-0000-0000-000000000001')) v),
  'T-1 / 230.00 / -10.50 / 3 / ~T-1 / مورد تجربة', 'الفاتورة المحفوظة بسطورها وفرقها وإشعارها');
select tst.eq((select string_agg(concat_ws(':', x ->> 'code', x ->> 'packs', x ->> 'disc', x ->> 'cost', x ->> 'returned'), ' ' order by o)
  from jsonb_array_elements(ph.purchase_view('purchase', (select id from ph.purchase_invoices where client_uuid = '33333333-0000-0000-0000-000000000001')) -> 'lines')
       with ordinality as t(x, o)),
  '500:2.00:32.5000:20.250:false 600:4.00:20.0000:40.000:false 600:1.00:20.0000:40.000:true', 'السطور بالخصم الفعلي والتكلفة، وسطر الإشعار متعلّم');
select tst.eq((select concat_ws(' / ', f ->> 'how', jsonb_array_length(f -> 'rows'), f #>> '{rows,0,value}')
  from ph.purchase_find('{"kind":"purchase_return","q":"R-1"}') f), 'exact / 1 / 45.00', 'بحث اشعار المرتجع برقمه');
select tst.eq((select concat_ws(' / ', v ->> 'total', v #>> '{lines,0,packs}', v #>> '{lines,0,disc}')
  from ph.purchase_view('purchase_return', (select id from ph.purchase_returns where client_uuid = '44444444-0000-0000-0000-000000000001')) v),
  '45.00 / 2.00 / 25.0000', 'الاشعار بسطره: علبتين بخصم 25');
select tst.eq(ph.purchase_view('purchase', -1), null::jsonb, 'فاتورة مش موجودة = فاضي');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.purchase_find('{"q":"T-1"}') ->> 'how'), 'exact', 'الصيدلي بيدوّر في فواتير الشرا');
select tst.fails($$select ph.purchase_find('{"kind":"purchase_return"}')$$, 'مش مسموح', 'والمرتجع للمالك والمدير بس');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.purchase_view('purchase', 1)$$, 'مش مسموح', 'الكاشير مايشوفش فواتير الشرا');
reset role;

-- كروت الموردين والعملاء (المرحلة 3)
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.save_customer('{"name":"x"}')$$, 'مش مسموح', 'الكاشير مايفتحش كارت عميل');
select tst.eq(ph.customer_card((select id from ph.customers where name = 'عميل تجربة')), null::jsonb, 'ولا يشوفه');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.save_supplier('{"name":"مورد جديد"}')$$, 'مش مسموح', 'كارت المورد للمالك والمدير');
select tst.eq(ph.supplier_card((select id from ph.suppliers where legacy_id = '9001')) -> 'money', 'null'::jsonb, 'والصيدلي يشوف الكارت من غير الفلوس');
select tst.fails($$select ph.card_set_active('customer', (select id from ph.customers where name = 'عميل تجربة'), false)$$, 'مش مسموح', 'ولا يشيل كارت');
select tst.eq(ph.save_customer('{"name":"عميل جديد","phones":["010-1234-5678"],"credit_limit":300,"max_ticket":100,"terms":"آخر الشهر"}') ->> 'warn',
              null::text, 'الصيدلي يضيف عميل آجل');
select tst.eq((select concat_ws(' ', phone, credit_limit, max_ticket, is_credit, is_delivery) from ph.customers where name = 'عميل جديد'),
              '201012345678 300.00 100.00 t f', 'والتليفون بيتخزن 20… والحدود زي ما اتكتبت');
select tst.eq((select max_ticket || ' ' || coalesce(legacy_id, '-') from ph.v_customer_pick where name = 'عميل جديد'), '100.00 -', 'واختيار العميل في البيع شايف حد البيعة');
select tst.eq(ph.customer_card((select id from ph.customers where name = 'عميل جديد')) #>> '{phones,0}', '01012345678', 'والكارت بيعرضه 01…');
select tst.eq(ph.save_customer('{"name":"عميل توصيل","phones":["٠١٠١٢٣٤٥٦٧٨"],"delivery":true}') ->> 'warn',
              'الرقم 01012345678 متسجل كمان على «عميل جديد»', 'نفس الرقم على كارتين: بيتسجل بتنبيه');
select tst.eq((select concat_ws(' ', phone is null, other_phones[1], is_credit, is_delivery) from ph.customers where name = 'عميل توصيل'),
              't 201012345678 f t', 'والرقم فضل على الكارت التاني من غير ما يبقى أساسي، وكارت توصيل مش آجل');
select tst.fails($$select ph.save_customer('{"name":"x","phones":["abc"]}')$$, 'مش مظبوط', 'رقم تليفون فيه حروف مرفوض');
select tst.eq((ph.debtors_report() ->> 'n')::int, 2, 'تقرير المدينين: الآجلين بس (مش التوصيل)');
select tst.eq(ph.customer_statement((select id from ph.customers where name = 'عميل تجربة')) ->> 'balance',
              (select to_jsonb(balance) #>> '{}' from ph.v_customer_pick where name = 'عميل تجربة'), 'كشف الحساب بيوقف على رصيده');

select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.save_supplier('{"name":"مورد جديد","short":"NEW","phones":["045 1234567"],"check_name":"شركة تجربة"}') ->> 'name'), 'مورد جديد', 'المالك يضيف مورد');
select tst.eq((select concat_ws(' ', short, phones[1], check_name) from ph.suppliers where name = 'مورد جديد'), 'NEW 0451234567 شركة تجربة', 'بخاناته');
select tst.fails($$select ph.save_supplier('{"name":"مورد جديد"}')$$, 'فيه مورد بالاسم ده', 'اسم المورد مايتكررش');
select ph.card_set_active('supplier', (select id from ph.suppliers where name = 'مورد جديد'), false);
select tst.fails($$select ph.save_supplier('{"name":"مورد جديد"}')$$, 'المحذوفة', 'والمتشال بيقول رجّعه من «المحذوفة»');
select tst.eq((select concat_ws(' / ', m ->> 'unsettled', m ->> 'balance', m ->> 'account') from (select ph.supplier_card(id) -> 'money' as m
               from ph.suppliers where legacy_id = '9001') x), '200.00 / 200.00 / 0.00', '«خيارات مورد»: مفيش مسدد، فغير المسدد = المديونية');
select tst.eq((ph.supplier_payments((select id from ph.suppliers where legacy_id = '9001')) ->> 'n')::int, 0, 'ومفيش مدفوعات');
select tst.eq((select count(*) from jsonb_array_elements(ph.supplier_discounts((select id from ph.suppliers where legacy_id = '9001')) -> 'rows')),
              2::bigint, 'تقرير الخصومات: آخر شرا لكل صنف من المورد');
select ph.card_set_active('customer', (select id from ph.customers where name = 'عميل جديد'), false);
select tst.eq((ph.debtors_report() ->> 'n')::int, 1, 'العميل المتشال مش في التقرير');
select ph.card_set_active('customer', (select id from ph.customers where name = 'عميل جديد'), true);
select tst.eq((ph.debtors_report() ->> 'n')::int, 2, 'ولما يرجع من «المحذوفة» بيرجع');
reset role;

-- «تعديل المخزون» (Ctrl+B): خصم من صلاحية، إضافة، تصفير، هالك؛ للمالك والمدير؛ والحفظ كله مرة واحدة
create temp table adj_t as
  select (select coalesce(sum(qty_units), 0) from ph.stock_balances where item_id = 500) as before500;
grant select on adj_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.adjust_item('500'), null::jsonb, 'الصيدلي مايشوفش شاشة التعديل');
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"zero"}]}')$$, 'مش مسموح', 'ولا يحفظ');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.adjust_item('500') ->> 'onhand')::numeric, (select before500 from adj_t), 'المالك: الصنف برصيده');
select tst.eq(ph.adjust_item('999999'), null::jsonb, 'كود مش موجود = مفيش');
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":1,"op":"add","units":1}]}')$$, 'مالوش رصيد', '«أصناف متنوعة» مالهاش رصيد');
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"add","units":3}]}')$$, 'له تاريخ صلاحية', 'الإضافة لصنف له تاريخ محتاجة صلاحية');
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"add","units":1.5,"expiry":"2031-02"}]}')$$, 'اكتب الكمية', 'الوحدات عدد صحيح');
select tst.eq((ph.save_stock_adjust('{"client_uuid":"55555555-0000-0000-0000-000000000001","lines":[{"item_id":500,"op":"add","units":7,"expiry":"2031-02"}]}') ->> 'lines')::int, 1, 'إضافة 7 وحدات بصلاحية جديدة');
select tst.eq((ph.save_stock_adjust('{"client_uuid":"55555555-0000-0000-0000-000000000001","lines":[{"item_id":500,"op":"add","units":7,"expiry":"2031-02"}]}') ->> 'repeat')::boolean, true, 'نفس الحفظ تاني مابيتسجلش مرتين');
select tst.eq((select x ->> 'qty' from jsonb_array_elements(ph.adjust_item('500') -> 'batches') x where x ->> 'expiry' = '2031-02')::numeric, 7::numeric, 'الصلاحية الجديدة فيها 7');
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"deduct","units":8,"expiry":"2031-02"}]}')$$, 'أكتر من الموجود', 'الخصم مايعدّيش الموجود في الصلاحية');
-- مستند واحد فيه خصم وهالك: بيطلع رقمين، والاتنين على المخزن
select tst.eq((ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"deduct","units":2,"expiry":"2031-02"},{"item_id":500,"op":"waste","units":1,"expiry":"2031-02"}]}') ->> 'waste_no') is not null, true, 'الهالك مستند لوحده');
select tst.eq((ph.adjust_item('500') ->> 'onhand')::numeric, (select before500 from adj_t) + 4, '+7 −2 −1');
-- سطر غلط يلغي الحفظ كله
select tst.fails($$select ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"add","units":1,"expiry":"2031-02"},{"item_id":500,"op":"deduct","units":999999,"expiry":"2031-02"}]}')$$, 'سطر 2', 'السطر التاني غلط');
select tst.eq((ph.adjust_item('500') ->> 'onhand')::numeric, (select before500 from adj_t) + 4, 'ومفيش حاجة من السطر الأول اتحفظت');
select tst.eq((ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"zero"}]}') ->> 'lines')::int, 1, 'تصفير');
select tst.eq((ph.adjust_item('500') ->> 'onhand')::numeric, 0::numeric, 'الرصيد صفر');
select tst.eq(jsonb_array_length(ph.adjust_item('500') -> 'batches'), 0, 'وكل صلاحياته صفر');
reset role;
select tst.eq((select count(*) from ph.stock_adjustments where reason = 'damaged' and note = 'خصم تحت بند هادر'), 1::bigint, 'مستند هادر واحد بسبب «تالف»');
drop table adj_t;

-- «نتيجة المبيعات الشهرية» (Ctrl+G): الفواتير ناقص المرتجعات لكل يوم، ونقدي + آجل = الكل
create temp table ms_t as
  with m as (
    select total as amount, 1 as n, business_day from ph.sales where status = 'posted'
    union all select -total, 0, business_day from ph.sale_returns
  )
  select coalesce(sum(amount), 0) as total, coalesce(sum(n), 0) as n, count(distinct business_day) as days
  from m where date_trunc('month', business_day) = date_trunc('month', ph.business_day());
grant select on ms_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.month_sales()$$, 'مش مسموح', 'الصيدلي مايشوفش مبيعات الشهر');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.month_sales() ->> 'total')::numeric, (select total from ms_t), 'مجموع الشهر = الفواتير ناقص المرتجعات');
select tst.eq((ph.month_sales() ->> 'n')::numeric, (select n from ms_t)::numeric, 'وعدد فواتير البيع');
select tst.eq((ph.month_sales() ->> 'active_days')::bigint, (select days from ms_t), 'والأيام اللي فيها حركة');
select tst.eq((ph.month_sales(p_kind => 'cash') ->> 'total')::numeric + (ph.month_sales(p_kind => 'credit') ->> 'total')::numeric,
              (select total from ms_t), 'نقدي + آجل = الكل');
select tst.eq(ph.month_sales(2001, 3) -> 'days', '[]'::jsonb, 'شهر من غير مبيعات');
select tst.eq((ph.month_sales(2001, 3) ->> 'total')::numeric, 0::numeric, 'ومجموعه صفر');
select tst.fails($$select ph.month_sales(p_kind => 'x')$$, 'مش معروف', 'نوع مش معروف');
select tst.fails($$select ph.month_sales(2026, 13)$$, 'غلط', 'شهر 13');
reset role;
drop table ms_t;

-- «فجوات الترقيم»: أجزا مابيمسحش، فالدفتر سليم من غير فجوات. رقم اتاخد ومستنده مش موجود = فجوة، وتذاكر فارما فلاي اللي ضاعت جنبها
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.number_gaps()$$, 'مش مسموح', 'الصيدلي مايشوفش فجوات الترقيم');
select tst.eq(ph.gap_alert(), null::jsonb, 'ولا تنبيهها');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.number_gaps() -> 'counts', '{"sale": 0, "return": 0}'::jsonb, 'الدفتر من غير فجوات');
select tst.eq(ph.gap_alert(), '{"agza": 0, "pf_week": 0}'::jsonb, 'والتنبيه صفر');
reset role;
create temp table gap_t as
  select (select max(no) from ph.sales where no like 'S-' || extract(year from ph.business_day()) || '-%') as last_sale,
         (select min(no) from ph.sale_returns where no like 'SR-' || extract(year from ph.business_day()) || '-%') as first_ret;
grant select on gap_t to authenticated;
-- رقمين بيع اتاخدوا من العدّاد ومستندهم مش موجود، وأول مرتجع في السنة اتشال من الترقيم
update ph.doc_counters set last_no = last_no + 2 where doc_type = 'S' and year = extract(year from ph.business_day());
update ph.sale_returns set no = 'SR-1999-000001' where no = (select first_ret from gap_t);
insert into ph.pf_ticket_gaps (gap_from, gap_to, before_at, after_at) values
  (5001, 5001, now() - interval '1 day 2 minutes', now() - interval '1 day'), (4001, 4002, '2022-01-01 10:00+02', '2022-01-01 10:30+02');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.number_gaps() -> 'counts', '{"sale": 2, "return": 1}'::jsonb, 'رقمين بيع ورقم مرتجع ناقصين');
select tst.eq((select concat_ws(' / ', g ->> 'from', g ->> 'to', g ->> 'before_no' = (select last_sale from gap_t), coalesce(g ->> 'after_no', '-'))
               from jsonb_array_elements(ph.number_gaps() -> 'agza') g where g ->> 'kind' = 'sale'),
              (select (split_part(last_sale, '-', 3)::int + 1) || ' / ' || (split_part(last_sale, '-', 3)::int + 2) || ' / t / -' from gap_t),
              'البيع: الرقمين بعد آخر فاتورة، واللي قبلهم آخر فاتورة ومفيش بعدهم');
select tst.eq((select g ->> 'from' || '-' || (g ->> 'to') from jsonb_array_elements(ph.number_gaps() -> 'agza') g where g ->> 'kind' = 'return'), '1-1',
              'المرتجع: أول رقم في السنة');
select tst.eq((select string_agg(g ->> 'from' || '-' || (g ->> 'to'), ',') from jsonb_array_elements(ph.number_gaps() -> 'pf') g), '5001-5001,4001-4002',
              'تذاكر فارما فلاي: الأحدث الأول');
select tst.eq((ph.number_gaps() ->> 'pf_missing')::int, 3, 'و3 تذاكر ضاعت');
select tst.eq(ph.gap_alert(), '{"agza": 3, "pf_week": 1}'::jsonb, 'التنبيه: 3 أرقام في أجزا وتذكرة فارما فلاي الأسبوع ده');
select tst.fails($$select * from ph.pf_ticket_gaps$$, 'permission denied', 'الجدول نفسه مقفول');
reset role;
-- سنة قديمة (العدّاد أدّى 4 أرقام ومفيش ولا فاتورة): الشاشة بتبيّنها، والتنبيه (كل دخول) للسنة دي واللي قبلها بس
insert into ph.doc_counters (doc_type, branch_id, year, last_no) select 'S', min(id), 2001, 4 from ph.branches;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.number_gaps() -> 'counts' ->> 'sale', '6', 'السنة القديمة في الشاشة (4 أرقام زيادة)');
select tst.eq((select g ->> 'from' || '-' || (g ->> 'to') || ' ' || coalesce(g ->> 'before_no', '-') from jsonb_array_elements(ph.number_gaps() -> 'agza') g
               where (g ->> 'year')::int = 2001), '1-4 -', 'من أول السنة ومفيش قبلها');
select tst.eq(ph.gap_alert() ->> 'agza', '3', 'والتنبيه زي ما هو');
reset role;
delete from ph.doc_counters where doc_type = 'S' and year = 2001;
update ph.doc_counters set last_no = last_no - 2 where doc_type = 'S' and year = extract(year from ph.business_day());
update ph.sale_returns set no = (select first_ret from gap_t) where no = 'SR-1999-000001';
delete from ph.pf_ticket_gaps;
drop table gap_t;

-- «عرض أسعار»: ورقة للعميل بنفس حساب البيع (العلبة بسعرها والوحدة ÷ عددها لأقرب 5 قروش)، مابتحرّكش رصيد ولا فلوس ولا حساب عميل.
--   التعديل بيكتب السطور من جديد بنفس الرقم، ونفس الحفظ مرتين (client_uuid) = عرض واحد
create temp table qt_t as
  select (select coalesce(sum(qty_units), 0) from ph.stock_balances) as stock, (select count(*) from ph.stock_moves) as moves,
         (select count(*) from ph.party_ledger) as ledger, (select id from ph.customers where phone = '201000000009') as cust;
grant select on qt_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select (ph.save_quote(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000001', 'customer_id', (select cust from qt_t), 'discount', 5,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 2, 'units', 1), jsonb_build_object('item_id', 600, 'packs', 1),
                              jsonb_build_object('item_id', 1, 'packs', 1, 'price', 12.5)))) ->> 'id')::bigint as qid \gset
select tst.eq((select concat_ws(' / ', q ->> 'subtotal', q ->> 'discount', q ->> 'total', q ->> 'customer') from ph.quote_get(:qid) q),
              '137.50 / 5.00 / 132.50 / عميل تجربة', 'الكاشير عمل عرض: علبتين وشريط (70) + شراب (55، سعره بعد فاتورة الشرا فوق) + صنف بسعره (12.5) ناقص خصم 5');
select tst.eq((select string_agg(l ->> 'line_total', ',') from jsonb_array_elements(ph.quote_get(:qid) -> 'lines') l), '70.00,55.00,12.50', 'قيمة كل سطر زي البيع');
select tst.eq((ph.quote_get(:qid) ->> 'no') like 'QT-%', true, 'رقمه QT-السنة-مسلسل');
select tst.eq(ph.quote_get(:qid) ? 'address', true, 'عنوان العميل راجع مع العرض');
select tst.eq(ph.save_quote(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000001', 'lines', '[{"item_id": 500, "packs": 1}]'::jsonb)) ->> 'repeat',
              'true', 'نفس الحفظ مرتين = عرض واحد');
select ph.save_quote(jsonb_build_object('id', :qid, 'client_uuid', '44444444-0000-0000-0000-000000000002', 'customer_name', ' زبون من غير كارت ',
  'lines', '[{"item_id": 600, "packs": 3}]'::jsonb));
select tst.eq((select concat_ws(' / ', q ->> 'total', q ->> 'customer', jsonb_array_length(q -> 'lines')) from ph.quote_get(:qid) q), '165.00 / زبون من غير كارت / 1',
              'التعديل: نفس الرقم واسم مكتوب وسطوره من جديد');
select tst.eq(jsonb_array_length(ph.quote_list('{}')), 1, 'البحث: عرض واحد');
select tst.eq(ph.quote_list('{"q": "زبون"}') -> 0 ->> 'lines', '1', 'البحث باسم العميل');
select tst.eq(jsonb_array_length(ph.quote_list('{"from": "2001-01-01", "to": "2001-01-31"}')), 0, 'شهر من غير عروض');
select tst.eq(ph.save_quote('{"lines": [{"item_id": 600, "packs": 1, "price": 1}]}') ->> 'total', '55.00', 'سعر الصنف العادي من الدفتر مش من الشاشة');
select tst.fails($$select ph.save_quote('{"lines": []}')$$, 'مفيش أصناف', 'عرض فاضي');
select tst.fails($$select ph.save_quote('{"discount": 100, "lines": [{"item_id": 600, "packs": 1}]}')$$, 'الخصم أكبر', 'خصم أكبر من الاجمالي');
select tst.fails($$select ph.save_quote('{"lines": [{"item_id": 1, "packs": 1}]}')$$, 'اكتب السعر', 'صنف من غير سعر لازم سعره');
select tst.fails($$select ph.save_quote('{"lines": [{"item_id": 500, "packs": 0}]}')$$, 'اكتب الكمية', 'من غير كمية');
select tst.fails($$select ph.save_quote('{"id": 999999, "lines": [{"item_id": 500, "packs": 1}]}')$$, 'مش موجود', 'تعديل عرض مش موجود');
select tst.fails($$select * from ph.quotes$$, 'permission denied', 'جدول العروض مقفول (من الدوال بس)');
reset role;
select tst.eq((select coalesce(sum(qty_units), 0) from ph.stock_balances), (select stock from qt_t), 'العرض مابيحرّكش رصيد');
select tst.eq((select count(*) from ph.stock_moves), (select moves from qt_t), 'ولا حركة مخزن');
select tst.eq((select count(*) from ph.party_ledger), (select ledger from qt_t), 'ولا حساب عميل');
delete from ph.quotes;
drop table qt_t;

-- «عمليات تبادل البضائع» (Ctrl+K): الدخول بيزوّد الرصيد على صلاحيته، والخروج من الصلاحية اللي اتختارت ومايعدّيش الموجود.
--   الانهاء بالفرق: موجب على الخزنة = داخل. للمالك والمدير بس
create temp table xc_t as
  select (select count(*) from ph.money_moves) as money, (select id from ph.cash_accounts where name = 'الخزنة') as acc,
         to_char(current_date + 400, 'YYYY-MM') as m;
grant select on xc_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.save_exchange('{"name": "x"}')$$, 'مش مسموح', 'الصيدلي مايفتحش عملية تبادل');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select (ph.save_exchange('{"name": " صيدلية تجربة "}') ->> 'id')::bigint as xid \gset
select tst.eq(ph.exchange_list() -> 0 ->> 'name', 'صيدلية تجربة', 'عملية جديدة بالاسم من غير المسافات');
select ph.save_exchange(jsonb_build_object('id', :xid, 'name', 'صيدلية التجربة'));
select tst.eq(ph.exchange_list() -> 0 ->> 'name', 'صيدلية التجربة', 'تعديل الاسم');
select tst.fails($$select ph.save_exchange('{"name": "  "}')$$, 'اكتب اسم', 'من غير اسم');
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000001', 'exchange_id', :xid, 'direction', 'in',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 3, 'expiry', (select m from xc_t))))) ->> 'total',
  '165.00', 'دخول بضائع: 3 علب شراب × 55');
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000001', 'exchange_id', :xid, 'direction', 'in',
  'lines', '[{"item_id": 600, "packs": 9}]'::jsonb)) ->> 'repeat', 'true', 'نفس الحفظ مرتين = مستند واحد');
select tst.fails(format($$select ph.save_exchange_doc(jsonb_build_object('exchange_id', %s, 'direction', 'in', 'lines', '[{"item_id": 600, "packs": 1}]'::jsonb))$$, :xid),
  'اكتبه', 'الدخول لصنف ليه صلاحية لازم الصلاحية');
-- الكارت «مالوش صلاحية» وعنده تشغيلة قديمة بتاريخ: علامة الكارت هي اللي بتمشي (202612250500). في transaction بيترجع
reset role;
begin;
update ph.items set has_expiry = false where id = 600;
set role authenticated;
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-0000000000e1', 'exchange_id', :xid, 'direction', 'in',
  'lines', '[{"item_id": 600, "packs": 1}]'::jsonb)) ->> 'total', '55.00', 'الدخول لصنف كارته مالوش صلاحية: من غير تاريخ');
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-0000000000e2', 'exchange_id', :xid, 'direction', 'out',
  'lines', '[{"item_id": 600, "packs": 1}]'::jsonb)) ->> 'total', '55.00', 'وبيخرج تاني');
rollback;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format($$select ph.save_exchange_doc(jsonb_build_object('exchange_id', %s, 'direction', 'out',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 4, 'expiry', '%s'))))$$, :xid, (select m from xc_t)),
  'أكتر من الموجود', 'الخروج مايعدّيش الموجود في الصلاحية');
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000002', 'exchange_id', :xid, 'direction', 'out',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 1, 'price', 1, 'expiry', (select m from xc_t))))) ->> 'total',
  '55.00', 'خروج بضائع: علبة بسعر الصنف من الدفتر مش من الشاشة');
select tst.eq((select concat_ws(' / ', x ->> 'name', jsonb_array_length(x -> 'out'), jsonb_array_length(x -> 'in'), x #>> '{in,0,total}')
               from ph.exchange_moves(:xid) x), 'صيدلية التجربة / 1 / 1 / 165.00', 'حركة العملية: مستند خارج ومستند داخل');
select tst.eq((select concat_ws(' ', d ->> 'direction', d #>> '{lines,0,packs}', d #>> '{lines,0,expiry}')
               from ph.exchange_doc((ph.exchange_moves(:xid) #>> '{out,0,id}')::bigint) d),
              'out 1.00 ' || (select m from xc_t), '«متابعة»: سطور المستند بالصلاحية');
select tst.fails(format($$select ph.delete_exchange(%s)$$, :xid), 'عليها حركة', 'عملية عليها بضاعة ماتتمسحش');
select tst.fails(format($$select ph.finish_exchange(jsonb_build_object('id', %s, 'in_discount', 200))$$, :xid), 'أكبر من قيمته', 'خصم أكبر من القيمة');
select tst.eq(ph.finish_exchange(jsonb_build_object('id', :xid, 'out_discount', 5, 'in_discount', 15, 'account_id', (select acc from xc_t))) ->> 'difference',
  '-100.00', 'الانهاء: (55 − 5) − (165 − 15) = −100 على الخزنة');
select tst.eq((select concat_ws(' ', settled, difference) from (select (x ->> 'settled') as settled, x ->> 'difference' as difference
               from ph.exchange_moves(:xid) x) z), 'true -100.00', 'واتقفلت بالفرق');
select tst.fails(format($$select ph.save_exchange_doc(jsonb_build_object('exchange_id', %s, 'direction', 'in', 'lines', '[{"item_id": 500, "packs": 1}]'::jsonb))$$, :xid),
  'اتقفلت', 'العملية المقفولة مابيدخلهاش بضاعة');
select tst.fails(format($$select ph.finish_exchange(jsonb_build_object('id', %s))$$, :xid), 'قبل كده', 'ولا تتقفل مرتين');
select (ph.save_exchange('{"name": "عملية فاضية"}') ->> 'id')::bigint as xid2 \gset
select tst.fails(format($$select ph.finish_exchange(jsonb_build_object('id', %s))$$, :xid2), 'امسحها', 'عملية من غير حركة ماتتقفلش');
select tst.eq(ph.delete_exchange(:xid2) ->> 'deleted', :xid2::text, 'والفاضية تتمسح');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.exchange_moves(%s)$$, :xid), 'مش مسموح', 'الكاشير مايشوفش التبادل');
select tst.fails($$select * from ph.exchange_docs$$, 'permission denied', 'جداول التبادل مقفولة (من الدوال بس)');
reset role;
select tst.eq((select sum(sb.qty_units) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
               where sb.item_id = 600 and to_char(b.expiry, 'YYYY-MM') = (select m from xc_t)), 2::numeric, 'الرصيد على الصلاحية: 3 دخلوا − 1 خرج');
select tst.eq((select string_agg(qty_units::text, ',' order by id) from ph.stock_moves where doc_type = 'exchange'), '3.00,-1.00', 'وحركتين «تبادل» في دفتر المخزن');
select tst.eq((select concat_ws(' ', count(*), sum(amount), min(note)) from ph.money_moves where doc_type = 'exchange'),
              '1 -100.00 تبادل بضائع: صيدلية التجربة', 'والفرق خرج من الخزنة');
-- النقل من فارما فلاي: للعرض بس (من غير حركة مخزن)
insert into stage.exchanges (code, name, settled, in_discount, out_discount) values (71, 'مكان قديم تجربة', true, 0, 0);
insert into stage.exchange_docs (code, exchange_code, direction, at, total) values (9001, 71, 'out', '2020-05-01 10:00', 60), (9002, 71, 'in', '2020-05-02 11:00', -30);
insert into stage.exchange_lines (doc_code, line_no, item_code, packs, units, price, expiry) values
  (9001, 1, 500, 2, 0, 30, '2021-01-31'), (9002, 1, 500, -1, 0, 30, null), (9002, 2, 999999, -1, 0, 5, null);
select tst.eq((select concat_ws(' ', x ->> 'operations', x ->> 'docs', x ->> 'lines_skipped') from ph.import_exchanges() x), '1 2 1', 'النقل: عملية بمستندين، وسطر صنفه مش موجود اتساب');
select tst.eq((select concat_ws(' ', e.settled, d.total, d.no) from ph.exchanges e join ph.exchange_docs d on d.exchange_id = e.id
               where e.pf_code = 71 and d.direction = 'in'), 't 30.00 PFX-9002', 'الدخول بالموجب ورقمه من فارما فلاي');
select tst.eq((select count(*) from ph.stock_moves where doc_type = 'exchange'), 2::bigint, 'ومن غير حركة مخزن جديدة');
select tst.eq((select concat_ws(' ', x ->> 'operations', x ->> 'docs') from ph.import_exchanges() x), '0 0', 'النقل مرتين مابيكررش');
truncate stage.exchanges, stage.exchange_docs, stage.exchange_lines;
drop table xc_t;

-- «حجز بضائع من عميل»: العربون بيدخل درج الكاش (وتعديله بفرقه)، «تسليم» = فاتورة بيع كاش والعربون بيتخصم من الدرج،
--   «إلغاء» = العربون بيرجع. الحجز المقفول مابيتعدّلش. كله في transaction بيترجع: التسليم بيعمل فاتورة بيع، والفحوص اللي بعده بتعد المبيعات
begin;
create temp table rs_t as
  select (select account_id from ph.payment_methods where code = 'cash') as acc,
         (select coalesce(sum(amount), 0) from ph.money_moves where account_id = (select account_id from ph.payment_methods where code = 'cash')) as bal,
         (select id from ph.customers where phone = '201000000009') as cust,
         (select coalesce(sum(qty_units), 0) from ph.stock_balances where item_id = 600) as stock;
grant select on rs_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select (ph.save_reservation(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000001', 'customer_name', 'زبون الحجز', 'deposit', 20,
  'lines', '[{"item_id": 600, "packs": 1}]'::jsonb)) ->> 'id')::bigint as rid \gset
select tst.eq((select concat_ws(' / ', r ->> 'total', r ->> 'deposit', r ->> 'customer', r ->> 'status') from ph.reservation_get(:rid) r),
              '55.00 / 20.00 / زبون الحجز / open', 'الكاشير حجز علبة شراب (55) بعربون 20 لزبون من غير كارت');
select tst.eq((ph.reservation_get(:rid) ->> 'no') like 'RS-%', true, 'رقمه RS-السنة-مسلسل');
select tst.eq(ph.save_reservation(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000001', 'customer_name', 'x',
  'lines', '[{"item_id": 600, "packs": 1}]'::jsonb)) ->> 'repeat', 'true', 'نفس الحفظ مرتين = حجز واحد');
select ph.save_reservation(jsonb_build_object('id', :rid, 'client_uuid', '66666666-0000-0000-0000-000000000002', 'customer_name', 'زبون الحجز',
  'deposit', 30, 'note', 'يعدّي بكرة', 'lines', '[{"item_id": 600, "packs": 1}]'::jsonb));
select tst.eq((select concat_ws(' / ', r ->> 'deposit', r ->> 'note') from ph.reservation_get(:rid) r), '30.00 / يعدّي بكرة', 'التعديل: العربون بقى 30');
select tst.fails($$select ph.save_reservation('{"customer_name": "زبون", "deposit": 60, "lines": [{"item_id": 600, "packs": 1}]}')$$, 'أكبر من اجمالى',
  'العربون أكبر من اجمالى الاصناف');
select tst.fails($$select ph.save_reservation('{"lines": [{"item_id": 600, "packs": 1}]}')$$, 'اكتب اسم العميل', 'حجز من غير عميل');
select tst.fails($$select ph.save_reservation('{"customer_name": "زبون", "lines": []}')$$, 'مفيش أصناف', 'حجز فاضي');
select tst.eq(jsonb_array_length(ph.reservation_list('{"from": "2001-01-01", "to": "2001-01-31"}')), 1, 'المفتوح بيظهر في البحث في أي تاريخ');
select tst.fails(format($$select ph.cancel_reservation('{"id": %s}')$$, :rid), 'مش مسموح', 'الكاشير مايلغيش حجز');
select tst.eq((select concat_ws(' ', d ->> 'total', d ->> 'deposit', d ->> 'collect', (d ->> 'sale_no') like 'S-%')
               from ph.deliver_reservation(jsonb_build_object('id', :rid, 'client_uuid', '66666666-0000-0000-0000-000000000003')) d),
              '55.00 30.00 25.00 t', 'التسليم: فاتورة بيع 55 وبيتحصّل 25 بس (بعد العربون)');
select tst.eq(ph.deliver_reservation(jsonb_build_object('id', :rid, 'client_uuid', '66666666-0000-0000-0000-000000000003')) ->> 'repeat', 'true',
              'نفس التسليم مرتين = فاتورة واحدة');
select tst.fails(format($$select ph.deliver_reservation('{"id": %s}')$$, :rid), 'قبل كده', 'ومايتسلّمش تاني');
select tst.fails(format($$select ph.save_reservation('{"id": %s, "customer_name": "x", "lines": [{"item_id": 600, "packs": 2}]}')$$, :rid), 'اتسلّم',
  'الحجز اللي اتسلّم مايتعدّلش');
select tst.eq(ph.reservation_get(:rid) ->> 'status', 'delivered', 'وحالته «اتسلّم»');
select (ph.save_reservation(jsonb_build_object('customer_id', (select cust from rs_t), 'deposit', 20, 'lines', jsonb_build_array(
  jsonb_build_object('item_id', 500, 'packs', 2, 'units', 1), jsonb_build_object('item_id', 1, 'packs', 1, 'price', 12.5)))) ->> 'id')::bigint as rid2 \gset
select tst.eq((select concat_ws(' / ', r ->> 'total', r ->> 'customer') from ph.reservation_get(:rid2) r), '82.50 / عميل تجربة',
              'حجز بكارت العميل: علبتين وشريط (70) + صنف بسعره (12.5)');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.cancel_reservation(jsonb_build_object('id', :rid2)) ->> 'refund', '20.00', 'الصيدلي لغى الحجز: العربون رجع');
select tst.fails(format($$select ph.cancel_reservation('{"id": %s}')$$, :rid2), 'قبل كده', 'ومايتلغيش مرتين');
select tst.fails(format($$select ph.deliver_reservation('{"id": %s}')$$, :rid2), 'اتلغى', 'ولا يتسلّم بعد ما اتلغى');
select tst.fails(format($$select ph.cancel_reservation('{"id": %s}')$$, :rid), 'اتسلّم', 'اللي اتسلّم مايتلغيش من هنا');
select tst.fails($$select * from ph.reservations$$, 'permission denied', 'جدول الحجز مقفول (من الدوال بس)');
reset role;
select tst.eq((select string_agg(amount::text, ',' order by id) from ph.money_moves where doc_type = 'reservation'), '20.00,10.00,-30.00,20.00,-20.00',
              'الدرج: عربون 20 + تعديل 10 − خصمه عند التسليم + عربون 20 − رجوعه');
select tst.eq((select coalesce(sum(amount), 0) from ph.money_moves where account_id = (select acc from rs_t)) - (select bal from rs_t), 55.00::numeric,
              'والدرج زاد 55 بس = قيمة اللي اتباع (30 عربون + 25 ساعة التسليم)');
select tst.eq((select concat_ws(' ', s.total, s.paid, s.note like 'تسليم حجز RS-%') from ph.sales s join ph.reservations r on r.sale_id = s.id where r.id = :rid),
              '55.00 55.00 t', 'فاتورة البيع متسجلة على الحجز');
select tst.eq((select coalesce(sum(qty_units), 0) from ph.stock_balances where item_id = 600), (select stock from rs_t) - 1, 'والعلبة طلعت من الرصيد');
rollback;

-- «عروض وتخفيضات»: وقت العرض الصنف بيتباع بقيمته × (1 − النسبة) والنسبة على سطر البيع. للمالك والمدير. الصنف في عرض واحد في نفس الوقت.
--   في transaction بيترجع: البيع بيعمل فواتير، والفحوص اللي بعده بتعد المبيعات
begin;
create temp table of_t as
  select to_char(now() at time zone 'Africa/Cairo' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI') as f,
         to_char(now() at time zone 'Africa/Cairo' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI') as t,
         to_char(now() at time zone 'Africa/Cairo' + interval '5 days', 'YYYY-MM-DD"T"HH24:MI') as f2,
         to_char(now() at time zone 'Africa/Cairo' + interval '9 days', 'YYYY-MM-DD"T"HH24:MI') as t2;
grant select on of_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'x', 'pct', 10, 'from', '%s', 'to', '%s', 'items', '[600]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'مش مسموح', 'الصيدلي مايعملش عرض');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select (ph.save_offer(jsonb_build_object('client_uuid', '77777777-0000-0000-0000-000000000001', 'name', ' عرض الشتا ', 'pct', 10,
  'from', (select f from of_t), 'to', (select t from of_t), 'items', '[600]'::jsonb)) ->> 'id')::bigint as oid \gset
select tst.eq((select concat_ws(' / ', o ->> 'name', o ->> 'pct', o ->> 'state', o #>> '{items,0,price}', o #>> '{items,0,after}') from ph.offer_get(:oid) o),
              'عرض الشتا / 10.00 / running / 55.00 / 49.50', 'عرض 10٪ على الشراب (55 ← 49.50) شغال من ساعة');
select tst.eq(ph.save_offer(jsonb_build_object('client_uuid', '77777777-0000-0000-0000-000000000001', 'name', 'x', 'pct', 50,
  'from', (select f from of_t), 'to', (select t from of_t), 'items', '[500]'::jsonb)) ->> 'repeat', 'true', 'نفس «ابدأ» مرتين = عرض واحد');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'تاني', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[600]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'عليه عرض «عرض الشتا»', 'الصنف مايبقاش في عرضين في نفس الوقت');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'x', 'pct', 100, 'from', '%s', 'to', '%s', 'items', '[500]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'نسبة الخصم', 'نسبة 100٪ مرفوضة');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'x', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[500]'::jsonb))$$,
  (select t from of_t), (select f from of_t)), 'بعد من تاريخ', 'الى قبل من');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'x', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[1]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'بيتكتب ساعة البيع', '«أصناف متنوعة» مايدخلش عرض');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', ' ', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[500]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'اكتب بيان العرض', 'من غير بيان');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('name', 'x', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[]'::jsonb))$$,
  (select f from of_t), (select t from of_t)), 'مفيش أصناف', 'عرض فاضي');
select tst.eq(jsonb_array_length(ph.offer_list('{}')), 1, '«عروض خصومات»: العرض الشغال');
select tst.eq(coalesce(ph.offer_list('{}') -> 0 ->> 'user', '') <> '', true, 'وفيه «المستخدم» اللي عمله (زي فارما فلاي)');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.offer_list('{}')$$, 'مش مسموح', 'الكاشير مايفتحش العروض');
select tst.eq(concat_ws(' / ', ph.pos_item('600') ->> 'offer', ph.pos_item('600') ->> 'offer_name', ph.pos_item('500') ->> 'offer'), '10.00 / عرض الشتا / 0',
              'شاشة البيع بتعرف العرض على الشراب بس');
select (ph.post_sale('{"client_uuid": "77777777-0000-0000-0000-000000000011", "lines": [{"item_id": 600, "packs": 2, "offer": 10}],
  "payments": [{"method": "cash", "amount": 99}]}') ->> 'sale_id')::bigint as osale \gset
reset role;
select tst.eq((select concat_ws(' ', s.total, (select string_agg(distinct sl.offer_pct::text, ',') from ph.sale_lines sl where sl.sale_id = s.id))
               from ph.sales s where s.id = :osale), '99.00 10.00', 'البيع: علبتين 110 − 10٪ = 99، والنسبة على السطر');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.post_sale('{"client_uuid": "77777777-0000-0000-0000-000000000012", "lines": [{"item_id": 600, "packs": 1, "offer": 0}],
  "payments": [{"method": "cash", "amount": 55}]}')$$, 'العرض على', 'الشاشة حسبت من غير العرض: الدفتر بيقول');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «متابعة المبيعات»: خصم الأصناف = قيمة السطور قبل العرض − بعده (110 − 99)، ونسبة الصنف على السطر
select tst.eq((select (x ->> 'items_discount')::numeric from jsonb_array_elements(ph.sales_follow('{"kind":"cash","limit":5000}') -> 'rows') x
               where x ->> 'kind' = 'sale' and (x ->> 'id')::bigint = :osale), 11.00::numeric, 'متابعة المبيعات: خصم الأصناف 11');
select tst.eq(ph.sale_follow_detail('sale', :osale) #>> '{lines,0,offer_pct}', '10.00', 'ونسبة خصم الصنف 10٪ على السطر');
select tst.eq(ph.stop_offer(jsonb_build_object('id', :oid)) ->> 'name', 'عرض الشتا', '«إيقاف العرض»');
select tst.fails(format($$select ph.stop_offer('{"id": %s}')$$, :oid), 'قبل كده', 'ومايتوقفش مرتين');
select tst.fails(format($$select ph.save_offer(jsonb_build_object('id', %s, 'name', 'x', 'pct', 5, 'from', '%s', 'to', '%s', 'items', '[600]'::jsonb))$$,
  :oid, (select f from of_t), (select t from of_t)), 'اتوقف', 'العرض اللي اتوقف مايتعدّلش');
select tst.eq(ph.pos_item('600') ->> 'offer', '0', 'وبعد الإيقاف الشراب بسعره');
select tst.eq(ph.post_sale('{"client_uuid": "77777777-0000-0000-0000-000000000013", "lines": [{"item_id": 600, "packs": 1}],
  "payments": [{"method": "cash", "amount": 55}]}') ->> 'total', '55.00', 'والبيع بالسعر كامل');
select (ph.save_offer(jsonb_build_object('name', 'عرض جاي', 'pct', 20, 'from', (select f2 from of_t), 'to', (select t2 from of_t), 'items', '[600, 500]'::jsonb)) ->> 'id')::bigint as oid2 \gset
select tst.eq((select string_agg(x ->> 'state', ',' order by x ->> 'name') from jsonb_array_elements(ph.offer_list('{}')) x), 'soon',
              'العرض اللي لسه هيبدأ في القايمة، واللي اتوقف لأ');
select tst.eq((select string_agg(x ->> 'state', ',') from jsonb_array_elements(ph.offer_list('{"old": true}')) x), 'stopped', 'واللي اتوقف في «اللي خلصت»');
select tst.eq(ph.pos_item('500') ->> 'offer', '0', 'العرض اللي لسه مابدأش مالوش أثر دلوقتي');
select ph.save_offer(jsonb_build_object('id', :oid2, 'name', 'عرض جاي', 'pct', 20, 'from', (select f from of_t), 'to', (select t2 from of_t), 'items', '[600]'::jsonb));
select tst.eq((select concat_ws(' / ', o ->> 'state', jsonb_array_length(o -> 'items'), o #>> '{items,0,after}') from ph.offer_get(:oid2) o), 'running / 1 / 44.00',
              'التعديل: بدأ من دلوقتي على صنف واحد (55 ← 44)');
reset role;
-- تسليم حجز صنفه عليه عرض: الفاتورة بالعرض والكاش بقيمتها
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select (ph.save_reservation('{"customer_name": "زبون العرض", "lines": [{"item_id": 600, "packs": 1}]}') ->> 'id')::bigint as orid \gset
select tst.eq((select concat_ws(' ', d ->> 'total', d ->> 'collect') from ph.deliver_reservation(jsonb_build_object('id', :orid)) d), '44.00 44.00',
              'تسليم حجز علبة عليها عرض 20٪: الفاتورة 44');
select tst.fails($$select * from ph.offers$$, 'permission denied', 'جدول العروض مقفول (من الدوال بس)');
reset role;
rollback;

-- «الأصناف سريعة البيع»: 6 صفحات × 36 خانة. القراية لكل اللي بيبيع، والتعديل للمالك والمدير
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(jsonb_array_length(ph.quick_grid() -> 'pages'), 6, '6 صفحات');
select tst.fails($$select ph.quick_set(1, 0, 0, '500')$$, 'مش مسموح', 'الصيدلي مايغيرش الأزرار');
select tst.fails($$select ph.quick_page_name(1, 'أقراص')$$, 'مش مسموح', 'ولا أسامي الصفحات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.quick_set(1, 0, 0, '500', 'زرار تجربة') #>> '{items,0,label}'), 'زرار تجربة', 'صنف في أول خانة باسم زرار');
select tst.eq((ph.quick_set(1, 0, 0, '500') #>> '{items,0,label}'), (select name_en from ph.items where id = 500), 'من غير اسم = اسم الصنف، والخانة بتتبدل مابتتكررش');
select tst.eq(jsonb_array_length(ph.quick_set(2, 5, 5, '500') -> 'items'), 2, 'نفس الصنف في خانة تانية');
select tst.eq(jsonb_array_length(ph.quick_set(2, 5, 5) -> 'items'), 1, '«مسح» الخانة');
select tst.fails($$select ph.quick_set(7, 0, 0, '500')$$, 'مش مظبوطة', 'صفحة 7 مفيش');
select tst.fails($$select ph.quick_set(1, 6, 0, '500')$$, 'مش مظبوطة', 'صف 7 مفيش');
select tst.fails($$select ph.quick_set(1, 0, 0, '999999999')$$, 'مفيش صنف', 'كود مش موجود');
select tst.eq((ph.quick_page_name(1, ' أقراص ') #>> '{pages,0,name}'), 'أقراص', 'اسم الفئة');
select tst.fails($$select ph.quick_page_name(1, '  ')$$, 'اكتب اسم الفئة', 'اسم فاضي');
select tst.fails($$select ph.import_quick_items()$$, 'permission denied', 'النقل مش متاح من البرنامج');
reset role;
-- «بدائل الأصناف»: الاسم العلمى وأصنافه. القراية لكل اللي بيبيع، والتعديل للمالك والمدير والصيدلي
create temp table sc_t (id bigint);
grant select, insert on sc_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
insert into sc_t select (ph.sci_save(null, ' Testamol ') ->> 'id')::bigint;
select tst.eq((ph.sci_list() #>> '{0,name}'), 'Testamol', 'الصيدلي يضيف اسم علمى');
select tst.fails($$select ph.sci_save(null, 'testamol')$$, 'متسجل قبل كده', 'نفس الاسم مايتكررش');
select tst.fails($$select ph.sci_save(null, 'a')$$, 'اكتب الاسم', 'اسم قصير');
select tst.eq(jsonb_array_length(ph.sci_item_set((select id from sc_t), '500', 500)), 1, 'صنف تحت الاسم بتركيزه');
select tst.eq((ph.sci_item_set((select id from sc_t), '500', 250) #>> '{0,concentration}')::numeric, 250::numeric, 'نفس الصنف: التركيز بيتعدل مابيتكررش');
select tst.eq((ph.sci_list() #>> '{0,n}')::int, 1, 'والقايمة بتعد أصنافه');
select tst.fails($$select ph.sci_item_set((select id from sc_t), '999999999')$$, 'مفيش صنف', 'كود مش موجود');
select tst.fails($$select ph.sci_item_set((select id from sc_t), '500', -1)$$, 'أكبر من صفر', 'تركيز سالب');
select tst.eq(jsonb_array_length(ph.sci_item_set((select id from sc_t), '500', null, true)), 0, 'شيله من تحت الاسم');
select tst.eq(jsonb_array_length(ph.sci_delete((select id from sc_t))), 0, 'حذف الاسم');
select tst.fails($$select ph.sci_delete((select id from sc_t))$$, 'مش موجود', 'ومايتحذفش مرتين');
select tst.fails($$select ph.import_sci_names()$$, 'permission denied', 'النقل مش متاح من البرنامج');
reset role;
drop table sc_t;

-- «التصنيفات» و«بيانات المخازن» و«معدل الاستهلاك»: الكاشير يشوف من غير تعديل ولا تكلفة ولا قيمة المخزون
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(jsonb_typeof(ph.cat_list('sub')), 'array', 'الكاشير يشوف التصنيفات');
select tst.eq(jsonb_typeof(ph.store_list()), 'array', 'والمخازن');
select tst.fails($$select ph.cat_save('sub', null, 'تجربة كاشير')$$, 'مش مسموح', 'ومايضيفش تصنيف');
select tst.fails($$select ph.cat_move(1, 2)$$, 'مش مسموح', 'ولا يحوّل أصناف');
select tst.fails($$select ph.store_save(null, 'تجربة كاشير')$$, 'مش مسموح', 'ولا مخزن');
select tst.fails($$select ph.store_value()$$, 'مش مسموح', 'ولا قيمة المخزون');
select tst.eq((select r ->> 'cost' from ph.item_consumption(500) r), null, 'ويشوف الاستهلاك من غير التكلفة');
select tst.fails($$select ph.import_item_groups()$$, 'permission denied', 'النقل مش متاح من البرنامج');
-- قايمة «أدوات»: الكاشير يكتب مذكرة ومهمة ويشوف الدليل، ومايعدلش ولا يمسح ولا «انهاء الكل»
select tst.eq(jsonb_array_length(ph.note_save('shift', null, 'مذكرة كاشير') -> 'list'), 1, 'الكاشير يضيف مذكرة');
select tst.eq(ph.task_add('مهمة كاشير') ->> 'body', 'مهمة كاشير', 'ومهمة');
select tst.eq(ph.task_done((select (x ->> 'id')::bigint from jsonb_array_elements(ph.task_list()) x limit 1), true), true, 'ويعلّم إنها خلصت');
-- زي فارما فلاي: اللي خلصت النهارده بتفضل في القايمة تحت المفتوحة، وبترجع لو اتشال التعليم
select tst.eq((select x ->> 'done' from jsonb_array_elements(ph.task_list()) x where x ->> 'body' = 'مهمة كاشير'), 'true', 'المهمة اللي خلصت النهارده لسه ظاهرة ومتعلّمة');
select tst.eq(ph.task_add('مهمة مفتوحة') ->> 'body', 'مهمة مفتوحة', 'مهمة مفتوحة بعد اللي خلصت');
select tst.eq((ph.task_list() -> 0 ->> 'body') || ' / ' || (ph.task_list() -> -1 ->> 'body'), 'مهمة مفتوحة / مهمة كاشير', 'المفتوحة فوق واللي خلصت تحت');
select tst.eq((select bool_and(not (a.x ->> 'done')::boolean or (b.x ->> 'done')::boolean) from jsonb_array_elements(ph.task_list()) with ordinality a (x, n)
  join jsonb_array_elements(ph.task_list()) with ordinality b (x, n) on b.n = a.n + 1), true, 'المفتوحة الأول وبعدها اللي خلصت');
select tst.eq(ph.task_done((select (x ->> 'id')::bigint from jsonb_array_elements(ph.task_list()) x where x ->> 'body' = 'مهمة كاشير'), false), false, 'ترجيع المهمة');
select tst.eq((select x ->> 'done' from jsonb_array_elements(ph.task_list()) x where x ->> 'body' = 'مهمة كاشير'), 'false', 'ورجعت مفتوحة');
select tst.fails(format($$select ph.note_save('shift', null, '%s')$$, repeat('م', 256)), 'لحد 255 حرف', 'الموضوع لحد 255 حرف زي فارما فلاي');
select tst.eq(ph.task_done((ph.task_add('مهمة قديمة خلصت') ->> 'id')::bigint, true), true, 'مهمة تانية خلصت');
reset role;
update ph.tasks set done_at = now() - interval '3 days' where body = 'مهمة قديمة خلصت';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.task_list()) x where x ->> 'body' = 'مهمة قديمة خلصت'), 0, 'واللي خلصت من أيام مابتظهرش');
select tst.eq(jsonb_typeof(ph.phone_list() -> 'people'), 'array', 'ويشوف دليل التليفونات');
select tst.fails($$select ph.note_save('shift', 1, 'تعديل')$$, 'مش مسموح', 'ومايعدلش مذكرة');
select tst.fails($$select ph.note_delete(1)$$, 'مش مسموح', 'ولا يمسحها');
select tst.fails($$select ph.task_done_all(1000000)$$, 'مش مسموح', 'ولا «انهاء الكل»');
select tst.fails($$select ph.phone_save(null, 'تجربة كاشير', '[]')$$, 'مش مسموح', 'ولا يزود في الدليل');
select tst.fails($$select ph.phone_kind_save(null, 'نوع كاشير')$$, 'مش مسموح', 'ولا يزود نوع تليفون');
select tst.fails($$select ph.import_tools()$$, 'permission denied', 'النقل مش متاح من البرنامج');
reset role;

-- قايمة «تقارير»: قراية بس. الأرقام بتتراجع على نفس الجداول، وكل تقرير فيه صلاحيته
create temp table rp_t as
  select (select coalesce(sum(total), 0) from ph.sale_returns) as returns,
         (select coalesce(sum(subtotal), 0) from ph.sales where status = 'posted') as subtotal,
         (select coalesce(sum(total), 0) from ph.purchase_invoices where status = 'posted')
         - (select coalesce(sum(total), 0) from ph.purchase_returns where status = 'posted') as bought,
         (select coalesce(sum(gross_profit), 0) from ph.v_sales_daily) as profit,
         (select coalesce(sum(amount), 0) from ph.money_moves) as money,
         (select coalesce(sum(qty_units), 0) from ph.stock_balances where item_id = 600) as units600;
grant select on rp_t to authenticated;
create temp view rp_all as select jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1) as p;
grant select on rp_all to authenticated;
-- «تقرير النواقص»: صنفين معلَّمين «نواقص عامة» وتحت حدهم
update ph.items set reorder_general = true, min_stock = 100000 where id in (500, 600);
create temp table rp_short as select
  round((coalesce((select sum(l.qty_units) from ph.sale_lines l join ph.sales s on s.id = l.sale_id where l.item_id = 500 and s.status = 'posted'), 0)
         - coalesce((select sum(qty_units) from ph.sale_return_lines where item_id = 500), 0)) / (select pack_parts from ph.items where id = 500)) as avg500,
  (select round(coalesce(sum(qty_units), 0) / (select pack_parts from ph.items where id = 600), 1) from ph.stock_balances where item_id = 600) as have600;
grant select on rp_short to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.report_sales('{}')$$, 'مش مسموح', 'الكاشير مايشوفش التقارير');
select tst.fails($$select ph.report_items()$$, 'مش مسموح', 'ولا تقرير الأصناف');
select tst.fails($$select ph.shortages('{"list":"general"}')$$, 'مش مسموح', 'ولا النواقص');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.report_profit('{}')$$, 'مش مسموح', 'الصيدلي مايشوفش الأرباح');
select tst.fails($$select ph.report_money('{}')$$, 'مش مسموح', 'ولا المصروفات');
select tst.fails($$select ph.report_stock('card')$$, 'مش مسموح', 'ولا قيمة المخزون');
select tst.fails($$select ph.report_purchases('{}')$$, 'مش مسموح', 'ولا المشتريات');
select tst.fails($$select ph.report_unsold(30)$$, 'مش مسموح', 'ولا «لم تباع»');
select tst.fails($$select ph.report_ratio(null)$$, 'مش مسموح', 'ولا المقارنة');
select tst.eq((select string_agg(x ->> 'code', ',' order by x ->> 'code') from jsonb_array_elements(ph.shortages('{"list":"general"}') -> 'rows') x), '500,600', 'النواقص (الصيدلي): المعلَّمين اللي تحت حدهم بس');
select tst.eq((select (x ->> 'avg')::numeric from jsonb_array_elements(ph.shortages('{"list":"general"}') -> 'rows') x where (x ->> 'code')::bigint = 500), (select avg500 from rp_short), 'المتوسط = مبيعات 30 يوم بالعلبة ناقص المرتجع');
select tst.eq((select concat_ws(' / ', (x ->> 'have')::numeric, (x ->> 'need')::numeric) from jsonb_array_elements(ph.shortages('{"list":"general"}') -> 'rows') x where (x ->> 'code')::bigint = 600),
              (select concat_ws(' / ', have600, round(greatest(1, -have600)::numeric, 1)) from rp_short), 'الموجود بالعلبة، والمطلوب أقل حاجة 1');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all)) -> 'rows') x),
              (select subtotal - returns from rp_t), 'تقرير المبيعات: الفواتير ناقص المرتجع');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"sales":false}') -> 'rows') x),
              (select -returns from rp_t), 'المرتجعات لوحدها بالسالب');
select tst.eq((select sum((x ->> 'remaining')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"paid":false}') -> 'rows') x),
              30::numeric, 'غير المسدد: الآجل بس');
select tst.eq(jsonb_array_length(ph.report_sales((select p from rp_all) || jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'))) -> 'rows'),
              1, 'عميل معين');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"item"}') -> 'rows') x),
              (select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"category"}') -> 'rows') x), 'بالأصناف = بفئة التصنيف');
-- زي فارما فلاي: «بالأصناف + مجمعة» و«مجمع للعملاء» نفس المجاميع، والوحدات أقل من أجزاء العلبة
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"item_sum"}') -> 'rows') x),
              (select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"item"}') -> 'rows') x), 'بالأصناف مجمعة = بالأصناف');
select tst.eq((select sum((x ->> 'remaining')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"customer"}') -> 'rows') x),
              (select sum((x ->> 'remaining')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all)) -> 'rows') x), 'مجمع للعملاء = الفواتير');
select tst.eq((select bool_and(abs((x ->> 'units')::numeric) < i.pack_parts and sign((x ->> 'units')::numeric) * sign((x ->> 'packs')::numeric) >= 0)
               from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"item"}') -> 'rows') x join ph.items i on i.id = (x ->> 'code')::bigint), true,
              'بالأصناف: الوحدات أقل من العلبة وبنفس إشارة العبوات');
-- مرتجع عليه خصم (زي المنقولين من فارما فلاي): العرضين لازم يطلعوا نفس الإجمالي، والخصم يبان في عمود الخصم
reset role;
begin;
set local session_replication_role = replica;
update ph.sale_returns set total = total - 1 where id = (select min(id) from ph.sale_returns);
set local session_replication_role = origin;
set local role authenticated;
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all)) -> 'rows') x),
              (select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"by":"item"}') -> 'rows') x),
              'مرتجع عليه خصم: بالفاتورة = بالأصناف');
select tst.eq((select sum((x ->> 'discount')::numeric) from jsonb_array_elements(ph.report_sales((select p from rp_all) || '{"sales":false}') -> 'rows') x),
              -1::numeric, 'وخصمه في عمود الخصم');
rollback;
set role authenticated;
select tst.eq(ph.report_sales('{"from":"2001-01-01"}') -> 'rows', '[]'::jsonb, 'يوم من غير حاجة');
select tst.fails($$select ph.report_sales('{"by":"x"}')$$, 'مش معروفة', 'طريقة عرض غلط');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_expiry(ph.business_day() + 3000) -> 'rows') x where (x ->> 'code')::bigint = 600) >= 1, true, 'الصلاحية: صنف 600 قبل التاريخ');
select tst.eq(ph.report_expiry(date '2001-01-01') -> 'rows', '[]'::jsonb, 'ومفيش حاجة قبل 2001');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_items() -> 'rows')), (select count(*) from ph.items where active), 'تقرير الأصناف: كل الشغال');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_moves((select p from rp_all) || '{"kinds":["adjust"]}') -> 'rows') x
               where x ->> 'op' like 'تعديل المخزون%' and (x ->> 'code')::bigint = 500) >= 3, true, 'حركة الأصناف: تعديلات المخزون');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_moves((select p from rp_all) || '{"kinds":["waste"]}') -> 'rows') x
               where x ->> 'op' = 'خصم كميات الهادر'), 1::bigint, 'والهالك لوحده («خصم كميات الهادر» زي فارما فلاي)');
select tst.eq((ph.report_moves((select p from rp_all) || '{"kinds":["sales","purchases","counts","adjust","waste","transfers","exchange","other"],"item_id":600}') #>> '{rows,0,balance_packs}')::numeric,
              (select units600 from rp_t), 'الرصيد بعد آخر حركة = رصيد الصنف دلوقتي');
select tst.fails($$select ph.report_moves('{"kinds":[]}')$$, 'نوع حركة', 'من غير أنواع');
-- تقرير الأصناف وحركة الأصناف بأعمدة فارما فلاي (2026-12-09)
select tst.eq((select min(jsonb_array_length(x)) from jsonb_array_elements(ph.report_items() -> 'rows') x), 17, 'تقرير الأصناف: 17 خانة لكل صنف');
select tst.eq((select (x ->> 11)::numeric from jsonb_array_elements(ph.report_items() -> 'rows') x where (x ->> 0)::bigint = 600),
              (select coalesce(sum(qty_units), 0) from ph.stock_balances where item_id = 600), 'تقرير الأصناف: الرصيد = كل المخازن');
select tst.eq((select (x ->> 13)::numeric from jsonb_array_elements(ph.report_items() -> 'rows') x where (x ->> 0)::bigint = 600),
              round(ph.law_unit_cost(600, ph.business_day()), 2), 'وتكلفة آخر شرا بقانون التكلفة');
select tst.eq((select concat_ws(' / ', x ->> 15, x ->> 16 like '%6220000000017%') from jsonb_array_elements(ph.report_items() -> 'rows') x where (x ->> 0)::bigint = 500),
              'true / t', 'له تاريخ صلاحية، وباركوده');
select tst.eq(ph.move_kind('exchange', null, null), 'exchange', 'حركة التبادل نوع لوحده');
select tst.eq((select string_agg(distinct x ->> 'op', ' / ') from jsonb_array_elements(ph.report_moves((select p from rp_all) || '{"kinds":["exchange"],"item_id":600}') -> 'rows') x),
              'تبادل بضائع - استقبال / تبادل بضائع - صرف', 'حركة التبادل لوحدها: استقبال وصرف (كلام فارما فلاي)');
select tst.eq(concat_ws(' | ', ph.move_op('transfer', null, null, -2), ph.move_op('transfer', null, null, 2), ph.move_op('opening', null, null, 5),
                        ph.move_op('adjust', 'other', null, -1), ph.move_op('sale_return', null, null, 1)),
              'تحويل بضائع بين المخازن - خروج | تحويل بضائع بين المخازن - دخول | رصيد بداية الفترة | تعديل المخزون - نقصان | مرتجع مبيعات',
              'أسامي العمليات زي فارما فلاي');
select tst.eq((select bool_and(x ? 'op') and count(*) > 0 from jsonb_array_elements(ph.item_moves(600)) x), true, 'وكارت الصنف بياخد نفس الأسامي');
select tst.eq((select bool_and(x ? 'store_packs' and x ? 'seller')
               from jsonb_array_elements(ph.report_moves((select p from rp_all) || '{"kinds":["sales","purchases","counts","adjust","waste","transfers","exchange","other"]}') -> 'rows') x),
              true, 'حركة الأصناف: «الرصيد الجديد للمخزن» و«اسم البائع»');
select tst.eq((ph.report_moves((select p from rp_all) || '{"kinds":["sales","purchases","counts","adjust","waste","transfers","exchange","other"],"item_id":600}') #>> '{rows,0,store_packs}')::numeric,
              (select sum(sb.qty_units) from ph.stock_balances sb where sb.item_id = 600
                 and sb.location_id = (select m.location_id from ph.stock_moves m where m.item_id = 600 order by m.at desc, m.id desc limit 1)),
              'الرصيد الجديد للمخزن بعد آخر حركة = رصيد الصنف في المخزن ده');
-- الحركة المنقولة من كارت الصنف بنوعها برقم عملية فارما فلاي (قوايم ReportItemOperation)، والسعر وقت الحركة (2026-12-09)
select tst.eq(concat_ws(' ', ph.move_kind('adjust', 'other', 'IC5:1'), ph.move_kind('adjust', 'other', 'IC6:2'), ph.move_kind('adjust', 'other', 'IC10:3'),
                        ph.move_kind('adjust', 'count', 'IC11:4'), ph.move_kind('adjust', 'damaged', 'IC40:5'), ph.move_kind('adjust', 'transfer', 'IC20:6'),
                        ph.move_kind('adjust', 'other', 'IC16:7'), ph.move_kind('adjust', 'other', 'IC3:8'), ph.move_kind('adjust', 'other', 'IC31:9'),
                        ph.move_kind('adjust', 'other', 'IC42:10'), ph.move_kind('adjust', 'other', 'IC33:11'), ph.move_kind('adjust', 'other', 'IC22:12'),
                        ph.move_kind('adjust', 'count', 'IC77'), ph.move_kind('adjust', 'other', null), ph.move_kind('adjust', 'other', 'T123')),
              'adjust adjust adjust counts waste transfers exchange purchases sales negative manufacture other counts adjust sales',
              'نوع الحركة المنقولة برقم العملية: 5 و6 و10 «تعديل المخزون»، 11 «جرد»، 40 «هادر»… والقديم من غير رقم زي ما هو');
select tst.eq(concat_ws(' | ', ph.move_op('adjust', 'other', 'IC3:1', 2), ph.move_op('adjust', 'other', 'IC4:2', -2), ph.move_op('adjust', 'other', 'IC31:3', -1),
                        ph.move_op('adjust', 'other', 'IC42:4', 1), ph.move_op('adjust', 'other', 'IC33:5', 1), ph.move_op('adjust', 'other', 'IC6:6', 1),
                        ph.move_op('adjust', 'other', 'T123', -1)),
              'مشتريات | مرتجع مشتريات | مبيعات | تعديل الأرصدة السالبة | امر تصنيع | تعديل المخزون - زيادة | مبيعات',
              'وأساميها (وسطر تذكرة مااتنقلتش = مبيعات زي فارما فلاي)');
select tst.eq(ph.report_moves((select p from rp_all) || '{"kinds":["negative","manufacture"]}') -> 'rows', '[]'::jsonb,
              'نوعين زيادة زي فارما فلاي: «تعديلات الأرصدة السالبة» و«حركة التصنيع»');
reset role;
begin;
insert into ph.price_changes (item_id, old_price, new_price, changed_at, source, by_user) values (500, null, 7.25, timestamptz '2000-01-01 10:00+00', 'import', null);
set local role authenticated;
select tst.eq((select bool_and((x ->> 'price')::numeric = 7.25 and (x ->> 'total')::numeric = round(((x ->> 'packs')::numeric + (x ->> 'units')::numeric / i.pack_parts) * 7.25, 2))
                      and count(*) > 0
               from jsonb_array_elements(ph.report_moves((select p from rp_all) || '{"kinds":["adjust"],"item_id":500}') -> 'rows') x join ph.items i on i.id = 500),
              true, '«سعر البيع» و«الأجمالى» بسعر الصنف وقت الحركة (سجل تغيير الأسعار)');
rollback;
begin;
create schema if not exists pf_raw;
create table pf_raw."ItemCards" ("ID" bigint, "ItemID" bigint, "ztime" timestamp, "SalesPrice" double precision, "Operation" integer);
insert into pf_raw."ItemCards" values (1, 500, '2020-01-01 10:00', 10, 3), (2, 500, '2020-02-01 10:00', 10, 31), (3, 500, '2020-03-01 10:00', 12.5, 22),
  (4, 500, '2020-03-02 10:00', 0, 24), (5, 999999, '2020-01-01 10:00', 5, 3), (6, 500, '2020-04-01 10:00', 0, 22), (7, 500, '2020-05-01 10:00', 0, 6);
select tst.eq(ph.import_price_history() ->> 'changes', '3', 'سجل الأسعار من كارت فارما فلاي: أول سعر وتغييرين (صفر المشتريات والصنف اللي مش عندنا اتسابوا)');
select tst.eq(ph.import_price_history() ->> 'changes', '0', 'ومابيتنقلش مرتين');
select tst.eq((select string_agg(concat_ws('>', old_price, new_price), ' ' order by changed_at) from ph.price_changes where source = 'import' and item_id = 500),
              '10.00 10.00>12.50 12.50>0.00', 'السعر القديم والجديد، والصفر سعر (صنف من غير سعر وقتها)');
rollback;
set role authenticated;
select tst.fails($$select ph.import_price_history()$$, 'permission denied', 'نقل سجل الأسعار مش لليوزرات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_purchases((select p from rp_all)) -> 'rows') x),
              (select bought from rp_t), 'تقرير المشتريات: الفواتير ناقص المرتجعات');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"supplier"}') -> 'rows') x),
              (select bought from rp_t), 'ومجمعة للشركات نفس المجموع');
select tst.eq(exists (select 1 from ph.purchase_invoices where status = 'posted' and header_adjust <> 0), true,
              'وفي الداتا فاتورة عليها فرق على الرأس: total شايله خلاص ومايتعدّش مرتين');
select tst.eq(ph.report_purchases((select p from rp_all) || '{"unpaid":false}') -> 'rows', '[]'::jsonb, 'مفيش حاجة مسددة');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x where x ->> 'kind' = 'مشتريات'),
              (select count(*) from ph.purchase_invoice_lines), 'بالأصناف: كل سطور الشرا');
-- زي فارما فلاي: القيمة البيعية والوحدات والرصيد الحالى في «بالأصناف»، و«مجمعة للاصناف»
select tst.eq((select sum((x ->> 'sale_value')::numeric) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x where x ->> 'kind' = 'مشتريات'),
              (select sum(round((l.packs + l.bonus_packs) * l.public_price, 2)) from ph.purchase_invoice_lines l), 'بالأصناف: القيمة البيعية = (الكمية + البونص) × سعر البيع');
select tst.eq((select bool_and((x ->> 'units')::numeric >= 0 and (x ->> 'units')::numeric < i.pack_parts) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x
               join ph.items i on i.id = (x ->> 'code')::bigint where x ->> 'kind' = 'مشتريات'), true, 'الوحدات أقل من أجزاء العلبة');
select tst.eq((select (x ->> 'balance_packs')::numeric * i.pack_parts + (x ->> 'balance_units')::numeric from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x
               join ph.items i on i.id = (x ->> 'code')::bigint order by (x ->> 'code')::bigint limit 1),
              (select coalesce(sum(sb.qty_units), 0) from ph.stock_balances sb where sb.item_id = (select min((x ->> 'code')::bigint) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x)),
              'الرصيد الحالى = رصيد كل المخازن');
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item_sum"}') -> 'rows') x),
              (select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x), 'مجمعة للاصناف: نفس مجموع التكلفة');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item_sum"}') -> 'rows') x),
              (select count(distinct x ->> 'code') from jsonb_array_elements(ph.report_purchases((select p from rp_all) || '{"by":"item"}') -> 'rows') x), 'مجمعة للاصناف: سطر لكل صنف');
select tst.fails($$select ph.report_purchases('{"by":"x"}')$$, 'طريقة العرض', 'طريقة عرض مش معروفة');
select tst.eq((ph.report_profit((select p from rp_all)) ->> 'discount')::numeric, (select coalesce(sum(discount), 0) from ph.sales), 'خصم الفواتير');
select tst.eq((select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit((select p from rp_all)) -> 'rows') x),
              (select profit from rp_t), 'الربح = ربح «اليوم» (قانون التكلفة)');
select tst.eq((select sum((x ->> 'in')::numeric - (x ->> 'out')::numeric) from jsonb_array_elements(ph.report_money((select p from rp_all)) -> 'rows') x),
              (select money from rp_t), 'المصروفات والإيرادات = دفتر الخزن');
-- أرباح المبيعات «بالأصناف» زي فارما فلاي: بند الفاتورة في السطر (2026-12-09)؛ ومجموع الربح = المجمّع على الصنف = الفواتير + خصمها
select tst.eq((select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item"}') -> 'rows') x),
              (select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item_sum"}') -> 'rows') x), 'بالأصناف = مجمعة للاصناف');
select tst.eq((select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item"}') -> 'rows') x),
              (select profit from rp_t) + (ph.report_profit((select p from rp_all)) ->> 'discount')::numeric, 'بالأصناف: قبل خصم الفواتير');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item"}') -> 'rows') x),
              (select count(*) from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id where s.status = 'posted') + (select count(*) from ph.sale_return_lines), 'سطر لكل بند فاتورة ومرتجع');
select tst.eq((select bool_and(x ? 'customer' and x ? 'type' and x ? 'unit_cost' and x ? 'main_category' and x ? 'supplier'
                               and ((x ->> 'packs')::numeric * (x ->> 'unit_cost')::numeric / 1 is not null or x ->> 'unit_cost' is null))
               from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item"}') -> 'rows') x), true, 'أعمدة فارما فلاي في السطر');
select tst.eq((select string_agg(distinct x ->> 'type', ',' order by x ->> 'type') from jsonb_array_elements(ph.report_profit((select p from rp_all) || '{"by":"item"}') -> 'rows') x
               where x ->> 'customer' = 'عميل تجربة' and x ->> 'kind' = 'مبيعات'), 'آجلة', 'فاتورة العميل الآجلة بنوعها واسمه');
select tst.fails($$select ph.report_profit('{"by":"x"}')$$, 'طريقة العرض', 'أرباح: طريقة عرض مش معروفة');
-- المصروفات والإيرادات: «طرف العملية» عمود لوحده
select tst.eq((select string_agg(concat_ws(' / ', x ->> 'party', coalesce(x ->> 'note', '-')), ',') from jsonb_array_elements(ph.report_money((select p from rp_all)) -> 'rows') x where x ->> 'head' = 'تبادل بضائع'),
              'صيدلية التجربة / -', 'طرف العملية: اسم عملية التبادل في عمود لوحده');select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock(m) -> 'rows') x where (x ->> 'code')::bigint = 600 and (x ->> 'cost')::numeric > 0) >= 1, true, 'قيمة المخزون: ' || m)
  from unnest(array['card', 'average', 'invoices']) m;
select tst.fails($$select ph.report_stock('x')$$, 'مش معروفة', 'طريقة حساب غلط');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x where (x ->> 'code')::bigint = 600), 1::bigint, 'صنف عليه رصيد وما اتباعش');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x where (x ->> 'code')::bigint = 500), 0::bigint, 'واللي اتباع مش فيه');
select tst.fails($$select ph.report_unsold(0)$$, 'من 1', 'صفر يوم');
-- أعمدة فارما فلاي الناقصة (2026-12-09): المخزن والتصنيف والصلاحية الافتراضية، العبوات والأجزاء لوحدهم، الربح المتوقع ونسبة المكسب، اخر مورد
select tst.eq((select bool_and(x ? 'store' and x ? 'category' and x ->> 'alert_expiry' = x ->> 'expiry')
               from jsonb_array_elements(ph.report_expiry(ph.business_day() + 3000) -> 'rows') x where (x ->> 'code')::bigint = 600), true,
              'الصلاحية: سطر لكل مخزن بالتصنيف، والصلاحية الافتراضية = الصلاحية لو الكارت مفيهوش شهور');
select tst.eq((select bool_and(x ? 'store' and (x ->> 'units')::numeric >= 0 and (x ->> 'units')::numeric < i.pack_parts
                               and (x ->> 'profit')::numeric = (x ->> 'value')::numeric - (x ->> 'cost')::numeric
                               and (coalesce((x ->> 'value')::numeric, 0) = 0 or (x ->> 'margin')::numeric = round((x ->> 'profit')::numeric / (x ->> 'value')::numeric * 100, 2)))
               from jsonb_array_elements(ph.report_stock('invoices') -> 'rows') x join ph.items i on i.id = (x ->> 'code')::bigint), true,
              'المخزون: الأجزاء أقل من العلبة، الربح المتوقع = البيعية − التكلفة، ونسبة المكسب منه');
select tst.eq((select sum((x ->> 'packs')::numeric * i.pack_parts + (x ->> 'units')::numeric) from jsonb_array_elements(ph.report_stock('card') -> 'rows') x
               join ph.items i on i.id = (x ->> 'code')::bigint where i.id = 600),
              (select sum(u) from (select sum(qty_units) as u from ph.stock_balances where item_id = 600 group by location_id having sum(qty_units) > 0) z),
              'المخزون: سطور المخازن مجموعها = رصيد الصنف');
select tst.eq((select x ->> 'last_supplier' from jsonb_array_elements(ph.report_stock('card') -> 'rows') x where (x ->> 'code')::bigint = 600 limit 1),
              (select su.name from ph.purchase_invoice_lines l join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted'
               join ph.suppliers su on su.id = v.supplier_id where l.item_id = 600 order by v.invoice_date desc, l.id desc limit 1), 'اخر مورد = مورد آخر فاتورة شرا');
select tst.eq((select bool_and(x ? 'last_supplier' and x ? 'avg_cost' and x ? 'main_category' and (x ->> 'units')::numeric >= 0)
               from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x), true, 'لم تباع: اخر شراء من، متوسط التكلفة، التصنيفين، والأجزاء');
reset role;
begin;
update ph.items set expiry_alert_months = 60 where id = 600;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_expiry((select min(b.expiry) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id
                where sb.item_id = 600 and sb.qty_units > 0 and b.expiry is not null)) -> 'rows') x where (x ->> 'code')::bigint = 600) >= 1, true,
              'كارت الصنف «قبل تاريخه بـ 60 شهر»: بيظهر في تقرير الصلاحية من بدري');
rollback;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(jsonb_array_length(ph.report_ratio(null) -> 'months'), 12, '12 شهر');
select tst.eq((select sum((x ->> 'purchases')::numeric) from jsonb_array_elements(ph.report_ratio(extract(year from ph.business_day())::int) -> 'months') x),
              (select bought from rp_t), 'مشتريات السنة');
-- «المخزون في وقت سابق»: دلوقتي = أرصدة الأصناف؛ قبل أول حركة = ولا صنف
select tst.eq((select sum((x ->> 'packs')::numeric * i.pack_parts) from jsonb_array_elements(ph.report_stock_at('{}') -> 'rows') x join ph.items i on i.id = (x ->> 'code')::bigint where i.id = 600),
              (select units600 from rp_t), 'المخزون دلوقتي = رصيد الصنف');
select tst.eq(ph.report_stock_at('{"day":"2001-01-01"}') -> 'rows', '[]'::jsonb, 'المخزون سنة 2001: ولا صنف');
-- «رسومات بيانية»: مجموع شهور السنة = مبيعات السنة (ناقص المرتجع)، والشهر الجاري على الأيام اللي عدّت بس
-- السنة بتوقيت القاهرة زي الرسم: من غيرها الاختبار كان بيقع من 12 لـ 6 الصبح يوم 1 يناير، لأن «سنة الصيدلية» لسه القديمة
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_chart('{"mode":"12"}') -> 'points') x),
              (select sum((x ->> 'sales')::numeric) from jsonb_array_elements(ph.report_ratio(extract(year from now() at time zone 'Africa/Cairo')::int) -> 'months') x), 'آخر 12 شهر = مبيعات السنة (داتا التجربة كلها النهارده)');
select tst.eq((ph.report_chart('{"mode":"12"}') -> 'points' -> 11 ->> 'days')::integer, extract(day from now() at time zone 'Africa/Cairo')::integer, 'الشهر الجاري: أيامه اللي عدّت');
select tst.eq(jsonb_array_length(ph.report_chart('{"mode":"24"}') -> 'points'), 24, '24 شهر');
select tst.eq(jsonb_array_length(ph.report_chart('{"mode":"month"}') -> 'points'), extract(day from now() at time zone 'Africa/Cairo')::integer, 'أيام الشهر الجاري لحد النهارده');
select tst.fails($$select ph.report_chart('{"mode":"x"}')$$, 'مش معروف', 'نوع رسم غلط');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.report_stock_at('{}')$$, 'مش مسموح', 'الصيدلي مايشوفش المخزون القديم');
select tst.fails($$select ph.report_chart('{}')$$, 'مش مسموح', 'ولا الرسومات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
reset role;
drop view rp_all;
drop table rp_t;
-- ---------------------------------------------------------------- «معاملات النقدية» (المرحلة 4) و«حساب المكسب والخسارة»
insert into ph.cash_accounts (branch_id, name, kind, tab) values (1, 'درج النقدية تجربة', 'drawer', 'cash'), (1, 'الخزينة الرئيسية تجربة', 'safe', 'cash'), (1, 'بنك تجربة', 'bank', 'bank');
update ph.payment_methods set account_id = (select id from ph.cash_accounts where name = 'درج النقدية تجربة') where code = 'cash';
update ph.settings set handover_account = (select id from ph.cash_accounts where name = 'الخزينة الرئيسية تجربة');
create temp table cs_t as select (select id from ph.cash_accounts where name = 'درج النقدية تجربة') as drawer,
  (select id from ph.cash_accounts where name = 'الخزينة الرئيسية تجربة') as safe, (select id from ph.cash_accounts where name = 'بنك تجربة') as bank,
  (select supplier_id from ph.purchase_invoices where status = 'posted' order by id limit 1) as sup;
grant select on cs_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- البنود
select tst.eq(ph.save_cash_category('{"name":"كهربا خزنة تجربة","kind":"out"}') ->> 'name', 'كهربا خزنة تجربة', 'بند مدفوعات جديد');
select tst.eq(ph.save_cash_category('{"name":"إيراد خزنة تجربة","kind":"in"}') ->> 'name', 'إيراد خزنة تجربة', 'وبند مقبوضات');
select tst.fails($$select ph.save_cash_category('{"name":"كهربا خزنة تجربة","kind":"out"}')$$, 'بنفس الاسم', 'بند مكرر');
select tst.eq((select count(*) from jsonb_array_elements(ph.cash_categories_list()) x where x ->> 'name' like '%خزنة تجربة'), 2::bigint, 'البندين في القايمة');
-- «استلام نقدية متنوعة» و«مدفوعات نقدية متنوعة»
select tst.eq((ph.save_misc_receipt(jsonb_build_object('kind', 'owner', 'amount', 1000, 'account_id', (select safe from cs_t), 'note', 'تمويل',
               'client_uuid', '55555555-0000-0000-0000-000000000001')) ->> 'balance')::numeric, 1000.00, 'تمويل من صاحب المنشأة: الخزنة 1000');
select tst.eq((ph.save_misc_receipt(jsonb_build_object('kind', 'owner', 'amount', 1000, 'account_id', (select safe from cs_t),
               'client_uuid', '55555555-0000-0000-0000-000000000001')) ->> 'repeat')::boolean, true, 'نفس الدوسة تاني مابتتسجلش مرتين');
select tst.eq((ph.save_misc_payment(jsonb_build_object('kind', 'expense', 'amount', 200, 'account_id', (select safe from cs_t),
               'category_id', (select id from ph.expense_categories where name = 'كهربا خزنة تجربة'), 'note', 'فاتورة تجربة')) ->> 'no') like 'EX-%', true, 'مصروف ببنده = مستند EX');
select tst.fails(format($$select ph.save_misc_payment('{"kind":"expense","amount":5,"account_id":%s,"category_id":%s}')$$, (select safe from cs_t),
                 (select id from ph.expense_categories where name = 'إيراد خزنة تجربة')), 'بند المدفوعات', 'بند مقبوضات مايتصرفش منه');
select tst.eq((ph.save_misc_payment(jsonb_build_object('kind', 'owner', 'amount', 100, 'account_id', (select safe from cs_t))) ->> 'balance')::numeric, 700.00,
              'سحب من صاحب المنشأة');
select tst.eq((ph.save_misc_receipt(jsonb_build_object('kind', 'revenue', 'amount', 50, 'account_id', (select safe from cs_t),
               'category_id', (select id from ph.expense_categories where name = 'إيراد خزنة تجربة'))) ->> 'balance')::numeric, 750.00, 'مقبوضات ببندها');
select tst.fails(format($$select ph.save_misc_payment('{"kind":"owner","amount":0,"account_id":%s}')$$, (select safe from cs_t)), 'أكبر من صفر', 'مبلغ صفر');
-- التحويل بين الحسابات: الرصيد = حركاته (من غير ما الفكّة تتحسب مرتين)
select tst.eq(ph.post_cash_transfer(jsonb_build_object('from_account', (select safe from cs_t), 'to_account', (select drawer from cs_t), 'amount', 300)) like 'CT-%', true,
              'تحويل 300 من الخزينة للدرج');
select tst.fails(format($$select ph.post_cash_transfer('{"from_account":%s,"to_account":%s,"amount":451}')$$, (select safe from cs_t), (select bank from cs_t)),
                 'مايكفيش', 'تحويل أكتر من الرصيد (450)');
begin;   -- زي فارما فلاي: بعد «نعم» بيتحوّل والرصيد بالسالب (202612250600)
select tst.eq(ph.post_cash_transfer(jsonb_build_object('from_account', (select safe from cs_t), 'to_account', (select bank from cs_t), 'amount', 451, 'below', true)) like 'CT-%', true, 'تحويل أكتر من الرصيد بعد السؤال');
reset role;
select tst.eq((select sum(amount) from ph.money_moves where account_id = (select safe from cs_t))::numeric(14,2), -1.00::numeric(14,2), 'والرصيد نزل بالسالب');
rollback;
-- «تسليم خزينة النقدية»: الكاشير مابيشوفش المتوقع
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select coalesce(r ->> 'expected', 'مخفي') || ' ' || (r ->> 'drawer') from ph.handover_info() r), 'مخفي درج النقدية تجربة', 'الكاشير بيعد من غير ما يشوف المتوقع');
select set_config('tst.mark', ph.handover_info() ->> 'mark', false);   -- آخر حركة على الدرج: الشاشة بتعرف منها إن في حركة اتسجلت بعد العد
select tst.fails($$select ph.cash_handover('{"counted":10,"left":20}')$$, 'لحد اللي اتعد', 'اللي هيفضل أكتر من اللي اتعد');
select tst.eq((select coalesce(r ->> 'diff', 'مخفي') || ' ' || (r ->> 'counted') from ph.cash_handover('{"counted":290,"left":20,"client_uuid":"55555555-0000-0000-0000-000000000002"}') r),
              'مخفي 290.00', 'الكاشير سلّم 290 وساب 20 فكّة');
select tst.eq((ph.handover_info() ->> 'mark')::bigint > current_setting('tst.mark')::bigint, true, 'أي حركة على الدرج بتغيّر العلامة (الكاشير كمان)');
select tst.eq((ph.cash_handover('{"counted":290,"left":20,"client_uuid":"55555555-0000-0000-0000-000000000002"}') ->> 'repeat')::boolean, true, 'نفس التسليم تاني مابيتسجلش');
select tst.fails($$select ph.shift_list('{}')$$, 'مش مسموح', 'الكاشير مايفتحش المتابعة');
select tst.fails($$select ph.save_misc_payment('{"kind":"owner","amount":1,"account_id":1}')$$, 'مش مسموح', 'ولا يصرف');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(b.balance::text, ' ' order by b.id) from ph.v_cash_balances b where b.id in ((select drawer from cs_t), (select safe from cs_t))),
              '20.00 720.00', 'الدرج فيه الفكّة 20 والخزينة استلمت 270');
select tst.eq((select concat_ws(' / ', r #>> '{rows,0,open}', r #>> '{rows,0,expected}', r #>> '{rows,1,expected}', r #>> '{rows,1,counted}', r #>> '{rows,1,diff}', r #>> '{rows,1,user}')
               from ph.shift_list('{}') r), 'true / 20.00 / 300.00 / 290.00 / -10.00 / كاشير', 'المتابعة: الشغالة فيها 20، واللي اتسلمت متوقع 300 وعد 290 عجز 10');
select tst.eq((select concat_ws(' / ', r ->> 'n', r ->> 'total', r #>> '{heads,0,head}') from ph.shift_detail((select (ph.shift_list('{}') #>> '{rows,1,id}')::bigint)) r),
              '1 / 300.00 / تحويل نقدية', 'تفاصيل الوردية: التحويل بس (من غير التسليم)');
select tst.eq((ph.fix_shift_count(jsonb_build_object('shift_id', (ph.shift_list('{}') #>> '{rows,1,id}')::bigint, 'counted', 300)) ->> 'delta')::numeric, 10.00,
              'تعديل القيمة لـ 300: الخزينة +10');
select tst.fails(format($$select ph.fix_shift_count('{"shift_id":%s,"counted":300}')$$, (ph.shift_list('{}') #>> '{rows,1,id}')), 'نفس القيمة', 'نفس القيمة');
select tst.fails(format($$select ph.fix_shift_count('{"shift_id":%s,"counted":5}')$$, (ph.shift_list('{}') #>> '{rows,0,id}')), 'ماتسلمتش', 'الوردية الشغالة ماتتعدلش');
select tst.eq((select balance from ph.v_cash_balances where id = (select safe from cs_t)), 730.00, 'الخزينة 730 بعد التعديل');
-- «سداد مشتريات»: الفاتورة اللي اتختارت بقت مسددة
select tst.eq((select count(*) > 0 from jsonb_array_elements(ph.supplier_unsettled((select sup from cs_t)) -> 'rows')), true, 'فواتير المورد اللي لسه');
create temp table pay_t as select (x ->> 'doc_id')::bigint as doc_id, (x ->> 'total')::numeric as total,
  (select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from cs_t)) as bal
  from jsonb_array_elements(ph.supplier_unsettled((select sup from cs_t)) -> 'rows') x where x ->> 'doc_type' = 'purchase' limit 1;
select tst.eq((select (ph.pay_supplier(jsonb_build_object('supplier_id', (select sup from cs_t), 'amount', 100, 'account_id', (select safe from cs_t), 'receipt_no', 'R-1',
               'client_uuid', '55555555-0000-0000-0000-000000000003', 'settle', jsonb_build_array(jsonb_build_object('doc_type', 'purchase', 'doc_id', doc_id)))) ->> 'settled')::int from pay_t), 1,
              'سداد 100 وعلّم على الفاتورة');
select tst.eq((select count(*) from jsonb_array_elements(ph.supplier_unsettled((select sup from cs_t)) -> 'rows') x where (x ->> 'doc_id')::bigint = (select doc_id from pay_t)
               and x ->> 'doc_type' = 'purchase'), 0::bigint, 'والفاتورة خرجت من اللي لسه');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from cs_t)), (select bal - 100 from pay_t), 'ورصيد المورد قل 100');
select tst.eq((ph.pay_supplier(jsonb_build_object('supplier_id', (select sup from cs_t), 'amount', 100, 'account_id', (select safe from cs_t),
               'client_uuid', '55555555-0000-0000-0000-000000000003')) ->> 'repeat')::boolean, true, 'نفس السداد تاني مابيتسجلش');
-- «الحسابات النقدية والبنوك» و«الحركة»
select tst.eq((select count(*) from jsonb_array_elements(ph.cash_accounts_list()) x join ph.v_cash_balances b on b.id = (x ->> 'id')::smallint
               where (x ->> 'balance')::numeric <> b.balance), 0::bigint, 'رصيد كل حساب في القايمة = دفتر الخزن');
select tst.eq((select x ->> 'name' from jsonb_array_elements(ph.cash_accounts_list()) x where (x ->> 'drawer')::boolean), 'درج النقدية تجربة', 'الدرج متعلّم');
select tst.fails(format($$select ph.save_cash_account('{"id":%s,"name":"درج النقدية تجربة","active":false}')$$, (select drawer from cs_t)), 'مايتوقفش', 'الدرج مايتوقفش');
select tst.fails(format($$select ph.save_cash_account('{"id":%s,"name":"الخزينة الرئيسية تجربة","active":false}')$$, (select safe from cs_t)), 'رصيده', 'حساب عليه فلوس مايتوقفش');
select tst.eq(ph.save_cash_account('{"name":"محفظة تجربة","tab":"bank"}') ->> 'name', 'محفظة تجربة', 'حساب جديد في البنوك');
select tst.eq(ph.save_cash_account(jsonb_build_object('id', (select id from ph.cash_accounts where name = 'محفظة تجربة'), 'name', 'محفظة تجربة 2', 'tab', 'bank', 'active', false)) ->> 'name',
              'محفظة تجربة 2', 'واتغير اسمه واتوقف (فاضي)');
select tst.eq((select concat_ws(' / ', r ->> 'opening', r ->> 'closing', r ->> 'n') from ph.account_moves(jsonb_build_object('account_id', (select safe from cs_t),
               'from', ph.business_day() - 1, 'to', ph.business_day() + 1)) r), '0 / 630.00 / 8', 'حركة الخزينة: من صفر لـ 630 في 8 حركات');
select tst.eq((ph.account_moves(jsonb_build_object('account_id', (select safe from cs_t), 'from', ph.business_day() - 1, 'to', ph.business_day() + 1)) #>> '{rows,0,note}'),
              'تمويل من صاحب المنشأة · تمويل', 'وكل حركة بوصفها');
select tst.eq((ph.category_moves(jsonb_build_object('category_id', (select id from ph.expense_categories where name = 'كهربا خزنة تجربة'),
               'from', ph.business_day() - 1, 'to', ph.business_day() + 1)) ->> 'total')::numeric, 200.00, '«الحركة» على البند');
select tst.eq((ph.category_moves(jsonb_build_object('owner', 'out', 'from', ph.business_day() - 1, 'to', ph.business_day() + 1)) ->> 'total')::numeric, 100.00,
              '«الحركة» على «سحب من صاحب المنشأة»');
-- «حسابات الأموال» زي فارما فلاي: الرصيد الأفتتاحي، و«الحركة» = آخر N عملية الأحدث الأول بالعملية
select tst.eq(ph.save_cash_account('{"name":"بنك افتتاحي تجربة","tab":"bank","opening":250}') ->> 'name', 'بنك افتتاحي تجربة', 'حساب جديد برصيد افتتاحي');
select tst.eq((select concat_ws(' / ', r ->> 'total', r #>> '{rows,0,amount}', r #>> '{rows,0,op}') from ph.account_moves_last(jsonb_build_object('account_id',
               (select id from ph.cash_accounts where name = 'بنك افتتاحي تجربة'))) r), '1 / 250.00 / رصيد افتتاحي', 'رصيده 250 = حركة «رصيد افتتاحي»');
select tst.eq((select concat_ws(' / ', jsonb_array_length(r -> 'rows'), r ->> 'total', r #>> '{rows,0,op}', r #>> '{rows,1,op}', r #>> '{rows,0,amount}')
               from ph.account_moves_last(jsonb_build_object('account_id', (select safe from cs_t), 'n', 2)) r),
              '2 / 8 / مدفوعات نقدية - سداد مشتريات / تعديل قيمة الجرد / -100.00', 'الحركة: آخر 2 من 8، الأحدث الأول');
-- «تصفية مشتريات»: خصم من غير مدفوع = مستند تصفية، والخصم بينزّل حساب المورد
select tst.eq((ph.pay_supplier(jsonb_build_object('supplier_id', (select sup from cs_t), 'amount', 0, 'discount', 15,
               'client_uuid', '55555555-0000-0000-0000-000000000004')) ->> 'settlement') like 'ST-%', true, 'خصم تصفية من غير مدفوع');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from cs_t)), (select bal - 115 from pay_t),
              'ورصيد المورد قل 15 كمان');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id":%s,"amount":0}')$$, (select sup from cs_t)), 'أكبر من صفر', 'تصفية فاضية');
-- «تصفية مبيعات أجلة»: فاتورة العميل الآجلة (30)، وتحصيل 25 بخصم 5 بيقفلها
select tst.eq((select count(*) from jsonb_array_elements(ph.customer_unsettled((select id from ph.customers where name = 'عميل تجربة')) -> 'rows') x
               where x ->> 'doc_type' = 'sale' and (x ->> 'rest')::numeric = 30), 1::bigint, 'فاتورة العميل الآجلة في «تصفية مبيعات أجلة»');
-- الدفعة 78: «خيارات عميل آجل»: لوحة المديونية، وسطور المبيعات الغير مسددة بالأصناف والتكلفة للمالك
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', m ->> 'unsettled', (m ->> 'account')::numeric = 30 - (m ->> 'balance')::numeric)
               from (select ph.customer_money((select id from ph.customers where name = 'عميل تجربة')) as m) x), '30.00 / t',
              '«مبيعات غير مسددة» 30، و«رصيد بالحساب» = غير المسدد − المديونية');
select tst.eq((select concat_ws(' / ', count(*), sum((x ->> 'total')::numeric), bool_and(x ->> 'kind' = 'مبيعات'), bool_and(x ->> 'cost' is not null))
               from jsonb_array_elements(ph.customer_lines(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'), 'unsettled', true)) -> 'rows') x),
              (select concat_ws(' / ', count(*), sum(sl.line_total), true, true) from ph.sale_lines sl join ph.sales s on s.id = sl.sale_id
                where s.customer_id = (select id from ph.customers where name = 'عميل تجربة') and s.on_credit > 0
                  and not exists (select 1 from ph.settled_sales z where z.doc_type = 'sale' and z.doc_id = s.id)),
              'سطور الفاتورة الآجلة الغير مسددة بالأصناف، والتكلفة ظاهرة للمالك');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select concat_ws(' / ', ph.customer_money((select id from ph.customers where name = 'عميل تجربة')) is null,
                      bool_or(x ->> 'cost' is not null))
               from jsonb_array_elements(ph.customer_lines(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'), 'unsettled', true)) -> 'rows') x),
              case when (select role from ph.staff where user_id = '00000000-0000-0000-0000-0000000000b1') in ('owner', 'manager') then 'f / t' else 't / f' end,
              'غير المشرف: من غير فلوس ولا تكلفة');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.customer_lines('{"customer_id":%s,"unsettled":true}')$$, (select id from ph.customers where name = 'عميل تجربة')),
                 'مش مسموح', 'الكاشير مايفتحش سطور العميل');
select tst.fails(format($$select ph.collect_customer('{"customer_id":%s,"amount":1,"discount":1,"account_id":%s}')$$,
                 (select id from ph.customers where name = 'عميل تجربة'), (select drawer from cs_t)), 'للمالك والمدير', 'الكاشير مايخصمش');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.collect_customer(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'), 'amount', 25, 'discount', 5,
               'account_id', (select drawer from cs_t), 'client_uuid', '55555555-0000-0000-0000-000000000005',
               'settle', (select jsonb_agg(jsonb_build_object('doc_type', x ->> 'doc_type', 'doc_id', (x ->> 'doc_id')::bigint))
                          from jsonb_array_elements(ph.customer_unsettled((select id from ph.customers where name = 'عميل تجربة')) -> 'rows') x))) ->> 'settled')::int, 1,
              'تحصيل 25 وخصم 5: الفاتورة اتعلّمت متحصّلة');
select tst.eq((ph.customer_unsettled((select id from ph.customers where name = 'عميل تجربة')) ->> 'n')::int, 0, 'وخرجت من «تصفية مبيعات أجلة»');
select tst.eq((select concat_ws(' / ', (r ->> 'n')::int, (ph.customer_money((select id from ph.customers where name = 'عميل تجربة')) ->> 'unsettled')::numeric)
               from (select ph.customer_lines(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'), 'unsettled', true)) as r) x),
              '0 / 0', 'وخرجت من «خيارات عميل آجل» (مفيش غير مسدد)');
select tst.eq((ph.collect_customer(jsonb_build_object('customer_id', (select id from ph.customers where name = 'عميل تجربة'), 'amount', 25,
               'account_id', (select drawer from cs_t), 'client_uuid', '55555555-0000-0000-0000-000000000005')) ->> 'repeat')::boolean, true, 'نفس التحصيل تاني مابيتسجلش');
select tst.eq((select concat_ws(' / ', s.value, s.discount, s.paid) from ph.settlements s where s.client_uuid = '55555555-0000-0000-0000-000000000005'),
              '30.00 / 5.00 / 25.00', 'مستند التصفية: القيمة 30 والخصم 5 والمدفوع 25');
-- «كشف حساب» من التصفية: الفاتورة اللي اتقفلت لسه فيه وعليها «مسددة»، و«المبالغ المخصومة»: خصم الـ 5 بالمستخدم
select tst.eq((select concat_ws(' / ', x ->> 'settled', x ->> 'value', x ->> 'rest') from jsonb_array_elements(ph.customer_tickets((select id from ph.customers where name = 'عميل تجربة')) -> 'rows') x
               where x ->> 'doc_type' = 'sale' and (x ->> 'rest')::numeric = 30), 'true / 30.00 / 30.00', 'كشف حساب: الفاتورة المتحصّلة ظاهرة ومسددة');
select tst.eq((select coalesce(bool_and((a.x ->> 'day', a.x ->> 'time') <= (b.x ->> 'day', b.x ->> 'time')), true)
               from jsonb_array_elements(ph.customer_tickets((select id from ph.customers where name = 'عميل تجربة')) -> 'rows') with ordinality a (x, n)
               join jsonb_array_elements(ph.customer_tickets((select id from ph.customers where name = 'عميل تجربة')) -> 'rows') with ordinality b (x, n) on b.n = a.n + 1), true,
              'كشف حساب: من الأقدم للأحدث');
select tst.eq((select concat_ws(' / ', x ->> 'amount', x ->> 'customer', (x ->> 'by') is not null, x ->> 'note') from jsonb_array_elements(ph.customer_discounts((select id from ph.customers where name = 'عميل تجربة'))) x limit 1),
              '5.00 / عميل تجربة / t / خصم تصفية ' || (select no from ph.settlements where client_uuid = '55555555-0000-0000-0000-000000000005'),
              'المبالغ المخصومة: 5 بالعميل والمستخدم');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.customer_discounts(%s)$$, (select id from ph.customers where name = 'عميل تجربة')), 'مش مسموح', 'الكاشير مايشوفش المبالغ المخصومة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «حساب المكسب والخسارة»
create temp view pnl_v as select ph.report_pnl(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1)) as r;
select tst.eq((select (r ->> 'income')::numeric = (r #>> '{sales,total,net}')::numeric - (r #>> '{purchases,total}')::numeric + (r #>> '{stock,diff}')::numeric
                      - (r #>> '{expenses,total}')::numeric + (r #>> '{revenues,total}')::numeric from pnl_v), true, 'الدخل = صافي المبيعات − المشتريات + فرق المخزون − المصروفات + الإيرادات');
select tst.eq((select (r #>> '{sales,total,net}')::numeric from pnl_v),
              (select sum((x ->> 'total')::numeric - (x ->> 'discount')::numeric) from jsonb_array_elements(ph.report_sales(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1)) -> 'rows') x),
              'صافي المبيعات = تقرير المبيعات (الإجمالي − الخصم)');
select tst.eq((select (r #>> '{expenses,total}')::numeric from pnl_v), (select sum(amount) from ph.expenses), 'المصروفات = كل المصروفات');
select tst.eq((select concat_ws(' / ', r #>> '{revenues,total}', r #>> '{owner,in}', r #>> '{owner,out}') from pnl_v), '50.00 / 1000.00 / 100.00', 'الإيرادات 50، والتمويل والسحب في اللينك');
select tst.eq((select (r #>> '{purchases,paid}')::numeric from pnl_v), (select total from pay_t), 'المشتريات المسددة = الفاتورة اللي اتسددت');
select tst.eq((select (r #>> '{purchases,extra_discount}')::numeric from pnl_v), 15.00, '«خصم اضافى» = خصم تصفية الموردين');
select tst.eq((select (r #>> '{stock,end}')::numeric from pnl_v), (select sum((x ->> 'cost')::numeric) from jsonb_array_elements(ph.report_stock_at('{}') -> 'rows') x),
              'المخزون آخر الفترة = تقرير المخزون دلوقتي (قانون التكلفة)');
select tst.eq((select jsonb_array_length(r #> '{sales,rows}') from pnl_v), 3, 'تلات أنواع: نقدية وتوصيل طلبات وأجلة');
select tst.fails($$select ph.report_pnl('{"basis":"x"}')$$, 'أساس التكلفة', 'أساس تكلفة غلط');
select tst.eq((ph.report_pnl('{"basis":"batch"}') ->> 'basis'), 'batch', 'والاختيار التاني: متوسط تكلفة التشغيلات');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.report_pnl('{}')$$, 'مش مسموح', 'الصيدلي مايشوفش المكسب والخسارة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
reset role;
drop view pnl_v;

-- «تحويل بضائع بين المخازن» (Shift+F12): نفس التشغيلة بتتنقل بصلاحيتها (والمنتهية كمان)، والكمية مش أكتر من الموجود فيها
insert into ph.locations (branch_id, name, kind) values (1, 'مخزن انتظار تجربة', 'main'), (1, 'هالك تجربة', 'damaged');
insert into ph.items (id, name_en, pack_parts, public_price) values (700, 'DEMO MOVE CAP', 2, 40), (701, 'DEMO MINUS DROP', 1, 25), (702, 'DEMO STORE BUY', 1, 25);
create temp table mv_t as
  select (select id from ph.locations where name = 'مخزن انتظار تجربة') as w, (select id from ph.locations where name = 'هالك تجربة') as d,
         (select id from ph.locations where is_default_sale) as m;
grant select on mv_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock((select w from mv_t), jsonb_build_array(
  jsonb_build_object('item_id', 700, 'packs', 5, 'expiry', '2030-03-28', 'unit_cost', 15),
  jsonb_build_object('item_id', 700, 'packs', 2, 'expiry', current_date - 40, 'unit_cost', 15)));
-- «المخزن» في فاتورة الشرا زي فارما فلاي (2026-12-09): الفاتورة والبضاعة على المخزن المختار
select set_config('tst.pst', ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000077',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-STORE', 'location_id', (select w from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 702, 'packs', 3)))) ->> 'purchase_id', false);
select tst.eq((select concat_ws(' / ', v.location_id = (select w from mv_t),
                 (select sum(sb.qty_units) from ph.stock_balances sb join ph.purchase_invoice_lines l on l.batch_id = sb.batch_id
                  where l.invoice_id = v.id and sb.location_id = (select w from mv_t)))
               from ph.purchase_invoices v where v.id = current_setting('tst.pst')::bigint),
              't / 3.00', 'فاتورة شرا على «مخزن انتظار تجربة»: الفاتورة والرصيد هناك');
-- «تقرير المخزون» (F7) = المخزن الافتراضى بس زي فارما فلاي (202612122600)، والمخزن التاني لما يتفتح من «بيانات المخازن»
select tst.eq((select concat_ws(' / ', z.r ->> 'store', (select count(*) from jsonb_array_elements(z.r -> 'rows') x where (x ->> 'code')::bigint in (700, 702)))
               from (select ph.report_stock('invoices') as r) z), 'الرئيسي / 0', 'F7 من غير مخزن: الافتراضى بس، وأصناف مخزن الانتظار مش فيه');
select tst.eq((select concat_ws(' / ', z.r ->> 'store', x ->> 'packs', x ->> 'store')
               from (select ph.report_stock('invoices', (select w from mv_t)) as r) z, jsonb_array_elements(z.r -> 'rows') x where (x ->> 'code')::bigint = 702),
              'مخزن انتظار تجربة / 3 / مخزن انتظار تجربة', 'F7 من «بيانات المخازن»: أصناف المخزن ده لوحده');
select tst.fails($$select ph.report_stock('card', 32000)$$, 'مش موجود', 'F7: مخزن مش موجود');
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000078',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-STORE2', 'location_id', 32000,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 702, 'packs', 1))))$$, 'اختار المخزن', 'مخزن مش موجود مرفوض');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.transfer_item('700', (select w from mv_t)), null::jsonb, 'الكاشير مايشوفش شاشة التحويل');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from mv_t), 'to', (select m from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 2)))), 'مش مسموح', 'ولا يحوّل');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select string_agg((x ->> 'expiry') || '=' || round((x ->> 'qty')::numeric), ' | ' order by x ->> 'expiry')
               from jsonb_array_elements(ph.transfer_item('700', (select w from mv_t)) -> 'batches') x),
              to_char(current_date - 40, 'YYYY-MM') || '=4 | 2030-03=10', 'الصيدلي: صلاحيات الصنف في مخزن الانتظار، والمنتهية كمان');
select tst.eq((ph.transfer_expiring((select w from mv_t), current_date) #>> '{0,units}')::numeric, 4::numeric, '«اللي صلاحيته أقل من تاريخ»: المنتهي بس');
select tst.eq(jsonb_array_length(ph.transfer_expiring((select w from mv_t), current_date)), 1, 'سطر واحد');
select tst.eq((select string_agg((x ->> 'expiry') || '=' || round((x ->> 'units')::numeric), ' | ' order by x ->> 'expiry')
               from jsonb_array_elements(ph.transfer_store_all((select w from mv_t))) x),
              to_char(current_date - 40, 'YYYY-MM') || '=4 | 2030-03=10', '«تحويل بضائع المخزن الى آخر»: كل محتويات المخزن بصلاحياتها');
select tst.eq((ph.save_transfer(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000001', 'from', (select w from mv_t), 'to', (select m from mv_t),
  'note', 'وصلت الفاتورة', 'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 6, 'memo', 'رف 2')))) ->> 'no') like 'TR-%', true,
  'تحويل 3 علب من الانتظار للرئيسي');
select tst.eq((ph.save_transfer(jsonb_build_object('client_uuid', '66666666-0000-0000-0000-000000000001', 'from', (select w from mv_t), 'to', (select m from mv_t),
  'note', 'وصلت الفاتورة', 'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 6, 'memo', 'رف 2')))) ->> 'repeat')::boolean, true,
  'نفس الحفظ تاني مابيتسجلش مرتين');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from mv_t), 'to', (select m from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 5)))), 'أكتر من الموجود', 'الباقي في الصلاحية 4 بس');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from mv_t), 'to', (select w from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 1)))), 'غير المنقول منه', 'لنفس المخزن مرفوض');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from mv_t), 'to', (select m from mv_t), 'lines', '[]'::jsonb)),
  'مفيش سطور', 'من غير سطور مرفوض');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from mv_t), 'to', (select m from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', '2030-03', 'units', 1), jsonb_build_object('item_id', 1, 'units', 1)))),
  'سطر 2', 'سطر غلط يلغي التحويل كله');
select tst.eq((ph.save_transfer(jsonb_build_object('from', (select w from mv_t), 'to', (select d from mv_t),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 4)))) ->> 'lines')::int, 1,
  'المنتهي اتنقل لمخزن الهالك');
select tst.eq((ph.transfer_from_invoice('T-1', (select m from mv_t)) #>> '{lines,0,units}')::numeric, 9::numeric, '«تحميل الأصناف من فاتورة مشتريات»: العلبتين والبونص = 9 شرايط');
select tst.fails($$select ph.transfer_from_invoice('NO-SUCH', 1)$$, 'مفيش فاتورة', 'رقم مش موجود');
-- 202612094200: «طباعة» ← «اختار العملية المراد طباعتها» (الأحدث الأول) والورقة بسطورها
select tst.eq((ph.transfer_list() #>> '{0,to}') || ':' || (ph.transfer_list() #>> '{0,lines}'), 'هالك تجربة:1', 'آخر تحويل أول واحد في القايمة');
select tst.eq(jsonb_array_length(ph.transfer_list('وصلت الفاتورة')), 1, 'البحث بالملاحظات');
select tst.eq((select concat_ws(':', v ->> 'from_name', v ->> 'note', v #>> '{lines,0,item_id}', v #>> '{lines,0,expiry}', round((v #>> '{lines,0,units}')::numeric), v #>> '{lines,0,memo}')
               from ph.transfer_view((ph.transfer_list('وصلت الفاتورة') #>> '{0,id}')::bigint) v), 'مخزن انتظار تجربة:وصلت الفاتورة:700:2030-03:6:رف 2', 'التحويل بسطوره وملاحظة الصنف');
select tst.fails($$select ph.transfer_view(-1)$$, 'مش موجود', 'تحويل مش موجود');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.transfer_list()$$, 'مش مسموح', 'الكاشير مايشوفش التحويلات');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');reset role;
select tst.eq((select count(*) from ph.stock_moves where doc_type = 'transfer'), 4::bigint, 'حركتين لكل سطر: خارج وداخل');
select tst.eq((select string_agg(l.name || '=' || round(x.q), ' | ' order by l.id)
               from (select location_id, sum(qty_units) as q from ph.stock_balances where item_id = 700 group by 1) x join ph.locations l on l.id = x.location_id),
              'الرئيسي=6 | مخزن انتظار تجربة=4 | هالك تجربة=4', 'الأرصدة بعد التحويلين');
select tst.eq((select memo from ph.transfer_lines where item_id = 700 and expiry_month = '2030-03'), 'رف 2', 'ملاحظة الصنف (M) اتحفظت');

-- «جرد المخزون» (Ctrl+U): للمالك والمدير؛ سطر لكل صنف × مخزن، والفرق مستند جرد لكل مخزن
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.batches (item_id, expiry, public_price, source) values (701, '2029-01-28', 25, 'opening'), (701, '2031-01-28', 25, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 701, b.id, (select m from mv_t), case when b.expiry = '2029-01-28' then -2 else 5 end, 'adjust', 0 from ph.batches b where b.item_id = 701;
update ph.settings set allow_negative_stock = false where id = 1;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.count_sheet(null, null, null, null)$$, 'مش مسموح', 'الصيدلي مايجردش');
select tst.fails($$select ph.save_stock_count('{"rows":[{"item_id":700,"location_id":1,"units":1}]}')$$, 'مش مسموح', 'ولا يعدّل');
select tst.fails($$select ph.count_item_sheet(700)$$, 'مش مسموح', 'ولا «جرد الصنف»');
select tst.fails($$select ph.count_mark(array[700]::bigint[])$$, 'مش مسموح', 'ولا يعلّم «آخر جرد»');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg((x ->> 'store') || '=' || round((x ->> 'units')::numeric), ' | ' order by (x ->> 'location_id')::int)
               from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MOVE', 'DEMO MOVE CAP')) x),
              'الرئيسي=6 | مخزن انتظار تجربة=4 | هالك تجربة=4', 'المالك: سطر لكل مخزن فيه الصنف، ومن صنف لصنف');
select tst.eq(jsonb_array_length(ph.count_sheet(null, array[32000], null, null)), 0, 'فئة مفيهاش أصناف = مفيش سطور');
select tst.eq((select count(*) from jsonb_array_elements(ph.count_names(null, null)) x where x ->> 'name' = 'DEMO MOVE CAP'), 1::bigint, 'وفي أسامي «من صنف لصنف»');
select tst.eq((ph.save_stock_count(jsonb_build_object('client_uuid', '77777777-0000-0000-0000-000000000001', 'rows', jsonb_build_array(
  jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', 5),
  jsonb_build_object('item_id', 700, 'location_id', (select w from mv_t), 'units', 4)))) ->> 'changed')::int, 1, 'جرد مخزنين: واحد بس فيه فرق (الرئيسي 6 ← 5)');
select tst.eq((ph.save_stock_count(jsonb_build_object('client_uuid', '77777777-0000-0000-0000-000000000001', 'rows', jsonb_build_array(
  jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', 5)))) ->> 'repeat')::boolean, true, 'نفس الحفظ تاني مابيتسجلش مرتين');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', 9))))
               -> 'nos' ->> 0) like 'CNT-%', true, 'زيادة 4: مستند جرد');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', -1)))),
  'اكتب الكمية بعد', 'الكمية بعد مش سالبة');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', 1),
  jsonb_build_object('item_id', 700, 'location_id', (select m from mv_t), 'units', 2)))), 'متكرر', 'نفس الصنف والمخزن مرتين مرفوض');
select tst.eq(jsonb_array_length(ph.count_sheet(current_date - 1, null, 'DEMO MOVE', 'DEMO MOVE CAP')), 0, 'اللي اتجرد النهارده مش في «لم يتم جردها منذ امبارح»');
select tst.eq(jsonb_array_length(ph.count_sheet(current_date + 2, null, 'DEMO MOVE', 'DEMO MOVE CAP')), 3, 'وفي «منذ بعد بكرة»');
select tst.eq((select (x ->> 'x')::boolean from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MINUS', 'DEMO MINUS DROP')) x), true, 'صلاحية رصيدها سالب: [X]');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 3)))),
  'Ctrl+B', 'ومايتعدلش من الجرد');
-- 202612170400: زي فارما فلاي «قائمة بأصناف لها ارصدة سالبة»: سطر لكل تاريخ صلاحية رصيده سالب
select tst.eq((select (x ->> 'expiry') || ': ' || round((x ->> 'units')::numeric) from jsonb_array_elements(ph.count_negative()) x where (x ->> 'item_id')::int = 701), '01/2029: -2',
  '«الأصناف ذات الأرصدة السالبة» سطر للتاريخ السالب بس');
reset role;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 700 and location_id = (select m from mv_t)), 9::numeric, 'الرئيسي بقى 9');
select tst.eq((select count(*) from ph.stock_moves where doc_type = 'count'), 2::bigint, 'حركتين جرد: نقص 1 وزيادة 4');
select tst.eq((select count(*) from ph.stock_counts where status = 'posted' and no like 'CNT-%'), 2::bigint, 'مستندين جرد مترحّلين');
select tst.eq((select last_counted is not null from ph.items where id = 700), true, '«آخر جرد» اتكتب');
-- 202612092200: الأصناف اللي ليها رصيد بس، و«اخر جرد مسجل»، والسالب بالسعر والفئة
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select count(*) from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MOVE', 'DEMO MOVE CAP')) x where x ->> 'last_counted' ~ '^\d{4}/\d{2}/\d{2} \d{2}:\d{2}$'), 3::bigint, 'سطر الجرد فيه «اخر جرد مسجل»');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 700, 'location_id', (select w from mv_t), 'units', 0)))) ->> 'changed')::int, 1, 'مخزن الانتظار اتجرد صفر');
select tst.eq(jsonb_array_length(ph.count_sheet(null, null, 'DEMO MOVE', 'DEMO MOVE CAP')), 2, 'المخزن اللي رصيده صفر مش في الجرد (زي فارما فلاي)');
-- 202612170400: «جرد الصنف [F6]» بالكود زي فارما فلاي: كل مخازن الصنف حتى اللي رصيده فيها صفر، وصنف مالوش رصيد خالص = سطر بصفر في مخزن البيع
select tst.eq((select string_agg((x ->> 'store') || '=' || round((x ->> 'units')::numeric), ' | ' order by (x ->> 'location_id')::int)
               from jsonb_array_elements(ph.count_item_sheet(700)) x), 'الرئيسي=9 | مخزن انتظار تجربة=0 | هالك تجربة=4', 'جرد الصنف: كل مخازنه والصفر كمان');
reset role;
insert into ph.items (id, name_en, pack_parts, public_price) values (7017, 'DEMO NEVER STOCKED', 1, 10);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg((x ->> 'store') || '=' || round((x ->> 'units')::numeric) || ':' || (x ->> 'x'), ' | ') from jsonb_array_elements(ph.count_item_sheet(7017)) x),
              'الرئيسي=0:false', 'صنف عمره ما كان ليه رصيد: سطر بصفر في مخزن البيع');
select tst.eq(jsonb_array_length(ph.count_item_sheet(1)), 0, 'صنف مالوش رصيد في المخزن (أصناف متنوعة) مالوش جرد');
-- ☐ «اتعدّ ومطابق»: «آخر جرد» بس، والرصيد مايتلمسش
select tst.eq(ph.count_mark(array[7017, 1]::bigint[]), 1, '☐: «آخر جرد» للصنف اللي ليه رصيد بس');
select tst.eq((select last_counted is not null from ph.items where id = 7017), true, '«آخر جرد» اتكتب');
select tst.eq((select count(*) from ph.stock_moves where item_id = 7017), 0::bigint, 'والرصيد ماتلمسش');
select tst.fails($$select ph.count_mark('{}'::bigint[])$$, 'مفيش أصناف متعلّمة', 'من غير أصناف مرفوض');
-- 202612093800: «مخزن واحد .. اختيار مخزن» (فاضي = كل المخازن)
select tst.eq((select string_agg(x ->> 'store', ' | ') from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MOVE', 'DEMO MOVE CAP', (select m from mv_t))) x), 'الرئيسي', 'مخزن واحد: سطوره بس');
select tst.eq((select count(*) from jsonb_array_elements(ph.count_names(null, null, (select w from mv_t))) x where x ->> 'name' = 'DEMO MOVE CAP'), 0::bigint, 'الصنف مش في أسامي مخزن رصيده فيه صفر');
select tst.eq((select count(*) from jsonb_array_elements(ph.count_names(null, null, (select m from mv_t))) x where x ->> 'name' = 'DEMO MOVE CAP'), 1::bigint, 'وفي أسامي المخزن اللي فيه رصيده');
select tst.eq(jsonb_array_length(ph.count_sheet(null, null, 'DEMO MOVE', 'DEMO MOVE CAP', null)), 2, 'p_store فاضي = كل المخازن');
select tst.eq((select (x ? 'price') and (x ? 'cat') from jsonb_array_elements(ph.count_negative()) x where (x ->> 'item_id')::int = 701), true, 'السالب فيه سعر البيع والفئة');
-- 202612093900: «تعديل المخزون» على مخزن مختار زي فارما فلاي (فاضي = الافتراضي)
select tst.eq(ph.adjust_item('700', (select m from mv_t)) ->> 'onhand', ph.adjust_item('700') ->> 'onhand', 'تعديل المخزون: من غير مخزن = الافتراضي');
select tst.eq((ph.adjust_item('700', (select w from mv_t)) ->> 'onhand')::numeric, 0::numeric, 'رصيد الصنف في مخزن الانتظار صفر');
create temp table aj_t as select (ph.adjust_item('700') ->> 'onhand')::numeric as main_before;
select tst.eq(ph.save_stock_adjust(jsonb_build_object('location_id', (select w from mv_t), 'lines', jsonb_build_array(jsonb_build_object('item_id', 700, 'op', 'add', 'units', 3, 'expiry', '2031-03')))) ->> 'store', 'مخزن انتظار تجربة', 'الحفظ على المخزن المختار');
select tst.eq((ph.adjust_item('700', (select w from mv_t)) ->> 'onhand')::numeric, 3::numeric, 'الإضافة نزلت في مخزن الانتظار');
select tst.eq((ph.adjust_item('700') ->> 'onhand')::numeric, (select main_before from aj_t), 'والمخزن الافتراضي ماتغيرش');
select tst.fails($$select ph.save_stock_adjust('{"location_id":999999,"lines":[{"item_id":700,"op":"zero"}]}')$$, 'المخزن ده مش موجود', 'مخزن مش موجود');
drop table aj_t;
reset role;
drop table mv_t;

-- ------------------------------------------------------------------ قايمة «ملفات» (2026-12-08)
-- «برنامج المستخدمين»: اسم الدخول | ID | مشرف، الاضافة والتعديل والحذف، «تحديد القوائم» على الدفتر نفسه، وسجل الدخول والخروج
insert into auth.config values ('jwt_secret', repeat('t', 40)) on conflict (key) do nothing;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(':', x ->> 'no', x ->> 'username', x ->> 'admin'), ' ' order by (x ->> 'no')::int) from jsonb_array_elements(ph.user_list()) x),
              '1:owner:true 2:cashier:false 3:pharmacist:false', '«برنامج المستخدمين»: اسم الدخول | ID | مشرف');
select set_config('tst.u', ph.save_user('{"username":"Demo.User","name":"مستخدم تجربة","password":"demo-pass-1","admin":false,"perms":{"sales_discount":false,"junk":true,"sell_cash":"x"}}') ->> 'id', false);
select tst.eq((select concat_ws(' / ', x ->> 'no', x ->> 'username', x ->> 'role', x ->> 'perms') from jsonb_array_elements(ph.user_list()) x where x ->> 'id' = current_setting('tst.u')),
              '4 / demo.user / pharmacist / {"sales_discount": false}', 'مستخدم جديد: رقمه اللي بعده، صيدلي، والصلاحيات المعروفة بس');
select tst.fails($$select ph.save_user('{"username":"demo.user","name":"تاني","password":"demo-pass-2"}')$$, 'موجود', 'اسم الدخول متكرر');
select tst.fails($$select ph.save_user('{"username":"short.pass","name":"تاني","password":"123"}')$$, '8 حروف', 'كلمة سر قصيرة');
select tst.fails($$select ph.save_user('{"username":"اسم","name":"تاني","password":"demo-pass-2"}')$$, 'اسم الدخول', 'اسم دخول بالعربي');
select tst.fails($$select ph.save_user('{"id":"00000000-0000-0000-0000-0000000000a1","username":"owner","name":"المالك","admin":false}')$$, 'مايتشالش', '«مشرف» مايتشالش من حسابك');
select tst.eq((select x ->> 'menus' from jsonb_array_elements(ph.save_user_menus(current_setting('tst.u')::uuid, array['sales', 'returns', 'sales', ' '])) x
               where x ->> 'id' = current_setting('tst.u')), '["returns", "sales"]', '«تحديد القوائم»: البيع والمرتجع بس');
select tst.fails($$select ph.save_user_menus('00000000-0000-0000-0000-0000000000a1', array['sales'])$$, 'كل القوايم', 'المالك بيدخل كله');
-- الدخول بالحساب الجديد: القوايم والصلاحيات مع المفتاح، وسطر في سجل الدخول
select set_config('tst.l', ph.login('demo.user', 'demo-pass-1')::text, false);
select tst.eq((select concat_ws(' / ', j ->> 'role', j ->> 'menus', j ? 'token', j ? 'log_id') from (select current_setting('tst.l')::jsonb as j) x),
              'pharmacist / ["returns", "sales"] / t / t', 'الدخول بيرجّع القوايم وسطر السجل');
select tst.as_user(current_setting('tst.u'));
select tst.eq(ph.my_access() ->> 'menus', '["returns", "sales"]', 'والشاشة بتسأل عن قوايمه');
select ph.log_out((current_setting('tst.l')::jsonb ->> 'log_id')::bigint);
select tst.fails($$select ph.user_list()$$, 'مش مسموح', 'غير المشرف مايفتحش برنامج المستخدمين');
reset role;
-- قبل كل طلب: دالة شاشة مش من قوايمه مرفوضة، وقوايمه والبحث والقراية لأ
select set_config('request.method', 'POST', false);
select set_config('request.path', '/rpc/save_transfer', false);
select tst.fails($$select ph.menu_gate()$$, 'مش من القوايم', 'تحويل المخازن مش من قوايمه: مرفوض من الدفتر');
select set_config('request.path', '/rpc/post_sale', false);
select ph.menu_gate();
select set_config('request.path', '/rpc/v_item_list', false);
select ph.menu_gate();
select set_config('request.path', '/items', false);
select tst.fails($$select ph.menu_gate()$$, 'مش من القوايم', 'ولا يعدّل كارت صنف');
select set_config('request.method', 'GET', false);
select ph.menu_gate();
select set_config('request.method', 'POST', false);
select set_config('request.path', '/rpc/save_transfer', false);
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.menu_gate();
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select ph.menu_gate();
select tst.eq(true, true, 'المالك واللي مالوش قوايم محددة بيعدّوا، والبيع والبحث كمان');
select set_config('request.path', '', false);
select tst.eq((select concat_ws(' / ', l.machine, l.at_out is not null) from ph.login_log l where l.user_id = current_setting('tst.u')::uuid), 'الجهاز ده / t',
              'سجل الدخول: الجهاز ووقت الخروج');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(' / ', x ->> 'username', x ->> 'machine', x ->> 'at_out' is not null), ' | ') from jsonb_array_elements(ph.login_report('{}')) x),
              'demo.user / الجهاز ده / t', '«تقرير الدخول والخروج»');
-- مشرف = مدير: يفتح برنامج المستخدمين، بس مايعدّلش حساب المالك ولا يحذف نفسه
select ph.save_user(jsonb_build_object('id', current_setting('tst.u'), 'username', 'demo.user', 'name', 'مستخدم تجربة', 'admin', true));
select tst.eq((select role from ph.staff where user_id = current_setting('tst.u')::uuid), 'manager', 'مشرف = مدير');
-- المشرف بيدخل كل القوايم زي فارما فلاي (حتى لو كان متحدد له قوايم قبل ما يبقى مشرف)
select tst.as_user(current_setting('tst.u'));
select tst.eq(ph.my_access() ->> 'menus', null::text, 'المشرف: الشاشة بتفتح كل القوايم');
reset role;
select set_config('request.method', 'POST', false);
select set_config('request.path', '/rpc/save_transfer', false);
select ph.menu_gate();
select set_config('request.path', '', false);
select tst.eq(true, true, 'والدفتر مابيقفلش عليه تحويل المخازن');
-- الدفعة 77: صلاحيات «برنامج المستخدمين» على الدفتر نفسه (زي Users.Can* في فارما فلاي). مفتاح ناقص = مسموح، والمالك مابيتقفلش عليه
update ph.staff set perms = ph.perms_clean('{"change_item":false,"exchange":false,"show_money_moves":false,"show_account_moves":false}')
 where user_id = current_setting('tst.u')::uuid;
select set_config('request.method', 'PATCH', false);
select set_config('request.path', '/items', false);
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'من غير «يمكنه تعديل الاصناف»: الدفتر بيرفض تعديل الصنف');
select set_config('request.path', '/item_barcodes', false);
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'ولا باركود الصنف');
select set_config('request.method', 'GET', false);
select ph.menu_gate();
select set_config('request.method', 'POST', false);
select set_config('request.path', '/rpc/save_exchange', false);
select tst.fails($$select ph.menu_gate()$$, 'غير مسموح لك اجراء تبادل', 'من غير «يمكنه اجراء عمليات تبادل»: مايحفظش تبادل');
select set_config('request.path', '/rpc/finish_exchange', false);
select tst.fails($$select ph.menu_gate()$$, 'غير مسموح لك اجراء تبادل', 'ولا ينهي عملية تبادل');
select set_config('request.path', '/rpc/customer_exchange', false);
select tst.fails($$select ph.menu_gate()$$, 'غير مسموح لك اجراء تبادل', 'ولا يفتح «مبيعات آجلة مع الاستبدال»');
select set_config('request.path', '/rpc/account_moves_last', false);
select tst.fails($$select ph.menu_gate()$$, 'ليس لديك الصلاحية لاتمام العملية', 'من غير «حركة الحسابات النقدية والبنوك»: مفيش «الحركة»');
select set_config('request.path', '/rpc/report_money', false);
select tst.fails($$select ph.menu_gate()$$, 'ليس لديك الصلاحية لاتمام العملية', 'من غير «حركة المصروفات والمقبوضات»: مفيش تقرير الإيرادات والمصروفات');
select set_config('request.path', '/rpc/save_transfer', false);
select ph.menu_gate();
update ph.staff set perms = '{"change_item":false}' where user_id = '00000000-0000-0000-0000-0000000000a1';
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('request.method', 'PATCH', false);
select set_config('request.path', '/items', false);
select ph.menu_gate();
update ph.staff set perms = '{}' where user_id in ('00000000-0000-0000-0000-0000000000a1', current_setting('tst.u')::uuid);
select tst.as_user(current_setting('tst.u'));
select ph.menu_gate();
select set_config('request.method', 'POST', false);
select set_config('request.path', '', false);
select tst.eq(true, true, 'الصلاحيات: باقي الشاشات والقراية عادي، والمالك مابيتقفلش عليه، والمفتاح الناقص مسموح');
set role authenticated;
select tst.as_user(current_setting('tst.u'));
select tst.eq(jsonb_array_length(ph.user_list()), 4, 'المشرف بيفتح برنامج المستخدمين');
select tst.fails($$select ph.save_user('{"id":"00000000-0000-0000-0000-0000000000a1","username":"owner","name":"x2","admin":true}')$$, 'حساب المالك', 'ومايعدّلش حساب المالك');
select tst.fails(format('select ph.delete_user(%L)', current_setting('tst.u')), 'حسابك انت', 'ولا يحذف نفسه');
select tst.fails($$select ph.delete_user('00000000-0000-0000-0000-0000000000a1')$$, 'مايتحذفش', 'ولا يحذف المالك');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select count(*) from jsonb_array_elements(ph.delete_user(current_setting('tst.u')::uuid)) x where x ->> 'username' = 'demo.user'), 0::bigint, '«حذف» المستخدم');
select tst.eq((select active from ph.staff where user_id = current_setting('tst.u')::uuid), false, 'والحساب اتقفل (حركاته باسمه بتفضل)');

-- «أنواع الوظائف» و«كروت الموظفين» و«كروت مندوبين التوصيل»
select set_config('tst.j', ph.job_save(null, 'صيدلي تجربة') ->> 'id', false);
select tst.fails($$select ph.job_save(null, ' صيدلي تجربة ')$$, 'موجودة', 'وظيفة متكررة');
select set_config('tst.e', ph.emp_save(jsonb_build_object('kind', 'employee', 'name', 'موظف تجربة', 'job_id', current_setting('tst.j'), 'joined_on', '2026-01-10',
  'salary', 3000, 'id_card', ' 123 ', 'married', true)) ->> 'id', false);
select tst.fails($$select ph.emp_save('{"kind":"employee","name":" موظف تجربة "}')$$, 'تمت اضافة اسم هذا الموظف من قبل', 'نفس اسم الموظف مايتضافش مرتين (زي فارما فلاي)');
select tst.eq(ph.emp_save(jsonb_build_object('kind', 'employee', 'id', current_setting('tst.e'), 'name', 'موظف تجربة', 'job_id', current_setting('tst.j'),
  'joined_on', '2026-01-10', 'salary', 3000, 'id_card', '123', 'married', true)) ->> 'id', current_setting('tst.e'), 'وتعديل نفس الكارت باسمه عادي');
select tst.eq((select concat_ws(' / ', x ->> 'no', x ->> 'name', x ->> 'joined_on', x ->> 'salary', x ->> 'id_card', x ->> 'married', x ->> 'active')
               from jsonb_array_elements(ph.emp_list('employee') -> 'rows') x), '1 / موظف تجربة / 2026-01-10 / 3000.00 / 123 / true / true', 'كارت الموظف بالراتب والوظيفة');
select tst.fails(format('select ph.job_delete(%s)', current_setting('tst.j')), 'عليها 1 موظف', 'وظيفة عليها موظف ماتتحذفش');
select tst.fails($$select ph.emp_save('{"kind":"employee","name":"x2","salary":-5}')$$, 'بالسالب', 'الراتب مش سالب');
select tst.fails($$select ph.emp_save('{"kind":"employee","name":"x2","joined_on":"10/1/2026"}')$$, 'التاريخ', 'تاريخ غلط');
-- زي فارما فلاي: «ارقام التليفون» قايمة، «المدينة»، و«رقم التعريف الشخصى» مايتكررش
select tst.eq((ph.emp_save(jsonb_build_object('kind', 'employee', 'id', current_setting('tst.e'), 'name', 'موظف تجربة', 'job_id', current_setting('tst.j'),
  'joined_on', '2026-01-10', 'salary', 3000, 'married', true, 'city', ' مدينة تجربة ', 'pin', '4421',
  'phones', jsonb_build_array(' 01000000001 ', '', '01000000002', '01000000001'))) -> 'list' -> 'rows' -> 0) - array['id', 'no', 'kind', 'name', 'job_id', 'joined_on',
  'salary', 'id_card', 'insurance_no', 'birth_date', 'nationality', 'address', 'email', 'start_time', 'work_hours', 'weekly_off', 'left_on', 'notes', 'active'],
  '{"pin": 4421, "city": "مدينة تجربة", "phone": "01000000001", "phones": ["01000000001", "01000000002"], "married": true}'::jsonb,
  'الأرقام بالترتيب من غير الفاضي والمكرر، وأول رقم هو «التليفون»');
select tst.fails($$select ph.emp_save('{"kind":"delivery","name":"مندوب pin","pin":"4421"}')$$, 'رقم التعريف المدخل تم استخدامه من قبل', 'رقم التعريف مايتكررش (ولا على مندوب)');
select tst.fails($$select ph.emp_save('{"kind":"employee","name":"x3","pin":"12ab"}')$$, 'أرقام بس', 'رقم التعريف أرقام');
select tst.eq((ph.emp_save(jsonb_build_object('kind', 'employee', 'id', current_setting('tst.e'), 'name', 'موظف تجربة', 'job_id', current_setting('tst.j'),
  'joined_on', '2026-01-10', 'salary', 3000, 'married', true, 'pin', '4421', 'phone', '01000000003')) #>> '{list,rows,0,phones}'), '["01000000003"]',
  'شاشة قديمة بتبعت «phone» واحد: يبقى هو القايمة، ونفس رقم التعريف على نفس الكارت عادي');
select tst.eq((select x ->> 'active' from jsonb_array_elements(ph.emp_delete(current_setting('tst.e')::integer, false) -> 'rows') x), 'false', '«حذف» = المحذوفة');
select tst.eq(jsonb_array_length(ph.emp_list('delivery') -> 'rows'), 0, 'المندوبين لوحدهم');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.emp_list('employee')$$, 'مش مسموح', 'الصيدلي مايشوفش كروت الموظفين (فيها المرتبات)');
select tst.fails($$select ph.job_list()$$, 'مش مسموح', 'ولا الوظايف');

-- «اعدادات فلاى» (المالك بس يعدّل) و«عمل نسخة احتياطية»
select tst.fails($$select ph.settings_get()$$, 'مش مسموح', 'الصيدلي مايفتحش الإعدادات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', s ->> 'cashier_name', s ->> 'backup_dirs', s ->> 'backup_keep', s ->> 'can_edit') from ph.settings_get() s),
              'POS / ["D:\\AgzaBackups"] / 8 / true', 'الإعدادات الأول: اسم الكاشير POS، والنسخ في D:\AgzaBackups وآخر 8');
select tst.fails($$select ph.save_settings('{"pharmacy_name":"صيدلية تجربة","backup_dirs":["backups"]}')$$, 'فولدر على الجهاز', 'مكان النسخ لازم مسار كامل');
select tst.fails($$select ph.save_settings('{"pharmacy_name":"صيدلية تجربة","backup_dirs":[]}')$$, 'من مكان لـ 3', 'ومكان واحد على الأقل');
select tst.eq((select concat_ws(' / ', s ->> 'name_en', s ->> 'tel', s ->> 'backup_dirs', s ->> 'backup_every_hours')
               from ph.save_settings('{"pharmacy_name":"صيدلية تجربة","name_en":"Demo Pharmacy","tel":"0100","backup_dirs":["D:\\Agza1"," E:\\Agza2 "],"backup_every_hours":2}') s),
              'Demo Pharmacy / 0100 / ["D:\\Agza1", "E:\\Agza2"] / 2', 'حفظ بيانات المنشأة والنسخ');
select tst.eq((ph.request_refresh('backup') ->> 'repeat')::boolean, false, '«عمل نسخة احتياطية» = طلب للجهاز');
select tst.eq((select s #>> '{backup_pending,state}' is null and s -> 'backup_pending' is not null from ph.settings_get() s), true, 'والإعدادات بتقول إنه مستني');
select ph.save_user(jsonb_build_object('id', '00000000-0000-0000-0000-0000000000b1', 'username', 'pharmacist', 'name', 'صيدلي', 'admin', true));
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.settings_get() ->> 'can_edit')::boolean, false, 'المشرف بيشوف الإعدادات');
select tst.fails($$select ph.save_settings('{"pharmacy_name":"x2","backup_dirs":["D:\\x"]}')$$, 'مش مسموح', 'بس المالك اللي يعدّلها');
reset role;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
-- «تقرير النواقص» زي فارما فلاي: القوايم الأربعة («كل الشركات»، «لشركة معينة»، الحقيبة، العامة) والعمليات
insert into ph.suppliers (name, kind, short) values ('مخزن نواقص تجربة', 'warehouse', 'SHT');
create temp table st_sh as select (select min(id) from ph.suppliers where active and short is distinct from 'SHT') as bag, (select max(id) from ph.suppliers where short = 'SHT') as sup;
grant select on st_sh to authenticated;
update ph.items set reorder_general = false, reorder_visible = false, bag_id = null, reorder_note = null, min_stock = 0 where reorder_general or reorder_visible or bag_id is not null;
update ph.items set reorder_visible = true, min_stock = 100000, supplier_id = (select sup from st_sh) where id = 500;   -- «كل الشركات» وتحت حده
update ph.items set bag_id = (select bag from st_sh), min_stock = 100000, supplier_id = (select bag from st_sh) where id = 600;                                -- في حقيبة
create temp view st_rows as select l.k, string_agg(x ->> 'code', ',' order by (x ->> 'code')::bigint) as codes
  from (values ('all'), ('bag'), ('vendor'), ('general')) l (k)
  left join lateral jsonb_array_elements(ph.shortages(jsonb_build_object('list', l.k, 'id', case l.k when 'bag' then (select bag from st_sh) when 'vendor' then (select sup from st_sh) end)) -> 'rows') x on true
  group by l.k;
grant select on st_rows to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.shortages('{"list":"all"}')$$, 'مش مسموح', 'الكاشير مايفتحش تقرير النواقص');
select tst.eq(ph.shortage_lists(), null::jsonb, 'ولا قايمة الحقائب');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=500 bag=600 general=- vendor=500', 'كل قايمة بأصنافها: كل الشركات من غير حقيبة، والحقيبة، والشركة = مورد الصنف');
select tst.eq((select concat_ws(' / ', l ->> 'all', l ->> 'general', (select x ->> 'n' from jsonb_array_elements(l -> 'bags') x where (x ->> 'id')::integer = (select bag from st_sh))) from ph.shortage_lists() l),
              '1 / 0 / 1', '«اختيار المورد»: الحقائب وعدد أصنافها');
select tst.fails($$select ph.shortages('{"list":"bag"}')$$, 'اختار الحقيبة', 'الحقيبة لازم تتختار');
select tst.fails($$select ph.shortage_move('{"ids":[],"to":"normal"}')$$, 'علّم صنف', 'من غير أصناف');
select tst.fails($$select ph.shortage_move('{"ids":[500],"to":"bag"}')$$, 'اختار المورد', 'الحقيبة من غير مورد');
select tst.eq((ph.shortage_move(jsonb_build_object('ids', jsonb_build_array(500), 'to', 'bag', 'bag_id', (select bag from st_sh))) ->> 'n')::integer, 1, '«الى حقيبة مورد»');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=- bag=500,600 general=- vendor=-', 'الصنف راح الحقيبة وطلع من كل الشركات');
select tst.eq((ph.shortage_move('{"ids":[600],"to":"normal"}') ->> 'n')::integer, 1, '«الى النواقص العادية»');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=600 bag=500 general=- vendor=-', 'ورجع كل الشركات من غير حقيبة');
select tst.eq((ph.shortage_general('{"on":[500]}') ->> 'on')::integer, 1, '«ن»: للنواقص العامة لما التقرير يتقفل');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=600 bag=- general=500 vendor=-', 'العامة لوحدها: من غير حقيبة');
select tst.eq((ph.shortage_general('{"off":[500]}') ->> 'off')::integer, 1, '«ن» اتشالت: من العامة لكل الشركات');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=500,600 bag=- general=- vendor=500', 'رجع كل الشركات');
-- 202612094300: «تقرير نواقص المخزن الأفتراضى ولها رصيد فى مخازن اخرى»
reset role;
update ph.items set reorder_visible = true, min_stock = 100000 where id = 700;
select set_config('tst.sh700', (select concat_ws(':', '700', round(sum(qty_units) filter (where location_id = (select id from ph.locations where is_default_sale)) / 2, 1),
  round(sum(qty_units) filter (where location_id = (select id from ph.locations where name = 'مخزن انتظار تجربة')) / 2, 1)) from ph.stock_balances where item_id = 700), false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select string_agg(concat_ws(':', x ->> 'code', x ->> 'have', x ->> 'other'), ',') from jsonb_array_elements(ph.shortages('{"list":"all","only_default":true}') -> 'rows') x),
              current_setting('tst.sh700'), 'الموجود = المخزن الافتراضى بس، والرصيد في المخزن التاني من غير الهالك، واللي مالوش رصيد برّه مابيظهرش');
select tst.eq((ph.shortages('{"list":"all"}') #> '{rows,0}') ? 'other', false, 'من غير المربع التقرير زي ما هو');
reset role;
update ph.items set reorder_visible = false, min_stock = 0 where id = 700;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');select tst.fails($$select ph.shortage_remove('{"id":600}')$$, 'للمالك بس', 'الصيدلي مايشيلش صنف من النواقص');
select tst.fails($$select ph.shortage_po('{"lines":[{"id":500,"packs":2}]}')$$, 'اختار المورد', 'أمر شراء من غير مورد');
select tst.fails(format($f$select ph.shortage_po('{"supplier_id":%s,"lines":[{"id":500,"packs":0}]}')$f$, (select sup from st_sh)), 'كمية', 'كمية صفر');
select set_config('tst.po', ph.shortage_po(jsonb_build_object('supplier_id', (select sup from st_sh), 'lines', '[{"id":500,"packs":3},{"id":600,"packs":1.5}]'::jsonb))::text, false);
select tst.eq((select concat_ws(' / ', left(current_setting('tst.po')::jsonb ->> 'no', 3), current_setting('tst.po')::jsonb ->> 'n',
               (select status from ph.purchase_orders where id = (current_setting('tst.po')::jsonb ->> 'id')::bigint),
               (select string_agg(item_id || 'x' || packs, ',' order by item_id) from ph.purchase_order_lines where order_id = (current_setting('tst.po')::jsonb ->> 'id')::bigint))),
              'PO- / 2 / sent / 500x3.00,600x1.50', '«تحويل الى امر شراء»: أمر شراء بالأصناف وكمياتها');
select tst.eq((select x ->> 'note' from jsonb_array_elements(ph.shortages('{"list":"all"}') -> 'rows') x where x ->> 'code' = '500'),
              'طلب من ' || (select coalesce(nullif(btrim(short), ''), name) from ph.suppliers where id = (select sup from st_sh)) || ' يوم ' || to_char(now() at time zone 'Africa/Cairo', 'DD-MM'),
              'والصنف اتكتب عليه «طلب من … يوم …» في ملاحظات التقرير');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.shortage_remove('{"id":600}') ->> 'id')::bigint, 600::bigint, 'المالك يشيل الصنف من النواقص');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=500 bag=- general=- vendor=500', 'واتشال من كل القوايم');
reset role;
update ph.items set reorder_visible = true, bag_id = (select bag from st_sh) where id = 500;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(k || '=' || coalesce(codes, '-'), ' ' order by k) from st_rows), 'all=500 bag=500 general=- vendor=500', 'المتأجل وعليه حقيبة: بيظهر في كل الشركات وفي حقيبته');
reset role;

-- شاشة البيع زي فارما فلاي (2026-12-09): «Primary Vendor» في مربع الصنف وعمود «المورد» في البحث، والرصيد اللي صلاحيته خلصت لوحده،
--   و«حفظ للإسترجاع» / «تذاكر مبيعات محفوظة» في الدفتر. في transaction بيترجع
begin;
insert into ph.suppliers (name, kind) values ('مورد أساسي تجربة', 'warehouse');
update ph.items set supplier_id = (select id from ph.suppliers where name = 'مورد أساسي تجربة') where id = 500;
insert into ph.batches (item_id, expiry, public_price, source) values (500, current_date - 30, 30, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 500, b.id, (select id from ph.locations where is_default_sale order by id limit 1), 3, 'adjust', 0
  from ph.batches b where b.item_id = 500 and b.expiry = current_date - 30;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.pos_item('500') ->> 'supplier', 'مورد أساسي تجربة', 'الصنف في البيع بمورده الأساسي');
select tst.eq((ph.pos_item('500') ->> 'expired_units')::numeric, 3::numeric, 'والرصيد اللي صلاحيته خلصت لوحده (3 شرايط)');
select tst.eq((select count(*) from jsonb_array_elements(ph.pos_item('500') -> 'batches') x where (x ->> 'expiry')::date < current_date), 0::bigint,
              'والصلاحية اللي خلصت مش في قايمة «اختار الصلاحية»');
select tst.eq((select supplier from ph.v_item_list where id = 500), 'مورد أساسي تجربة', '«بحث عن صنف»: عمود المورد');
select tst.fails($$select ph.hold_sale('{"name": " ", "bill": {"lines": [{"id": 500}]}}')$$, 'ادخل اسم', 'حفظ للإسترجاع من غير اسم');
select tst.fails($$select ph.hold_sale('{"name": "x", "bill": {"lines": []}}')$$, 'فاضية', 'ولا فاتورة فاضية');
select (ph.hold_sale('{"name": " زبون الشباك ", "total": 70, "bill": {"lines": [{"id": 500, "packs": 2}, {"id": 600, "packs": 1}], "disc": 0}}') ->> 'id')::bigint as hid \gset
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'lines', x ->> 'total', x ->> 'by') from jsonb_array_elements(ph.held_list('sale')) x), 'زبون الشباك / 2 / 70.00 / كاشير',
              '«تذاكر مبيعات محفوظة»: باسمها وعدد أصنافها ومين حفظها');
select tst.eq(jsonb_array_length(ph.held_list('return')), 0, 'والمرتجعات لوحدها');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(jsonb_array_length(ph.take_held(:hid) #> '{bill,lines}'), 2, '«تحميل» من جهاز تاني: الفاتورة بأصنافها');
select tst.fails(format($$select ph.take_held(%s)$$, :hid), 'قبل كده', 'والتذكرة مابتتحمّلش مرتين');
select tst.eq(jsonb_array_length(ph.held_list('sale')), 0, 'واتشالت من القايمة');
select (ph.hold_sale('{"name": "تانية", "bill": {"lines": [{"id": 600}]}}') ->> 'id')::bigint as hid2 \gset
select tst.eq(ph.drop_held(:hid2) ->> 'name', 'تانية', '«الغاء» تذكرة');
select tst.fails(format($$select ph.take_held(%s)$$, :hid2), 'قبل كده', 'واللي اتلغت مابتتحمّلش');
-- الرد ضاع (202612250200): نفس الرقم = نفس التذكرة، ونفس الشاشة بتحمّلها تاني، وفاتورة اتباعت بتشيل تذكرتها
select set_config('tst.hu', ph.hold_sale('{"client_uuid": "12250000-0000-0000-0000-0000000000a1", "name": "ضايعة", "total": 5, "bill": {"lines": [{"id": 600}]}}') ->> 'id', false);
select tst.eq(ph.hold_sale('{"client_uuid": "12250000-0000-0000-0000-0000000000a1", "name": "ضايعة 2", "total": 7, "bill": {"lines": [{"id": 600}, {"id": 500}]}}') ->> 'id',
  current_setting('tst.hu'), 'حفظ تاني بعد رد ضايع = نفس التذكرة');
select tst.eq((select string_agg(concat_ws(' ', h ->> 'total', h ->> 'lines'), '، ') from jsonb_array_elements(ph.held_list()) h where h ->> 'name' like 'ضايعة%'), '7.00 2', 'بآخر اسم وإجمالي وأصناف، ومرة واحدة');
select tst.eq(ph.take_held(current_setting('tst.hu')::bigint, '12250000-0000-0000-0000-0000000000b1') ->> 'name', 'ضايعة 2', 'اتحمّلت');
select tst.eq(ph.take_held(current_setting('tst.hu')::bigint, '12250000-0000-0000-0000-0000000000b1') ->> 'name', 'ضايعة 2', 'والرد ضاع: نفس الشاشة بتاخدها تاني');
select tst.fails(format($$select ph.take_held(%s, '12250000-0000-0000-0000-0000000000b2')$$, current_setting('tst.hu')), 'قبل كده', 'وشاشة تانية لأ');
select tst.fails($$select ph.hold_sale('{"client_uuid": "12250000-0000-0000-0000-0000000000a1", "name": "x", "bill": {"lines": [{"id": 600}]}}')$$, 'اتحمّلت من الاسترجاع', 'ومابتترجعش محفوظة وهي مفتوحة على جهاز');
select ph.hold_sale('{"client_uuid": "12250000-0000-0000-0000-0000000000a2", "name": "اتباعت", "bill": {"lines": [{"id": 600}]}}');
select tst.eq(ph.drop_held_uuid('12250000-0000-0000-0000-0000000000a2'), true, 'الفاتورة اتباعت: تذكرتها اتشالت');
select tst.eq((select count(*) from jsonb_array_elements(ph.held_list()) h where h ->> 'name' = 'اتباعت'), 0::bigint, 'ومش في القايمة');
select tst.fails($$select * from ph.held_sales$$, 'permission denied', 'جدول التذاكر مقفول (من الدوال بس)');
reset role;
rollback;

-- «بدايل الصنف» في البيع (Alt+B): نفس الأسماء العلمية بالظبط وعليه رصيد؛ «متأكد» لو التركيز هو هو. في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (900, 'DEMO SUB TAB', 1, 20);
insert into ph.batches (item_id, expiry, public_price, source) values (900, current_date + 400, 20, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 900, b.id, (select id from ph.locations where is_default_sale order by id limit 1), 4, 'adjust', 0 from ph.batches b where b.item_id = 900;
insert into ph.sci_names (id, name) values (90001, 'DEMOCETAMOL'), (90002, 'DEMOFEINE');
insert into ph.item_sci (sci_id, item_id, concentration) values
  (90001, 500, 500), (90001, 900, 500), (90001, 600, 250), (90001, 700, 500), (90002, 700, 65);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select string_agg((x ->> 'id') || ':' || (x ->> 'sure'), ',' order by ord) from jsonb_array_elements(ph.pos_subs(500)) with ordinality t (x, ord)),
              '900:true,600:false', 'بدايل الصنف: نفس الاسم العلمي بنفس التركيز الأول، والتركيز التاني «اتأكد»، واللي فيه اسم زيادة لأ');
select tst.eq(jsonb_array_length(ph.pos_subs(1)), 0, 'صنف مالوش اسم علمي: مفيش بدايل');
reset role;
rollback;

-- «اتأكد» من سطر السيستم: نفس المجموعة (من غير تركيز)، بس الصنف التاني سطره مش متأكد منه. في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (901, 'DEMO LINE SURE', 1, 20), (902, 'DEMO LINE UNSURE', 1, 22);
insert into ph.batches (item_id, expiry, public_price, source) select i, current_date + 400, 20, 'opening' from unnest(array[901, 902]) i;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select b.item_id, b.id, (select id from ph.locations where is_default_sale order by id limit 1), 4, 'adjust', 0 from ph.batches b where b.item_id in (901, 902);
insert into ph.sci_names (id, name, source) values (90011, 'demoline 5mg · أقراص', 'asker');
insert into ph.item_sci (sci_id, item_id, concentration, sure) values (90011, 500, null, true), (90011, 901, null, true), (90011, 902, null, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select string_agg((x ->> 'id') || ':' || (x ->> 'sure'), ',' order by ord) from jsonb_array_elements(ph.pos_subs(500)) with ordinality t (x, ord)),
              '901:true,902:false', 'بدايل من سطور السيستم: المتأكد الأول، واللي سطره مش متأكد منه «اتأكد»');
select tst.eq((select x ->> 'sure' from jsonb_array_elements(ph.pos_subs(902)) x where x ->> 'id' = '901'), 'false', 'والصنف اللي سطره مش متأكد منه: بدايله كلها «اتأكد»');
reset role;
rollback;

-- إيصال البيع: «خيارات الطباعة» في «اعدادات فلاى» (المالك بيحفظ)، والبياع بيقرا اللي الإيصال محتاجه بس. في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', s ->> 'receipt_after_cash', s ->> 'receipt_after_credit', s ->> 'receipt_copies', s ->> 'receipt_order', s -> 'receipt_lines')
               from (select ph.save_settings(ph.settings_get() || '{"receipt_after_cash": true, "receipt_copies": 2, "receipt_order": "abc",
                       "receipt_lines": ["صيدلية تجربة", "  شارع تجربة  ", "", "شكرا لزيارتكم", "", "سطر زيادة"]}'::jsonb) s) x),
              'true / false / 2 / abc / ["صيدلية تجربة", "شارع تجربة", "", "شكرا لزيارتكم", ""]', 'خيارات الطباعة اتحفظت: 5 سطور بالظبط بمكانها');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"receipt_order": "random"}'::jsonb)$$, 'ترتيب الأصناف في الإيصال مش معروف', 'ترتيب مش معروف بيترفض');
select tst.eq((ph.save_settings(ph.settings_get() - 'receipt_lines') -> 'receipt_lines') ->> 3, 'شكرا لزيارتكم', 'حفظ من غير السطور: السطور زي ما هي');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select concat_ws(' / ', r ->> 'after_cash', r ->> 'copies', r ->> 'order', r -> 'lines' ->> 0) from (select ph.receipt_info() r) x),
              'true / 2 / abc / صيدلية تجربة', 'الكاشير بيقرا اللي الإيصال محتاجه');
select tst.fails($$select ph.settings_get()$$, '', 'والإعدادات نفسها لأ');
reset role;
rollback;

-- الدفعة 6: «مذكرة» على المرتجع (بتتحفظ وبتبان في المتابعة)، و«أقصى نسبة خصم» في الإعدادات والبياع بيقراها. في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- (كل نداء في جملة لوحده: المتابعة stable فمابتشوفش اللي اتكتب في نفس الجملة)
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000f6","refund":"cash",
                 "note":"  العميل رجّعها مقفولة  ","lines":[{"item_id":500,"packs":1}]}') ->> 'repeat')::boolean, false, 'مرتجع بمذكرة');
select tst.eq(ph.sale_follow_detail('return', (select (x ->> 'id')::bigint from jsonb_array_elements(ph.sales_follow('{"kind":"return"}') -> 'rows') x
                                               order by (x ->> 'id')::bigint desc limit 1)) ->> 'note',
              'العميل رجّعها مقفولة', 'مذكرة المرتجع اتحفظت من غير المسافات وبتبان في المتابعة');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000f7","refund":"cash","note":"   ","lines":[{"item_id":500,"packs":1}]}') ->> 'repeat')::boolean,
              false, 'مذكرة فاضية = من غير مذكرة');
reset role;
select tst.eq((select r.note from ph.sale_returns r where r.client_uuid = '22222222-0000-0000-0000-0000000000f7'), null::text, 'والعمود فاضي');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.save_settings(ph.settings_get() || '{"max_discount": "12.5"}'::jsonb) ->> 'max_discount')::numeric, 12.5::numeric, 'أقصى نسبة خصم اتحفظت');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"max_discount": 150}'::jsonb)$$, 'لا يمكن ادخال نسبة خصم اكبر من 100%', 'أكتر من 100% بيترفض');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((ph.receipt_info() ->> 'max_discount')::numeric, 12.5::numeric, 'الكاشير بيقرا الحد مع الإيصال');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.save_settings(ph.settings_get() || '{"max_discount": ""}'::jsonb) ->> 'max_discount', null::text, 'فاضي = مفيش حد');
reset role;
rollback;

-- الدفعة 8: خانات كارت الصنف زي فارما فلاي (الرف والدرج، أقصى حد وحجم الطلب، التنبيه قبل الصلاحية، حظر البيع) والاسم القديم.
-- في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
update ph.items set rack = 3, drawer = 12, max_stock = 20, order_size = 6, expiry_alert_months = 3, sale_blocked = true where id = 500;
select tst.eq((select concat_ws(' / ', rack, drawer, max_stock, order_size, expiry_alert_months, sale_blocked) from ph.items where id = 500),
              '3 / 12 / 20.00 / 6.00 / 3 / t', 'الصيدلي بيحفظ خانات الكارت');
select tst.eq((ph.pos_item('500') ->> 'sale_blocked')::boolean, true, 'شاشة البيع بتعرف إن الصنف محظور بيعه (وبتسأل)');
select tst.fails($$update ph.items set expiry_alert_months = 99 where id = 500$$, 'expiry_alert_months', 'التنبيه أكتر من 60 شهر بيترفض');
select tst.fails($$update ph.items set max_stock = -1 where id = 500$$, 'max_stock', 'أقصى حد بالسالب بيترفض');
-- الاسم القديم: تغيير الاسم بيحفظ اللي قبله، والرجوع بيبدّلهم
update ph.items set name_en = name_en || ' X' where id = 500;
select tst.eq((select name_en = name_old || ' X' from ph.items where id = 500), true, 'تغيير الاسم حفظ الاسم القديم');
update ph.items set name_en = name_old where id = 500;
select tst.eq((select name_old = name_en || ' X' from ph.items where id = 500), true, 'الرجوع للاسم القديم: الاتنين اتبدلوا');
update ph.items set public_price = public_price where id = 500;
select tst.eq((select name_old = name_en || ' X' from ph.items where id = 500), true, 'تعديل من غير الاسم مابيلمسش الاسم القديم');
reset role;
rollback;

-- الدفعة 9: «كارت الصنف» [F8] و«حركة مشتريات هذا الصنف» [F9] زي فارما فلاي. في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000f9","refund":"cash","lines":[{"item_id":500,"packs":1}]}') ->> 'repeat')::boolean,
              false, 'مرتجع على الصنف عشان الحركة');
select tst.eq((select concat_ws(' / ', m ->> 'type', (m ->> 'store') is not null, (m ->> 'no') is not null, m ->> 'user')
               from (select ph.item_moves(500) -> 0 as m) x),
              'sale_return / t / t / ' || (select name from ph.staff where user_id = '00000000-0000-0000-0000-0000000000b1'),
              'كارت الصنف: آخر حركة فوق بنوعها ومخزنها ورقمها واسم المستخدم');
select tst.eq(jsonb_array_length(ph.item_moves(500, 1)), 1, 'وعدد الحركات بالطلب');
select tst.eq(jsonb_typeof(ph.item_purchases(500)), 'array', 'الصيدلي بيشوف حركة المشتريات');
select tst.eq(ph.item_costs(500), jsonb_build_object('last_cost', round(ph.law_unit_cost(500, ph.business_day()) * 3, 2),
  'avg_cost', (select round(sum(l.cost_total) / sum(l.packs + l.bonus_packs), 2) from ph.purchase_invoice_lines l
               join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted' where l.item_id = 500)),
  'كارت الصنف: «اخر سعر التكلفة» للعلبة بقانون التكلفة و«متوسط سعر التكلفة» من سطور الشرا');
select tst.eq((ph.item_costs(500) ->> 'last_cost') is not null, true, 'وفيه آخر شرا');
-- «كوتة المبيعات» و«أدنى ربح» (202612200100)
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
update ph.items set daily_quota = 2, monthly_quota = 50, min_sale = 1 where id = 500;
select tst.eq((ph.sale_limits(500) ->> 'daily_quota')::numeric, 2::numeric, 'حدود الصنف');
select tst.eq((ph.sale_limits(500) ->> 'sold_month')::numeric,
  coalesce((select round(sum(l.qty_units) / 3, 2) from ph.sale_lines l join ph.sales s on s.id = l.sale_id
            where l.item_id = 500 and s.status = 'posted' and s.business_day between date_trunc('month', ph.business_day())::date and ph.business_day()), 0),
  'واللي اتباع منه الشهر ده بالعلب');
select tst.eq(ph.sale_limits(600), null::jsonb, 'من غير حدود');
select tst.eq(ph.discount_ok(500, 99), true, 'من غير حد أدنى: أي خصم');
select tst.eq(ph.save_min_profit(20), 20::numeric, 'المالك يحط أدنى ربح');
select set_config('tst.floor', round(ph.law_unit_cost(500, ph.business_day()) * 3 * 1.2, 4)::text, false);
select tst.eq(ph.discount_ok(500, 0, current_setting('tst.floor')::numeric), true, 'عند الحد بالظبط');
select tst.eq(ph.discount_ok(500, 1, current_setting('tst.floor')::numeric), false, 'تحت الحد: مرفوض');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.discount_ok(500, 1, current_setting('tst.floor')::numeric), false, 'والكاشير بياخد نعم أو لا');
select tst.eq(ph.min_profit(), null::numeric, 'من غير ما يشوف النسبة');
select tst.fails($$select ph.save_min_profit(5)$$, 'مش مسموح', 'ولا يغيرها');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_min_profit(0);
select tst.eq(ph.min_profit(), null::numeric, 'صفر = مفيش حد');
update ph.items set daily_quota = 0, monthly_quota = 0, min_sale = 0 where id = 500;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(jsonb_typeof(ph.item_moves(500)), 'array', 'الكاشير بيشوف كارت الصنف');
select tst.eq(ph.item_purchases(500), null::jsonb, 'بس مابيشوفش التكاليف');
select tst.eq(ph.item_costs(500), null::jsonb, 'ولا تكلفة الكارت');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.adjust_item('500') ? 'supplier', true, 'تعديل المخزون: الصنف معاه المورد الأساسي');
-- «تطبيق تاريخ للصلاحية» زي فارما فلاي (2026-12-09): العلامة بتغلب التشغيلات في الشرا والتعديل
select tst.eq((ph.purchase_item('500') ->> 'has_expiry')::boolean, true, 'من غير علامة: من التشغيلات زي الأول');
update ph.items set has_expiry = false where id = 500;
select tst.eq(concat_ws(' / ', ph.purchase_item('500') ->> 'has_expiry', ph.adjust_item('500') ->> 'has_expiry'), 'false / false',
              'مش متعلّم: الشرا والتعديل من غير صلاحية');
update ph.items set has_expiry = null where id = 500;
update ph.items set has_expiry = true where id = 702;
select tst.eq((ph.purchase_item('702') ->> 'has_expiry')::boolean, true, 'متعلّم على صنف تشغيلته من غير صلاحية: الشرا بيطلبها');
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000079',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-EXP',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 702, 'packs', 1))))$$, 'له تاريخ صلاحية', 'وحفظ الشرا من غير صلاحية مرفوض');
update ph.items set has_expiry = null where id = 702;
-- «انواع التليفون» زي فارما فلاي (2026-12-09): اضافة / تعديل / حذف برسايله
select tst.fails($$select ph.phone_kind_save(null, '  ')$$, 'ادخل اسم لنوع التليفون', 'نوع من غير اسم');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.phone_kind_save(null, 'نوع تجربة') -> 'kinds') k where k ->> 'name' = 'نوع تجربة'), 1, 'اتضاف نوع تليفون');
select tst.fails($$select ph.phone_kind_save(null, 'نوع تجربة')$$, 'تم ادراج هذا الاسم من قبل', 'نفس الاسم مرتين');
create temp table pk_t as select (k ->> 'id')::int as id from jsonb_array_elements(ph.phone_list() -> 'kinds') k where k ->> 'name' = 'نوع تجربة';
select tst.eq((select count(*)::int from jsonb_array_elements(ph.phone_kind_save((select id from pk_t), 'نوع تجربة 2') -> 'kinds') k where k ->> 'name' = 'نوع تجربة 2'), 1, 'اتعدّل');
select tst.eq((ph.phone_save(null, 'اسم تجربة للأنواع', jsonb_build_array(jsonb_build_object('kind', (select id from pk_t), 'tel', '0100000000'))) ->> 'id') is not null, true, 'رقم على النوع ده');
select tst.fails(format($$select ph.phone_kind_delete(%s)$$, (select id from pk_t)), 'لا يجوز الغاء هذه الفئة', 'النوع اللي عليه أرقام مايتحذفش');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.phone_kind_save(null, 'نوع فاضي') -> 'kinds') k where k ->> 'name' = 'نوع فاضي'), 1, 'نوع من غير أرقام');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.phone_kind_delete((select (k ->> 'id')::int from jsonb_array_elements(ph.phone_list() -> 'kinds') k where k ->> 'name' = 'نوع فاضي')) -> 'kinds') k
               where k ->> 'name' = 'نوع فاضي'), 0, 'واتحذف');
-- «تغيير كلمة السر» زي فارما فلاي (2026-12-09): القديمة لازم، والأجهزة التانية بتتقفل، والجهاز ده بياخد مفتاح جديد
reset role;
update auth.users set password_hash = extensions.crypt('old-pass-1', extensions.gen_salt('bf', 4)) where id = '00000000-0000-0000-0000-0000000000a1';
create temp table pw_t as select token_version as v from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.change_password('wrong-pass', 'new-pass-22')$$, 'كلمة السر القديمة غير صحيحة', 'كلمة السر القديمة غلط');
select tst.fails($$select ph.change_password('old-pass-1', 'short')$$, '8 حروف', 'الجديدة قصيرة');
select tst.fails($$select ph.change_password('old-pass-1', 'old-pass-1')$$, 'زي القديمة', 'الجديدة زي القديمة');
select tst.eq(ph.change_password('old-pass-1', 'new-pass-22') ? 'token', true, 'اتغيرت: مفتاح جديد للجهاز ده');
reset role;
select tst.eq((select extensions.crypt('new-pass-22', u.password_hash) = u.password_hash and u.token_version = (select v from pw_t) + 1
               from auth.users u where u.id = '00000000-0000-0000-0000-0000000000a1'), true, 'الجديدة شغالة والدخول القديم اتقفل');
set role anon;
select tst.fails($$select ph.change_password('new-pass-22', 'other-pass-3')$$, 'permission denied', 'الزائر مايغيرش');
-- «ساعات البيع»: نفس مجموع الشهر ونفس عدد الفواتير، بساعة البيع
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select sum((x ->> 'amount')::numeric) from jsonb_array_elements(ph.month_sales() -> 'hours') x), (ph.month_sales() ->> 'total')::numeric, 'ساعات البيع: نفس مجموع الشهر');
select tst.eq((select sum((x ->> 'n')::numeric) from jsonb_array_elements(ph.month_sales() -> 'hours') x), (ph.month_sales() ->> 'n')::numeric, 'وعدد الفواتير');
select tst.eq((select bool_and((x ->> 'h')::int between 0 and 23) from jsonb_array_elements(ph.month_sales() -> 'hours') x), true, 'الساعة من 0 لـ 23');
-- «حساب ربح وخسارة» على البند (2026-12-09): المكسب والخسارة بياخد البنود اللي عليها العلامة بس (Postable في فارما فلاي)
select tst.eq((select (x ->> 'in_pnl')::boolean from jsonb_array_elements(ph.cash_categories_list()) x where x ->> 'name' = 'كهربا خزنة تجربة'), true, 'البند الجديد عليه «حساب ربح وخسارة»');
create temp table pnlb_t as select (ph.report_pnl(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1)) #>> '{expenses,total}')::numeric as t,
  (select sum(amount) from ph.expenses where category_id = (select id from ph.expense_categories where name = 'كهربا خزنة تجربة')) as c;
select tst.eq((select c > 0 from pnlb_t), true, 'فيه مصروف على البند ده');
select tst.eq((ph.save_cash_category(jsonb_build_object('id', (select id from ph.expense_categories where name = 'كهربا خزنة تجربة'), 'name', 'كهربا خزنة تجربة', 'kind', 'out', 'in_pnl', false)) ->> 'name'),
              'كهربا خزنة تجربة', 'شيل العلامة');
select tst.eq((select (x ->> 'in_pnl')::boolean from jsonb_array_elements(ph.cash_categories_list()) x where x ->> 'name' = 'كهربا خزنة تجربة'), false, 'اتشالت');
select tst.eq((ph.report_pnl(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1)) #>> '{expenses,total}')::numeric, (select t - c from pnlb_t),
              'مصروف البند ده خرج من المكسب والخسارة');
select tst.eq((ph.report_pnl(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1)) ->> 'off_pnl')::int >= 1, true, 'والتقرير بيقول فيه بنود برّه الحساب');
-- «المبلغ الذى سيبقى بالخزينة»: رقم ثابت من «اعدادات فلاى» (MoneyLeftInCashDrawer)
select tst.eq((ph.handover_info() ->> 'keep')::numeric, 0.00, 'المبلغ اللي بيفضل في الدرج: صفر من الأول');
select tst.eq((ph.save_settings(ph.settings_get() || '{"drawer_keep":"150"}') ->> 'drawer_keep')::numeric, 150.00, 'بيتحفظ من «اعدادات فلاى»');
select tst.eq((ph.handover_info() ->> 'keep')::numeric, 150.00, 'و«جرد خزينة النقدية» بياخده');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"drawer_keep":"-5"}')$$, 'من صفر', 'مايبقاش بالسالب');
select tst.eq((ph.save_settings(ph.settings_get() - 'drawer_keep') ->> 'drawer_keep')::numeric, 150.00, 'حفظ من غيره مابيغيرهوش');
-- الفترات المالية (EndOfPeriod) و«حساب ربح وخسارة» من النقل
reset role;
insert into stage.fiscal_periods (code, start_at, end_at, net_sales) values (901, '2030-01-01 00:10', '2031-01-01 00:05', 1000), (902, '2031-01-01 00:05', null, null);
update ph.expense_categories set legacy_id = 'T77' where name = 'إيراد خزنة تجربة';
insert into stage.expense_categories (code, name, kind, in_pnl) values ('T77', 'إيراد خزنة تجربة', 'in', false);
select tst.eq((ph.import_pnl_extras() ->> 'periods')::int, 2, 'الفترات المالية اتنقلت');
select tst.eq((select in_pnl from ph.expense_categories where name = 'إيراد خزنة تجربة'), false, '«حساب ربح وخسارة» من فارما فلاي (Postable)');
select tst.eq((select count(*)::int from ph.fiscal_periods where end_at is null), 1, 'فترة شغالة واحدة');
insert into ph.refresh_requests (kind) values ('backup');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(concat_ws(' ', ph.fiscal_period_now() ->> 'day', ph.fiscal_period_now() ->> 'time'), '2031-01-01 00:05', 'المكسب والخسارة بيفتح من أول الفترة الشغالة');
-- حالة النسخ الاحتياطي على الشاشة الرئيسية
select tst.eq((ph.backup_state() ->> 'running')::boolean, true, '«جاري عمل نسخة احتياطية…»');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.backup_state() is null, true, 'الكاشير مالوش حالة النسخ');
select tst.fails($$select ph.fiscal_period_now()$$, 'مش مسموح', 'ولا الفترة المالية');
select tst.eq((ph.handover_info() ->> 'keep')::numeric, 150.00, 'بس بياخد المبلغ اللي بيفضل في الدرج');
-- 202612094000: «حقيبة اللواصق» و«طباعة لواصق» زي فارما فلاي
select tst.eq((select count(*)::int from jsonb_array_elements(ph.labels_data() -> 'designs')), 4, 'تصميمات اللواصق الأربعة (والكاشير بيشوفها)');
select tst.eq((select x ->> 'name' from jsonb_array_elements(ph.labels_data() -> 'designs') x where (x ->> 'default')::boolean), 'zebra2', 'التصميم الافتراضى');
select tst.eq((ph.labels_bag_add('{"src":"فاتورة تجربة","lines":[{"item_id":500,"expiry":"2031-02","packs":3},{"item_id":700,"packs":0},{"item_id":999999,"packs":2},{"item_id":700,"expiry":"bad","packs":2},{"item_id":500,"expiry":"2030-12-28","packs":1}]}') ->> 'added')::int, 3, 'الحقيبة: سطر من غير عدد أو صنف مش موجود مابينزلش');
select tst.eq((select string_agg(concat_ws(':', x ->> 'item_id', x ->> 'expiry', x ->> 'packs'), ' ' order by (x ->> 'id')::bigint) from jsonb_array_elements(ph.labels_data() -> 'bag') x), '500:2031-02:3 700:2 500:2030-12:1', 'الأصناف في الحقيبة بالصلاحية والعدد (والتاريخ الكامل بيتقري شهر)');
select tst.eq((select bool_and(x ? 'parts' and x ? 'notes' and x ? 'cat') from jsonb_array_elements(ph.labels_data() -> 'bag') x), true, 'وقطعه وملاحظاته وتصنيفه');
select tst.eq((select bool_and(x ? 'price' and x ->> 'barcode' is not null and x ->> 'src' = 'فاتورة تجربة') from jsonb_array_elements(ph.labels_data() -> 'bag') x), true, 'كل سطر بسعره وباركوده ومصدره');
select tst.eq((ph.labels_bag_set((select (x ->> 'id')::bigint from jsonb_array_elements(ph.labels_data() -> 'bag') x where x ->> 'item_id' = '500' and x ->> 'expiry' = '2031-02'), 5) ->> 'in_bag')::int, 3, 'عدد الملصقات بيتغير');
select tst.fails($$select ph.labels_bag_set(1, -1)$$, 'من 0 لـ 9999', 'عدد بالسالب');
select tst.eq((ph.labels_bag_clear(array(select (x ->> 'id')::bigint from jsonb_array_elements(ph.labels_data() -> 'bag') x where x ->> 'item_id' = '700' or x ->> 'expiry' = '2030-12')) ->> 'in_bag')::int, 1, 'تفريغ اللي اتطبع بس');
select tst.eq((select (x ->> 'packs')::int from jsonb_array_elements(ph.labels_data() -> 'bag') x), 5, 'والباقي بعدده الجديد');
select tst.eq((ph.labels_bag_clear() ->> 'in_bag')::int, 0, 'تفريغ حقيبة الملصقات كلها');
-- 202612094100: الرصيد بتواريخه المسجلة للحقيبة (الجرد و«لكل كميات هذا الصنف») وبيانات [F7]
select tst.eq(jsonb_array_length(ph.labels_item(500) -> 'batches') > 0, true, '[F7]: صلاحيات الصنف اللي عليها رصيد');
select tst.eq((ph.labels_bag_add_stock('{"src":"جرد تجربة","rows":[{"item_id":500},{"item_id":999999},{"item_id":500,"location_id":999999}]}') ->> 'added')::int, jsonb_array_length(ph.labels_item(500) -> 'batches'), 'كل تاريخ عليه رصيد = سطر، والصنف المش موجود أو المخزن التاني مابينزلش');
select tst.eq((select string_agg(concat_ws(':', x ->> 'expiry', x ->> 'packs', x ->> 'src'), ' ' order by (x ->> 'id')::bigint) from jsonb_array_elements(ph.labels_data() -> 'bag') x), (select string_agg(concat_ws(':', b ->> 'expiry', b ->> 'packs', 'جرد تجربة'), ' ') from jsonb_array_elements(ph.labels_item(500) -> 'batches') b), 'بعدد علبه وتاريخه زي الكارت');
select tst.eq(ph.labels_item(999999) is null, true, 'صنف مش موجود');
select tst.eq((ph.labels_bag_clear() ->> 'in_bag')::int, 0, 'والحقيبة تتفضى');
-- البيع بيكتب في «قائمة المهام» زي فارما فلاي (2026-12-09): البيع بالسالب «Negative sales for [الصنف]»، والعادي لأ
reset role;
select set_config('tst.tk', (select coalesce(max(id), 0) from ph.tasks)::text, false);
select set_config('tst.a1', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 0, 1), ph.offer_pct(i.id, now())) from ph.items i where i.id = 500)::text, false);
select set_config('tst.a2', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 1, 0), ph.offer_pct(i.id, now())) from ph.items i where i.id = 702)::text, false);
update ph.settings set allow_negative_stock = true where id = 1;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000091',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 0, 'units', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.a1')::numeric))));
select ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000092',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 702, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.a2')::numeric))));
reset role;
update ph.settings set allow_negative_stock = false where id = 1;
select tst.eq((select string_agg(body || ':' || item_id, ' | ' order by id) from ph.tasks where id > current_setting('tst.tk')::bigint),
              'Negative sales for [DEMO STORE BUY]:702', 'بيع بالسالب: «Negative sales» على الصنف، والبيع اللي عليه رصيد مابيكتبش');
-- «[F2] البحث عن الأصناف المطلوبة من هذا المورد فقط» زي فارما فلاي (2026-12-09): آخر طلبية للصنف من المورد، ولسه ماتشراش منه بعدها
reset role;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد تجربة 2', 'warehouse', '9002');
insert into ph.purchase_orders (no, supplier_id, status, sent_at) values
  ('PO-T1', (select id from ph.suppliers where legacy_id = '9001'), 'sent', now() - interval '3 days'),
  ('PO-T2', (select id from ph.suppliers where legacy_id = '9002'), 'sent', now() - interval '2 days'),
  ('PO-T3', (select id from ph.suppliers where legacy_id = '9001'), 'cancelled', now() - interval '1 day');
insert into ph.purchase_order_lines (order_id, item_id, packs)
select (select id from ph.purchase_orders where no = v.no), v.item, 1
from (values ('PO-T1', 500), ('PO-T1', 700), ('PO-T1', 701), ('PO-T2', 701), ('PO-T3', 600)) v (no, item);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.purchase_po_items((select id from ph.suppliers where legacy_id = '9001')), array[700]::bigint[],
  'المطلوب من المورد: 700 بس (500 اتشرى منه بعد الطلب، 701 آخر طلب ليه من مورد تاني، 600 طلبيته ملغية)');
select tst.eq(ph.purchase_po_items((select id from ph.suppliers where legacy_id = '9002')), array[701]::bigint[], 'و701 للمورد التاني');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.purchase_po_items((select id from ph.suppliers where legacy_id = '9001')), '{}'::bigint[], 'الكاشير مايشوفش الطلبيات');
-- «خيارات تقرير النواقص» زي فارما فلاي (2026-12-09): أيام دراسة المبيعات / الناقص أقل من استهلاك كام يوم / المطلوب يغطي كام يوم
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, reorder_visible) values (801, 'DEMO SHORT OPT', 1, 20, true);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000081',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-OPT',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 801, 'packs', 10))));
reset role;
select set_config('tst.a3', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 3, 0), ph.offer_pct(i.id, now())) from ph.items i where i.id = 801)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_sale(jsonb_build_object('client_uuid', '55555555-0000-0000-0000-000000000093',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 801, 'packs', 3)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.a3')::numeric))));
select tst.eq(ph.shortage_options() - 'can_save' - 'late_on' - 'late_days', '{"sales_days":30,"shelf_days":15,"stock_days":15}'::jsonb, 'الخيارات من الأول 30 / 15 / 15 = التقرير زي ما كان');
select tst.eq((select count(*) from jsonb_array_elements(ph.shortages('{"list":"all"}') -> 'rows') x where x ->> 'code' = '801'), 0::bigint,
  'الموجود 7 مش أقل من استهلاك 15 يوم (اتباع 3 في الشهر)');
select tst.fails($$select ph.shortage_options_save('{"sales_days":0,"shelf_days":15,"stock_days":15}')$$, 'من 1 لـ 365', 'صفر يوم مرفوض');
select tst.fails($$select ph.shortage_options_save('{"sales_days":"1.5","shelf_days":15,"stock_days":15}')$$, 'رقم صحيح', 'والكسور');
select tst.eq((ph.shortage_options_save('{"sales_days":30,"shelf_days":90,"stock_days":15}') ->> 'shelf_days')::int, 90, 'المالك بيحفظ الخيارات');
select tst.eq((select concat_ws(':', x ->> 'have', x ->> 'avg', x ->> 'need') from jsonb_array_elements(ph.shortages('{"list":"all"}') -> 'rows') x where x ->> 'code' = '801'),
  '7.0:3:1.0', 'ناقص = أقل من استهلاك 90 يوم (9)، والمطلوب لـ 15 يوم أقل من الموجود: 1');
select ph.shortage_options_save('{"sales_days":15,"shelf_days":90,"stock_days":90}');
select tst.eq((select concat_ws(':', x ->> 'avg', x ->> 'need') from jsonb_array_elements(ph.shortages('{"list":"all"}') -> 'rows') x where x ->> 'code' = '801'),
  '6:11.0', 'دراسة 15 يوم: متوسط الشهر 6، والمطلوب لـ 90 يوم = 18 − 7 = 11');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.shortage_options() ->> 'can_save')::boolean, false, 'الصيدلي بيشوف الخيارات بس');
select tst.fails($$select ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15}')$$, 'مش مسموح', 'ومايغيرهاش');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.shortage_options(), null::jsonb, 'والكاشير مايشوفهاش');
-- «تقرير حركة المخزون فى فترة» زي فارما فلاي (2026-12-09)
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(':', x ->> 'open', x ->> 'purchases', x ->> 'sales', x ->> 'other', x ->> 'close')
               from jsonb_array_elements(ph.report_stock_period('{}') -> 'rows') x where x ->> 'code' = '801'),
  '0.00:10.00:3.00:0.00:7.00', 'حركة المخزون النهارده: ماكانش فيه، اتشرى 10 واتباع 3، فاضل 7');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_period('{"from":"2001-01-01"}') -> 'rows') x
               where abs((x ->> 'open')::numeric + (x ->> 'purchases')::numeric - (x ->> 'sales')::numeric + (x ->> 'other')::numeric
                         - (x ->> 'close')::numeric) > 0.05), 0::bigint,
  'كل صنف: اول المدة + مشتريات − مبيعات + عمليات اخرى = اخر المدة');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_period('{"from":"2001-01-01"}') -> 'rows') x where (x ->> 'open')::numeric <> 0), 0::bigint,
  'من سنة 2001: اول المدة صفر لكل الأصناف');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_period('{"from":"2001-01-01","to":"2001-01-02"}') -> 'rows') x where x ->> 'code' = '801'), 0::bigint,
  'سنة 2001: الصنف ماكانش له رصيد ولا حركة');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(jsonb_typeof(ph.report_stock_period('{}') -> 'rows'), 'array', 'الصيدلي بيشوف حركة المخزون');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.report_stock_period('{}')$$, 'مش مسموح', 'والكاشير لأ');
-- «طباعة محتويات المخزون» زي فارما فلاي (2026-12-09)
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, supplier_id) values
  (802, 'DEMO PRINT TWIN', 1, 12.5, (select id from ph.suppliers where legacy_id = '9002')),
  (803, 'DEMO PRINT TWIN', 1, 12.5, (select id from ph.suppliers where legacy_id = '9002'));
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_print('{}') -> 'rows') x where x ->> 0 = 'DEMO PRINT TWIN'), 1::bigint,
  'صنفين بنفس الاسم والسعر = سطر واحد زي فارما فلاي');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_print('{"only_stock":true}') -> 'rows') x where x ->> 0 = 'DEMO PRINT TWIN'), 0::bigint,
  'و«اللى لها أرصدة بالمخزون فقط» من غير رصيد: مش موجود');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock_print('{"only_stock":true}') -> 'rows') x where x ->> 0 = 'DEMO SHORT OPT'), 1::bigint,
  'والصنف اللي عليه رصيد موجود');
select tst.eq(ph.report_stock_print(jsonb_build_object('suppliers', jsonb_build_array((select id from ph.suppliers where legacy_id = '9002')))) -> 'rows',
  '[["DEMO PRINT TWIN", 12.5]]'::jsonb, 'لمورد معين: أصناف المورد ده بس، بالسعر');
select tst.fails($$select ph.report_stock_print('{"cats":[]}')$$, 'اختار فئة', 'لفئة معينة من غير فئة مرفوض');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.report_stock_print('{}')$$, 'مش مسموح', 'والكاشير مايطبعهاش');
reset role;
select tst.eq((select 'stores' = any (m.keys) and 'rep-stock' = any (m.keys) from ph.menu_rpcs m where m.path = 'rpc/report_stock'), true,
  '«تقرير المخزون» بيتفتح من «بيانات المخازن» كمان');
-- كود الصنف الجديد زي فارما فلاي (2026-12-09): الجاي، والمكتوب الأكبر بيزق العدّاد، والصغير الفاضي لأ
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.item_next_code() >= 1000000, true, 'الصنف الجديد: الكود اللي جاي (الجديدة من مليون)');
reset role;
insert into ph.items (id, name_en, pack_parts) select case when s.is_called then s.last_value + 1 else s.last_value end + 7, 'DEMO TYPED CODE', 1 from ph.items_id_seq s;
insert into ph.items (name_en, pack_parts) values ('DEMO AFTER TYPED', 1);
select tst.eq((select b.id - a.id from ph.items a, ph.items b where a.name_en = 'DEMO TYPED CODE' and b.name_en = 'DEMO AFTER TYPED'), 1::bigint,
  'كود مكتوب أكبر من اللي جاي بيزق العدّاد: الصنف الجديد اللي بعده بياخد اللي بعده على طول');
insert into ph.items (id, name_en, pack_parts) values (804, 'DEMO LOW CODE', 1);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.item_next_code(), (select id + 1 from ph.items where name_en = 'DEMO AFTER TYPED'), 'وكود صغير فاضي (زي أكواد فارما فلاي) مابيغيّرش العدّاد');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.item_next_code()$$, 'مش مسموح', 'والكاشير لأ (مابيعملش أصناف)');
reset role;
rollback;

-- الدفعة 73: المرتجع بالصلاحية المطبوعة (mm/yyyy) زي فارما فلاي: الرصيد بيرجع على تشغيلة الشهر ده. في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000fa","refund":"cash","lines":[{"item_id":500,"packs":1,"expiry":"2031-07"}]}') ->> 'repeat')::boolean,
              false, 'مرتجع بصلاحية مطبوعة مش متسجلة');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000fb","refund":"cash","lines":[{"item_id":500,"units":2,"expiry":"2031-07"}]}') ->> 'repeat')::boolean,
              false, 'ومرتجع تاني بنفس الشهر');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000fc","refund":"cash","lines":[{"item_id":500,"packs":1,"expiry":"07/2031"}]}')$$,
                 'صلاحية غلط', 'الصلاحية بتيجي من الشاشة YYYY-MM، غير كده بيترفض');
select tst.eq((ph.pos_item('500') -> 'known_x') ? '2031-07', true, 'شاشة البيع بتعرف الصلاحية دي وبتقترحها في المرتجع الجاي');
select tst.eq(ph.pos_item('500') ? 'has_expiry', true, 'وبتعرف الصنف له صلاحية ولا لأ');
reset role;
select tst.eq((select count(*) from ph.batches b where b.item_id = 500 and to_char(b.expiry, 'YYYY-MM') = '2031-07'), 1::bigint,
              'اتعملت تشغيلة واحدة للشهر ده، والمرتجع التاني رجع عليها');
select tst.eq((select sum(m.qty_units) from ph.stock_moves m join ph.batches b on b.id = m.batch_id
               where b.item_id = 500 and to_char(b.expiry, 'YYYY-MM') = '2031-07' and m.doc_type = 'sale_return'), 5::numeric,
              'العلبة (3 شرايط) والشريطين رجعوا على الصلاحية المطبوعة');
rollback;

-- الدفعة 74: المرتجع غير المكود للمشرف بس، والتصفير بيرجّع الصنف لـ«نواقص كل الشركات» زي فارما فلاي. في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000fd","refund":"cash","lines":[{"item_id":1,"packs":1,"price":5,"no_stock":true}]}')$$,
                 'لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين', 'الصيدلي مايرجّعش غير مكود');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000fe","refund":"cash","lines":[{"item_id":1,"packs":1,"price":5,"no_stock":true}]}') ->> 'total')::numeric,
              5::numeric, 'المالك (مشرف) بيرجّع غير مكود');
reset role;
update ph.items set reorder_visible = false, reorder_general = false, reorder_note = 'طلب من DEMO يوم 01-01' where id = 500;
insert into ph.items (id, name_en, pack_parts, public_price, reorder_general) values (806, 'DEMO GENERAL ZERO', 1, 10, true);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.save_stock_adjust('{"lines":[{"item_id":500,"op":"zero"},{"item_id":806,"op":"zero"}]}') ->> 'lines')::int, 2, 'تصفير صنفين');
reset role;
select tst.eq((select concat_ws(' / ', reorder_visible, reorder_note is null, reorder_general) from ph.items where id = 500), 't / t / f',
              'بعد التصفير: الصنف في «نواقص كل الشركات» وملاحظة الطلب القديمة اتمسحت');
select tst.eq((select concat_ws(' / ', reorder_visible, reorder_general) from ph.items where id = 806), 'f / t',
              'واللي في «النواقص العامة» فضل فيها زي ما هو');
rollback;

-- الدفعة 79: «جدول تعديل الكمية» في الجرد زي فارما فلاي: كمية لكل تاريخ صلاحية، والصنف اللي عليه [X] بيتصلح منه. في transaction بيترجع
begin;
create temp table mv_t as select (select id from ph.locations where is_default_sale) as m;
grant select on mv_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format('select ph.count_months(701, %s)', (select m from mv_t)), 'مش مسموح', 'الصيدلي مايشوفش «جدول تعديل الكمية»');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(coalesce(x ->> 'month', '-') || '=' || round((x ->> 'units')::numeric) || case when (x ->> 'neg')::boolean then 'X' else '' end, ' | ' order by x ->> 'month')
               from jsonb_array_elements(ph.count_months(701, (select m from mv_t))) x), '2029-01=-2X | 2031-01=5',
              '«جدول تعديل الكمية»: صلاحيات الصنف في المخزن، والسالبة عليها X');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 4,
  'months', jsonb_build_array(jsonb_build_object('month', '2029-01', 'units', 0), jsonb_build_object('month', '2031-01', 'units', 3)))))),
  'مجموع التواريخ', 'مجموع التواريخ لازم يساوي «الكمية بعد»');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 5,
  'months', jsonb_build_array(jsonb_build_object('month', '2029-01', 'units', 0), jsonb_build_object('month', '2031-01', 'units', 3), jsonb_build_object('month', '2031-01', 'units', 2)))))),
  'التاريخ المدخل موجود، يجب اختيار تاريخ مختلف', 'نفس التاريخ مرتين مرفوض (رسالة فارما فلاي)');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 3,
  'months', jsonb_build_array(jsonb_build_object('month', '2031-01', 'units', 3)))))),
  'افتح «جدول تعديل الكمية» تاني', 'تاريخ فيه رصيد ناقص من الجدول = مرفوض');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 5,
  'months', jsonb_build_array(jsonb_build_object('month', '2029-01', 'units', 0), jsonb_build_object('month', '13/2031', 'units', 5)))))),
  'تاريخ الصلاحية مش مظبوط', 'التاريخ بييجي YYYY-MM');
select tst.eq((ph.save_stock_count(jsonb_build_object('client_uuid', '79797979-0000-0000-0000-000000000001', 'rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 6,
  'months', jsonb_build_array(jsonb_build_object('month', '2029-01', 'units', 0), jsonb_build_object('month', '2031-01', 'units', 4), jsonb_build_object('month', '2032-06', 'units', 2)))))) ->> 'changed')::int,
  1, 'الصنف اللي عليه [X] اتجرد بالتواريخ');
reset role;
select tst.eq((select string_agg(to_char(bt.expiry, 'YYYY-MM') || '=' || round(x.q), ' | ' order by bt.expiry)
               from (select batch_id, sum(qty_units) as q from ph.stock_balances where item_id = 701 and location_id = (select m from mv_t) group by 1 having sum(qty_units) <> 0) x
               join ph.batches bt on bt.id = x.batch_id),
              '2031-01=4 | 2032-06=2', 'بعد الحفظ: السالب بقى صفر، و2031 نقصت واحدة، و2032 اتضافت');
select tst.eq((select count(*) from ph.stock_count_lines l join ph.stock_counts c on c.id = l.count_id where c.client_uuid = '79797979-0000-0000-0000-000000000001'),
              3::bigint, '3 سطور جرد: تشغيلة لكل تاريخ اتغير');
select tst.eq((select source from ph.batches where item_id = 701 and expiry = '2032-06-28'), 'unbatched', 'التاريخ الجديد تشغيلة «من غير فاتورة»');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select (x ->> 'x')::boolean from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MINUS', 'DEMO MINUS DROP')) x), false, 'وعلامة [X] راحت');
select tst.eq((select string_agg(coalesce(x ->> 'month', '-') || '=' || round((x ->> 'units')::numeric) || case when (x ->> 'neg')::boolean then 'X' else '' end, ' | ' order by x ->> 'month')
               from jsonb_array_elements(ph.count_months(701, (select m from mv_t))) x), '2029-01=0 | 2031-01=4 | 2032-06=2',
              '«جدول تعديل الكمية» بيعرض التاريخ اللي رصيده بقى صفر كمان (زي فارما فلاي 12-18)');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 6,
  'months', jsonb_build_array(jsonb_build_object('month', '2031-01', 'units', 4), jsonb_build_object('month', '2032-06', 'units', 2)))))) ->> 'changed')::int,
  0, 'نفس الأرقام تاني = مفيش فرق');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 701, 'location_id', (select m from mv_t), 'units', 1,
  'months', jsonb_build_array(jsonb_build_object('month', '2031-01', 'units', 1), jsonb_build_object('month', '2032-06', 'units', 0)))))) ->> 'changed')::int,
  1, 'نقص من تاريخين في جرد واحد');
reset role;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 701 and location_id = (select m from mv_t)), 1::numeric, 'الرصيد بقى 1');
rollback;

-- الدفعة 80: «محاولة تعديل الأرصدة السالبة آليا» زي فارما فلاي: تاريخ الصلاحية السالب بيبقى صفر، والنقص من آخر تاريخ للصنف في نفس المخزن
-- (الخروج Ctrl+Q لكل الأصناف، كارت الصنف لصنف واحد، والنقل الليلي). في transaction بيترجع
begin;
create temp table mv_t as select (select id from ph.locations where is_default_sale) as m;
grant select on mv_t to authenticated;
create temp view neg_t as
  select x.item_id, string_agg(to_char(bt.expiry, 'YYYY-MM') || '=' || round(x.q), ' | ' order by bt.expiry) as s
  from (select item_id, batch_id, sum(qty_units) as q from ph.stock_balances where location_id = (select m from mv_t) group by 1, 2) x
  join ph.batches bt on bt.id = x.batch_id group by x.item_id;
grant select on neg_t to authenticated;
-- صنف بأربع تواريخ: 2028-01 = 4، 2029-06 = −3، 2030-01 = 2، 2031-01 = 2
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.items (id, name_en, pack_parts, public_price) values (703, 'DEMO MINUS FOUR', 1, 30), (704, 'DEMO MINUS SHORT', 1, 30);
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values
  (703, '2028-01-28', 30, 20, 'opening'), (703, '2029-06-28', 30, 20, 'opening'), (703, '2030-01-28', 30, 21, 'opening'), (703, '2031-01-28', 30, 22, 'opening'),
  (704, '2029-01-28', 30, 20, 'opening'), (704, '2030-01-28', 30, 20, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select b.item_id, b.id, (select m from mv_t),
         case to_char(b.expiry, 'YYYY-MM') when '2028-01' then 4 when '2029-06' then -3 when '2029-01' then -5 else 2 end, 'adjust', 0
  from ph.batches b where b.item_id in (703, 704);
update ph.settings set allow_negative_stock = false where id = 1;
select tst.eq(has_function_privilege('authenticated', 'ph.fix_negative_expiry_run(bigint, timestamptz, text)', 'execute'), false,
              'الشغل نفسه مقفول قدام الشاشات (من ph.fix_negative_batches بس)');

-- كارت الصنف (صنف واحد)، والكاشير مسموحله زي فارما فلاي عند الخروج
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select concat_ws(' / ', r ->> 'negative', r ->> 'fixed', jsonb_array_length(r -> 'nos')) from (select ph.fix_negative_batches(701) as r) x),
              '1 / 1 / 1', 'صلاحية سالبة واحدة واتظبطت، في مستند واحد');
reset role;
select tst.eq((select s from neg_t where item_id = 701), '2029-01=0 | 2031-01=3', 'السالب بقى صفر والنقص من آخر تاريخ (الإجمالي 3 زي ما هو)');
select tst.eq((select s from neg_t where item_id = 703), '2028-01=4 | 2029-06=-3 | 2030-01=2 | 2031-01=2', 'الصنف التاني ماتلمسش (الزرار لصنف واحد)');
select tst.eq((select concat_ws(' / ', a.reason, a.note, a.source) from ph.stock_adjustments a where a.reason = 'negative'),
              'negative / محاولة تعديل الأرصدة السالبة آليا / ph', 'المستند: تعديل بسبب الأرصدة السالبة');
select tst.eq((select string_agg(distinct ph.move_op(m.doc_type, a.reason, a.legacy_no, m.qty_units), ',')
               from ph.stock_moves m join ph.stock_adjustments a on m.doc_type = 'adjust' and a.id = m.doc_id where a.reason = 'negative'),
              'تعديل الأرصدة السالبة', 'في «تقرير حركة الأصناف» و«كارت الصنف»: «تعديل الأرصدة السالبة»');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select (x ->> 'x')::boolean from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO MINUS', 'DEMO MINUS DROP')) x), false, 'علامة [X] راحت من الجرد');

-- الخروج (كل الأصناف): النقص 3 من آخر تاريخ الأول: 2 من 2031 و1 من 2030، و2028 زي ما هو
select tst.eq((select (r ->> 'fixed')::int from (select ph.fix_negative_batches(null) as r) x), 1, 'الخروج: الصنف التاني اتظبط');
reset role;
select tst.eq((select s from neg_t where item_id = 703), '2028-01=4 | 2029-06=0 | 2030-01=1 | 2031-01=0', 'النقص من آخر تاريخ الأول (زي فارما فلاي)');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 703), 5::numeric, 'إجمالي الصنف مااتغيرش');
-- الموجب مايكفيش والبيع بالسالب مقفول: التاريخ بيفضل زي ما هو (من غير نص تسوية)
select tst.eq((select s from neg_t where item_id = 704), '2029-01=-5 | 2030-01=2', 'الموجب (2) مايكفيش السالب (5): مااتلمسش');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select (r ->> 'fixed')::int from (select ph.fix_negative_batches(704) as r) x), 0, 'مرة تانية: مفيش حاجة اتظبطت');
reset role;
-- البيع بالسالب مفتوح (زي إعداد الصيدلية): اللي يكفي بيتاخد، والباقي سالب. والنقل الليلي بيعلّم المستند «فارما فلاي»
update ph.settings set allow_negative_stock = true where id = 1;
select tst.eq((select concat_ws(' / ', r ->> 'negative', r ->> 'fixed') from (select ph.fix_negative_expiry_run(704, now(), 'pharmafly') as r) x), '1 / 0',
              'من النقل: اتاخد اللي يكفي بس');
select tst.eq((select s from neg_t where item_id = 704), '2029-01=-3 | 2030-01=0', 'الباقي فضل سالب (3)');
select tst.eq((select count(*) from ph.stock_adjustments where reason = 'negative' and source = 'pharmafly'), 1::bigint, 'مستند النقل الليلي متعلّم «فارما فلاي»');
update ph.settings set allow_negative_stock = false where id = 1;
rollback;
-- الدفعة 81: «تكلفة مخزون الصنف» في كارت الصنف: الرصيد بكل مخزن وتاريخ، وقيمته بقانون التكلفة الأول، والمتوسط وسعر البيع والربح المتوقع
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (705, 'DEMO STOCK COST', 2, 40);
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values
  (705, '2029-01-28', 44, 11, 'opening'), (705, '2028-01-28', 40, 10, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select b.item_id, b.id, (select id from ph.locations where is_default_sale), case when b.expiry < '2029-01-01' then 3 else 4 end, 'adjust', 0
  from ph.batches b where b.item_id = 705;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- مالوش شرا: القيمة من تكلفة الرصيد (3 × 10 + 4 × 11 = 74)، والبيع بسعر الكارت لكل التواريخ (7 × 40 ÷ 2 = 140) زي البيع نفسه،
-- مش بسعر التشغيلة (44 على التاريخ التاني): 202612122500
select tst.eq((select concat_ws(' / ', r ->> 'units', r ->> 'cost', r ->> 'sale', coalesce(r ->> 'average', '-'), r ->> 'law_missing', jsonb_array_length(r -> 'rows'))
               from (select ph.item_stock_cost(705) as r) x),
              '7.00 / 74.00 / 140.00 / - / true / 2', 'من غير شرا: الكمية والقيمة من الرصيد وسعر الكارت، ومفيش متوسط');
select tst.eq((select sum((x ->> 'value')::numeric) from jsonb_array_elements(ph.report_stock('card') -> 'rows') x where (x ->> 'code')::bigint = 705), 140.00,
              'تقرير المخزون: القيمة سعر البيع بسعر الكارت، مش سعر تشغيلة قديمة');
select tst.eq((select sum((x ->> 'value')::numeric) from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x where (x ->> 'code')::bigint = 705), 140.00,
              'لم تباع: نفس القيمة بسعر الكارت');
select tst.eq((select concat_ws(' / ', r -> 'rows' -> 0 ->> 'expiry', r -> 'rows' -> 0 ->> 'units', r -> 'rows' -> 0 ->> 'cost')
               from (select ph.item_stock_cost(705) as r) x),
              '2028-01-28 / 3.00 / 30.00', 'السطور بالمخزن وبعدها التاريخ الأقدم الأول');
reset role;
-- بقانون التكلفة: آخر شرا 24 للعلبة (12 للوحدة) → 7 × 12 = 84
insert into ph.item_cost_points (item_id, day, unit_cost) values (705, ph.business_day() - 1, 12);
-- صنف 500 (عليه شرا مرحّل) ياخد رصيد 6 وحدات على أحدث تشغيلة ليه
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 500, (select max(id) from ph.batches where item_id = 500), (select id from ph.locations where is_default_sale), 6, 'adjust', 0;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', r ->> 'cost', r ->> 'last_cost', r ->> 'law_missing', r -> 'rows' -> 1 ->> 'cost')
               from (select ph.item_stock_cost(705) as r) x),
              '84.00 / 24.00 / false / 48.00', 'القيمة بقانون التكلفة (آخر شرا) لكل التواريخ');
-- صنف بشرا مرحّل: المتوسط من سطور الشرا، ونفس «اخر سعر التكلفة» و«متوسط سعر التكلفة» اللي في الكارت
select tst.eq((select (r ->> 'units')::numeric > 0 from (select ph.item_stock_cost(500) as r) x), true, 'الصنف 500 عليه رصيد');
select tst.eq((select concat_ws(' / ', r ->> 'last_cost', r ->> 'avg_cost') from (select ph.item_stock_cost(500) as r) x),
              (select concat_ws(' / ', k ->> 'last_cost', k ->> 'avg_cost') from (select ph.item_costs(500) as k) y),
              'اخر سعر التكلفة ومتوسطه زي الكارت بالظبط');
select tst.eq((select (r ->> 'average')::numeric from (select ph.item_stock_cost(500) as r) x),
              (select round(sum(sb.qty_units) * (select sum(l.cost_total) / sum((l.packs + l.bonus_packs) * 3) from ph.purchase_invoice_lines l
                 join ph.purchase_invoices v on v.id = l.invoice_id and v.status = 'posted' where l.item_id = 500), 2)
               from ph.stock_balances sb where sb.item_id = 500 and sb.qty_units <> 0),
              'القيمة بمتوسط التكلفة = الرصيد × متوسط تكلفة الوحدة من الشرا');
select tst.eq((select (r ->> 'cost')::numeric from (select ph.item_stock_cost(500) as r) x),
              (select round(sum(sb.qty_units) * ph.law_unit_cost(500, ph.business_day()), 2) from ph.stock_balances sb where sb.item_id = 500 and sb.qty_units <> 0),
              'القيمة سعر تكلفة = الرصيد × آخر سعر شرا للوحدة');
-- الكاشير مابيشوفش التكاليف
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.item_stock_cost(705), null::jsonb, 'الكاشير مابيشوفش تكلفة مخزون الصنف');
reset role;
rollback;
-- الدفعة 82: «تعديل» فاتورة مشتريات محفوظة زي فارما فلاي: تعديل صنف، حذف صنف، إضافة صنف، والرأس. الفرق بيتكتب حركات في المخزون
-- وحساب المورد، والسجل، وتكلفة البيع اللي بعدها بقانون التكلفة. والقفل والصلاحيات. في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (706, 'DEMO EDIT TAB', 2, 20, true), (707, 'DEMO EDIT SYRUP', 1, 10, false), (708, 'DEMO EDIT GEL', 1, 15, false);
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- الفاتورة: 3 علب DEMO EDIT TAB × 20 بخصم 10 = 54 وبونص علبة، و5 DEMO EDIT SYRUP × 10 بخصم 20 = 40. الإجمالي 94
select set_config('tst.ped', ph.save_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-EDIT', 'net_total', 94,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 706, 'packs', 3, 'bonus', 1, 'disc', 10, 'expiry', to_char(current_date + 730, 'YYYY-MM-28')),
    jsonb_build_object('item_id', 707, 'packs', 5, 'disc', 20)))) ->> 'purchase_id', false);
reset role;
select set_config('tst.l707', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ped')::bigint and item_id = 707)::text, false);
select set_config('tst.l706', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ped')::bigint and item_id = 706)::text, false);
select set_config('tst.ev', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 2, 0), ph.offer_pct(i.id, now())) from ph.items i where i.id = 707)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- اتباع علبتين من الشراب: تكلفتهم بالقانون 8 (40 ÷ 5)
select set_config('tst.esale', ph.post_sale(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000011',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 707, 'packs', 2)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.ev')::numeric)))) ->> 'sale_id', false);
reset role;
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.esale')::bigint),
              8::numeric, 'قبل التعديل: تكلفة البيع بالقانون 8');
select tst.eq((ph.purchase_view('purchase', current_setting('tst.ped')::bigint) ->> 'edit_block') is null, true, 'المالك: الفاتورة تتعدل');
select tst.eq((select concat_ws(' / ', x ->> 'code', jsonb_array_length(x -> 'lines'), x #>> '{lines,1,disc}', x #>> '{lines,1,left}', x #>> '{supplier,no}')
               from (select ph.purchase_edit_load(current_setting('tst.ped')::bigint) as x) y),
              'T-EDIT / 2 / 20.0000 / 3.00 / 9001', 'الفاتورة بسطورها للشاشة: الخصم من التكلفة، والموجود من السطر بعد البيع');

-- التعديل: الشراب 4 علب بخصم 12.5 (35)، المسح لـ DEMO EDIT TAB، وDEMO EDIT GEL علبتين × 15 (30)، ورقم المورد T-EDIT2، والإجمالي 64 (خصم 1)
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.er', ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000002',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-EDIT2', 'net_total', 64,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.l707')::bigint, 'item_id', 707, 'packs', 4, 'disc', 12.5, 'price', 10),
    jsonb_build_object('item_id', 708, 'packs', 2, 'price', 15))))::text, false);
reset role;
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'old_total', x ->> 'lines_total', x ->> 'changes', x ->> 'repeat') from (select current_setting('tst.er')::jsonb as x) y),
              '64.00 / 94.00 / 65.00 / 5 / false', 'التعديل اتسجل: الإجمالي 64 بدل 94، وخمس تغييرات');
select tst.eq((select concat_ws(' / ', supplier_doc_no, total, header_adjust, status, (select count(*) from ph.purchase_invoice_lines where invoice_id = i.id))
               from ph.purchase_invoices i where i.id = current_setting('tst.ped')::bigint),
              'T-EDIT2 / 64.00 / -1.00 / posted / 2', 'الفاتورة بحالتها الجديدة: الإجمالي = السطور + الخصم على الفاتورة');
select tst.eq((select string_agg(it.name_en || '=' || x.q, ' | ' order by it.id) from
                 (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase' and doc_id = current_setting('tst.ped')::bigint group by 1) x
               join ph.items it on it.id = x.item_id),
              'DEMO EDIT TAB=0.00 | DEMO EDIT SYRUP=4.00 | DEMO EDIT GEL=2.00', 'حركة المخزون بالفرق: الممسوح طلع كله، والشراب 4، والجديد دخل');
select tst.eq((select string_agg(it.name_en || '=' || x.q, ' | ' order by it.id) from
                 (select item_id, sum(qty_units) as q from ph.stock_balances where item_id in (706, 707, 708) group by 1) x
               join ph.items it on it.id = x.item_id),
              'DEMO EDIT TAB=0.00 | DEMO EDIT SYRUP=2.00 | DEMO EDIT GEL=2.00', 'الرصيد: الشراب 4 − 2 اتباعوا = 2');
select tst.eq((select count(*) from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = current_setting('tst.ped')::bigint
                 and m.business_day <> (select min(business_day) from ph.stock_moves where doc_type = 'purchase' and doc_id = current_setting('tst.ped')::bigint)),
              0::bigint, 'حركات التعديل بيوم الفاتورة الأصلي');
select tst.eq((select concat_ws(' / ', sum(amount), count(*), max(note)) from ph.party_ledger where party_type = 'supplier' and doc_type = 'purchase'
                 and doc_id = current_setting('tst.ped')::bigint),
              '64.00 / 2 / تعديل فاتورة مشتريات', 'حساب المورد: الفاتورة 94 والتعديل −30');
select tst.eq((select concat_ws(' / ', b.unit_cost, b.public_price) from ph.batches b join ph.purchase_invoice_lines l on l.batch_id = b.id
               where l.id = current_setting('tst.l707')::bigint), '8.7500 / 10.00', 'التشغيلة بالتكلفة الجديدة (35 ÷ 4)');
select tst.eq((select string_agg(item_id || '=' || unit_cost, ' | ' order by item_id) from ph.item_cost_points where purchase_id = current_setting('tst.ped')::bigint),
              '707=8.7500 | 708=15.0000', 'نقط قانون التكلفة اتكتبت تاني (والممسوح مالوش نقطة)');
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.esale')::bigint),
              8.75::numeric, 'تكلفة البيع اللي بعد الفاتورة اتحسبت تاني بالتكلفة الصح');
select tst.eq((select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from ph.purchase_edits e, jsonb_array_elements(e.changes) x
               where e.purchase_id = current_setting('tst.ped')::bigint),
              'add,delete,doc,edit,total', 'السجل: اضافة صنف، حذف الصنف، تعديل الصنف، ورقم الفاتورة والإجمالي');
select tst.eq((select e.before ->> 'code' from ph.purchase_edits e where e.purchase_id = current_setting('tst.ped')::bigint), 'T-EDIT', 'والفاتورة قبل التعديل محفوظة');
select tst.eq((select concat_ws(' / ', x ->> 'edits', x ->> 'code', jsonb_array_length(x -> 'lines')) from (select ph.purchase_view('purchase', current_setting('tst.ped')::bigint) as x) y),
              '1 / T-EDIT2 / 2', '«بحث»: الفاتورة بعد التعديل وعدد مرات التعديل');
select tst.fails($$update ph.purchase_invoices set note = 'x' where id = current_setting('tst.ped')::bigint$$, 'اترحّل', 'من برا التعديل: الفاتورة المرحّلة مقفولة');
select tst.fails($$delete from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ped')::bigint$$, 'مرحّل', 'وسطورها مقفولة');
select tst.fails($$delete from ph.purchase_edits$$, 'مابيتعدلش', 'السجل مابيتمسحش');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000002')) ->> 'repeat')::boolean, true,
              'نفس التعديل اتبعت تاني: بيرجّع اللي اتسجل');
-- نفس الحالة تاني: مفيش تعديل
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000003',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_doc_no', 'T-EDIT2', 'net_total', 64,
  'lines', (select jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', x ->> 'packs', 'bonus', x ->> 'bonus',
                                                'disc', x ->> 'disc', 'price', x ->> 'price', 'expiry', x ->> 'expiry'))
            from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.ped')::bigint) -> 'lines') x))) ->> 'unchanged')::boolean, true,
              'السطور زي ما هي (الخصم من الشاشة): مفيش حاجة اتغيرت');
-- الشراب اتباع منه 2: الكمية ماتقلّش عن اللي فاضل
select tst.fails($$select ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000004',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_doc_no', 'T-EDIT2',
  'lines', jsonb_build_array(jsonb_build_object('line_id', current_setting('tst.l707')::bigint, 'item_id', 707, 'packs', 1, 'disc', 12.5, 'price', 10),
                             jsonb_build_object('line_id', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ped')::bigint and item_id = 708),
                                                'item_id', 708, 'packs', 2, 'price', 15))))$$,
  'اتباع أو اتنقل', 'كمية اتباعت: التعديل مايقلّش عن الموجود');
select tst.fails($$select ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000005',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_doc_no', 'T-EDIT2', 'location_id', 32000,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 708, 'packs', 1, 'price', 15))))$$, 'مخزن الفاتورة', 'مخزن الفاتورة مايتغيرش');
-- فاتورة تانية فيها سطر رجع للمورد بإشعار: السطر ده بيفضل زي ما هو، ومورد الفاتورة مايتغيرش
select set_config('tst.ped2', ph.save_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000006',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-EDIT-B',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 708, 'packs', 1, 'price', 15),
                             jsonb_build_object('item_id', 707, 'packs', 1, 'price', 10, 'returned', true)))) ->> 'purchase_id', false);
select tst.fails($$select ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000007',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_doc_no', 'T-EDIT-B',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 708, 'packs', 1, 'price', 15))))$$, 'اتسجلت قبل كده', 'رقم فاتورة مورد متسجل على فاتورة تانية');
select tst.eq((select x #>> '{lines,1,returned}' from (select ph.purchase_edit_load(current_setting('tst.ped2')::bigint) as x) y), 'true', 'السطر اللي رجع متعلّم');
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000008',
  'purchase_id', current_setting('tst.ped2')::bigint, 'supplier_doc_no', 'T-EDIT-B',
  'lines', (select jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', 3, 'price', x ->> 'price'))
            from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.ped2')::bigint) -> 'lines') x))) ->> 'total')::numeric, 55::numeric,
              'الجيل بقى 3 (45) والسطر اللي رجع بالـ 10 بتاعته زي ما هو');
reset role;
select tst.eq((select string_agg(it.name_en || '=' || l.packs, ' | ' order by l.id) from ph.purchase_invoice_lines l join ph.items it on it.id = l.item_id
               where l.invoice_id = current_setting('tst.ped2')::bigint), 'DEMO EDIT GEL=3.00 | DEMO EDIT SYRUP=1.00', 'السطر اللي رجع للمورد مااتعدلش');
insert into ph.suppliers (name, legacy_id, kind) values ('مورد تجربة التعديل', '9801', 'warehouse');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000009',
  'purchase_id', current_setting('tst.ped2')::bigint, 'supplier_id', (select id from ph.suppliers where legacy_id = '9801'), 'supplier_doc_no', 'T-EDIT-B',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 708, 'packs', 1, 'price', 15))))$$, 'اشعار مرتجع', 'عليها إشعار: موردها مايتغيرش');
-- المورد اتغيّر: الفاتورة طلعت من حساب الأول ودخلت حساب التاني
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000010',
  'purchase_id', current_setting('tst.ped')::bigint, 'supplier_id', (select id from ph.suppliers where legacy_id = '9801'), 'supplier_doc_no', 'T-EDIT2',
  'lines', (select jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', x ->> 'packs', 'disc', x ->> 'disc', 'price', x ->> 'price'))
            from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.ped')::bigint) -> 'lines') x))) ->> 'total')::numeric, 64::numeric,
              'المورد اتغيّر والإجمالي زي ما هو');
reset role;
select tst.eq((select string_agg(s.legacy_id || '=' || x.a, ' | ' order by s.legacy_id) from
                 (select party_id, sum(amount) as a from ph.party_ledger where doc_type = 'purchase' and doc_id = current_setting('tst.ped')::bigint group by 1) x
               join ph.suppliers s on s.id = x.party_id), '9001=0.00 | 9801=64.00', 'حساب المورد الأول رجع زي ما كان، والتاني عليه الفاتورة');

-- الصلاحيات زي فارما فلاي: الكاشير لأ، «يمكنه تعديل فواتير الشراء» مقفولة لأ، والمسددة للي له حق الاشراف بس
update ph.staff set perms = '{"edit_purchases": false}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.purchase_edit_load(current_setting('tst.ped')::bigint)$$, 'مسموح', 'الكاشير مايعدّلش فاتورة شرا');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.purchase_edit_load(current_setting('tst.ped')::bigint)$$, 'غير مسموح لك بتعديل فواتير المشتريات', 'الصيدلي من غير الصلاحية');
reset role;
update ph.staff set perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.settled_purchases (doc_type, doc_id) values ('purchase', current_setting('tst.ped')::bigint);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.purchase_edit_load(current_setting('tst.ped2')::bigint) ->> 'code', 'T-EDIT-B', 'الصيدلي بالصلاحية بيفتح الفاتورة اللي لسه ماتسددتش');
select tst.fails($$select ph.purchase_edit_load(current_setting('tst.ped')::bigint)$$, 'بعد السداد', 'والمسددة لأ');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.purchase_edit_load(current_setting('tst.ped')::bigint) ->> 'settled', 'true', 'المالك بيعدّل المسددة');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/edit_purchase', 'rpc/purchase_edit_load') and keys = '{purchases}'), 2::bigint,
              'التعديل من قايمة «فواتير مشتريات»');
rollback;

-- الدفعة 83: «حذف» فاتورة مشتريات محفوظة بالكامل زي فارما فلاي: حركات عكسية في المخزون وحساب المورد، وقانون التكلفة يرجع للفاتورة
-- اللي قبلها، والرأس بيفضل «deleted» (رقم المورد بيتفضى). مابتتمسحش: اتباع منها، عليها إشعار، اتسدد منها. في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (711, 'DEMO DEL TAB', 2, 20, false), (712, 'DEMO DEL SYRUP', 1, 10, false);
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- A من 3 أيام: 5 شراب بخصم 50 = 25 (العلبة 5). C النهارده: 4 شراب بخصم 20 = 32 (العلبة 8). B: 3 علب DEMO DEL TAB بخصم 10 = 54
select set_config('tst.da', ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-A', 'invoice_date', current_date - 3,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 5, 'disc', 50)))) ->> 'purchase_id', false);
select set_config('tst.db', ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000002',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-B',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 711, 'packs', 3, 'disc', 10)))) ->> 'purchase_id', false);
select set_config('tst.dc', ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000003',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-C',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 4, 'disc', 20)))) ->> 'purchase_id', false);
reset role;
select set_config('tst.dv1', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 1, 0), ph.offer_pct(i.id, now())) from ph.items i where i.id = 711)::text, false);
select set_config('tst.dv2', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 1, 0), ph.offer_pct(i.id, now())) from ph.items i where i.id = 712)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- اتباعت علبة DEMO DEL TAB (من B)، وعلبة شراب (من تشغيلة A الأقدم): تكلفتها بالقانون 8 (آخر شرا = C)
select ph.post_sale(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000011',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 711, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.dv1')::numeric))));
select set_config('tst.dsale', ph.post_sale(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000012',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.dv2')::numeric)))) ->> 'sale_id', false);
reset role;
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.dsale')::bigint),
              8::numeric, 'قبل الحذف: تكلفة البيع بالقانون 8 (آخر شرا)');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000021',
  'purchase_id', current_setting('tst.db')::bigint))$$, 'اتباع أو اتنقل', 'اتباع منها: الفاتورة مابتتمسحش');
-- حذف C
select set_config('tst.dr', ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000022',
  'purchase_id', current_setting('tst.dc')::bigint))::text, false);
reset role;
select tst.eq((select concat_ws(' / ', x ->> 'code', x ->> 'old_total', x ->> 'lines', x ->> 'deleted', x ->> 'repeat') from (select current_setting('tst.dr')::jsonb as x) y),
              'T-DEL-C / 32.00 / 1 / true / false', 'الفاتورة اتمسحت: إجماليها 32 وسطر واحد');
select tst.eq((select concat_ws(' / ', status, coalesce(supplier_doc_no, '-'), total, header_adjust, no is not null,
                                (select count(*) from ph.purchase_invoice_lines where invoice_id = i.id))
               from ph.purchase_invoices i where i.id = current_setting('tst.dc')::bigint),
              'deleted / - / 0.00 / 0.00 / t / 0', 'الرأس فاضل برقمه (الأرقام مسلسلة)، من غير سطور، ورقم المورد اتفضى');
select tst.eq((select concat_ws(' / ', sum(qty_units), count(*)) from ph.stock_moves where doc_type = 'purchase' and doc_id = current_setting('tst.dc')::bigint),
              '0.00 / 2', 'المخزون: اللي دخل طلع');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 712), 4::numeric, 'رصيد الشراب: 5 − 1 اتباع = 4 (من A)');
select tst.eq((select concat_ws(' / ', sum(amount), count(*)) from ph.party_ledger where party_type = 'supplier' and doc_type = 'purchase'
                 and doc_id = current_setting('tst.dc')::bigint), '0.00 / 2', 'حساب المورد: الفاتورة طلعت منه');
select tst.eq((select note from ph.party_ledger where doc_type = 'purchase' and doc_id = current_setting('tst.dc')::bigint and amount < 0),
              'حذف فاتورة مشتريات', 'بيوصف الحركة');
select tst.eq((select count(*) from ph.item_cost_points where purchase_id = current_setting('tst.dc')::bigint), 0::bigint, 'نقط قانون التكلفة بتاعتها اتشالت');
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.dsale')::bigint),
              5::numeric, 'تكلفة البيع رجعت للفاتورة اللي قبلها (A = 5)');
select tst.eq((select concat_ws(' / ', e.changes #>> '{0,kind}', e.before ->> 'code', e.old_total, e.new_total) from ph.purchase_edits e
               where e.purchase_id = current_setting('tst.dc')::bigint), 'delete_invoice / T-DEL-C / 32.00 / 0.00', 'السجل: الفاتورة قبل الحذف');
select tst.eq(ph.purchase_view('purchase', current_setting('tst.dc')::bigint) is null, true, '«بحث»: الممسوحة مابتظهرش');
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات', 'حساب فواتير الشرا مظبوط') and ok),
              3::bigint, 'فحص الدفاتر سليم بعد الحذف');
select tst.fails($$update ph.purchase_invoices set note = 'x' where id = current_setting('tst.dc')::bigint$$, 'اتمسح', 'الممسوحة مقفولة');
select tst.fails($$insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, public_price, cost_total)
  values (current_setting('tst.dc')::bigint, 712, 1, 10, 10)$$, 'مرحّل', 'ومافيش سطور تتضاف عليها');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000022')) ->> 'repeat')::boolean, true,
              'نفس الحذف اتبعت تاني: بيرجّع اللي اتسجل');
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000023',
  'purchase_id', current_setting('tst.dc')::bigint))$$, 'اتمسحت', 'اتمسحت قبل كده');
select tst.fails($$select ph.purchase_edit_load(current_setting('tst.dc')::bigint)$$, 'اتمسحت', 'والممسوحة مابتتعدلش');
-- رقم فاتورة المورد بيتدخل تاني صح
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000004',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-C',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 4, 'disc', 25)))) ->> 'purchase_id') is not null, true,
              'نفس رقم فاتورة المورد اتدخل تاني بعد الحذف');
-- عليها اشعار مرتجع، أو اتسدد منها: مابتتمسحش
select set_config('tst.dd', ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000005',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-D',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 2, 'price', 10),
                             jsonb_build_object('item_id', 711, 'packs', 1, 'price', 20, 'returned', true)))) ->> 'purchase_id', false);
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000024',
  'purchase_id', current_setting('tst.dd')::bigint))$$, 'اشعار مرتجع', 'عليها اشعار مرتجع: مابتتمسحش');
select set_config('tst.de', ph.save_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000006',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-DEL-E',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 712, 'packs', 1, 'price', 10)))) ->> 'purchase_id', false);
reset role;
insert into ph.settled_purchases (doc_type, doc_id) values ('purchase', current_setting('tst.de')::bigint);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000025',
  'purchase_id', current_setting('tst.de')::bigint))$$, 'اتسدد منها', 'اتسدد منها: مابتتمسحش ولا للمالك');
-- الصلاحيات زي التعديل: الكاشير لأ، والصيدلي من غير «يمكنه تعديل فواتير الشراء» لأ
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000026',
  'purchase_id', current_setting('tst.da')::bigint))$$, 'مسموح', 'الكاشير مايمسحش فاتورة شرا');
reset role;
update ph.staff set perms = '{"edit_purchases": false}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.delete_purchase(jsonb_build_object('client_uuid', '83838383-0000-0000-0000-000000000027',
  'purchase_id', current_setting('tst.da')::bigint))$$, 'غير مسموح لك بتعديل فواتير المشتريات', 'الصيدلي من غير الصلاحية');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path = 'rpc/delete_purchase' and keys = '{purchases}'), 1::bigint, 'الحذف من قايمة «فواتير مشتريات»');
rollback;

-- الدفعة 84: «تعديل» و«حذف» اشعار مرتجع مشتريات محفوظ زي فارما فلاي: الفرق في المخزون وحساب المورد، والسجل، والقفل.
-- مايتعدلش: الاشعار المعمول من فاتورة («−»)، ومخزنه، وزيادة عن الموجود. في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (716, 'DEMO RET TAB', 2, 20, true), (717, 'DEMO RET SYRUP', 1, 10, false);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد تجربة المرتجع', '9841', 'warehouse');
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- الشرا: 5 علب DEMO RET TAB (10 وحدات) و6 شراب
select set_config('tst.rp', ph.save_purchase(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-RET-P',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 716, 'packs', 5, 'expiry', to_char(current_date + 400, 'YYYY-MM-28')),
    jsonb_build_object('item_id', 717, 'packs', 6)))) ->> 'purchase_id', false);
reset role;
select set_config('tst.b716', (select batch_id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.rp')::bigint and item_id = 716)::text, false);
select set_config('tst.b717', (select batch_id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.rp')::bigint and item_id = 717)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- الاشعار R-84: علبتين TAB بخصم 10 (36) و3 شراب (30) = 66
select set_config('tst.rr', ph.save_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000011',
  'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-84',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 716, 'batch_id', current_setting('tst.b716')::bigint, 'packs', 2, 'disc', 10),
    jsonb_build_object('item_id', 717, 'batch_id', current_setting('tst.b717')::bigint, 'packs', 3)))) ->> 'return_id', false);
select tst.eq((ph.purchase_view('purchase_return', current_setting('tst.rr')::bigint) ->> 'edit_block') is null, true, 'المالك: الاشعار يتعدل');
select tst.eq((select concat_ws(' / ', x ->> 'code', jsonb_array_length(x -> 'lines'),
                 (select concat_ws(' / ', z ->> 'packs', z ->> 'price', z ->> 'disc', z ->> 'have') from jsonb_array_elements(x -> 'lines') z where (z ->> 'item_id')::int = 716))
               from (select ph.purchase_return_edit_load(current_setting('tst.rr')::bigint) as x) y),
              'R-84 / 2 / 2.00 / 20.00 / 10.000000 / 10.00', 'الاشعار بسطوره للشاشة: العلب وسعر الكارت والخصم، وأقصى اللي يرجع = الموجود + اللي في الاشعار');

-- التعديل: TAB 3 علب بخصم 10 (54)، الشراب اتشال، ورقم الاشعار R-84B
select set_config('tst.re', ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000012',
  'return_id', current_setting('tst.rr')::bigint, 'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-84B', 'net_total', 54,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 716, 'batch_id', current_setting('tst.b716')::bigint, 'packs', 3, 'disc', 10))))::text, false);
reset role;
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'old_total', x ->> 'changes', x ->> 'repeat') from (select current_setting('tst.re')::jsonb as x) y),
              '54.00 / 66.00 / 4 / false', 'التعديل اتسجل: 54 بدل 66');
select tst.eq((select concat_ws(' / ', credit_note_no, total, header_adjust, status, (select count(*) from ph.purchase_return_lines where return_id = x.id))
               from ph.purchase_returns x where x.id = current_setting('tst.rr')::bigint), 'R-84B / 54.00 / 0.00 / posted / 1', 'الاشعار بحالته الجديدة');
select tst.eq((select string_agg(it.name_en || '=' || q.s, ' | ' order by it.id) from
                 (select item_id, sum(qty_units) as s from ph.stock_balances where item_id in (716, 717) group by 1) q join ph.items it on it.id = q.item_id),
              'DEMO RET TAB=4.00 | DEMO RET SYRUP=6.00', 'المخزون: TAB رجع منه 6 وحدات، والشراب رجع كله');
select tst.eq((select count(*) from ph.stock_moves m where m.doc_type = 'purchase_return' and m.doc_id = current_setting('tst.rr')::bigint
                 and m.business_day <> (select min(business_day) from ph.stock_moves where doc_type = 'purchase_return' and doc_id = current_setting('tst.rr')::bigint)),
              0::bigint, 'حركات التعديل بيوم الاشعار الأصلي');
select tst.eq((select concat_ws(' / ', sum(amount), count(*)) from ph.party_ledger where party_type = 'supplier' and doc_type = 'purchase_return'
                 and doc_id = current_setting('tst.rr')::bigint), '-54.00 / 2', 'حساب المورد: الاشعار −66 والتعديل +12');
select tst.eq((select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from ph.purchase_return_edits e, jsonb_array_elements(e.changes) x
               where e.return_id = current_setting('tst.rr')::bigint), 'delete,doc,edit,total', 'السجل: تعديل الصنف وحذف الصنف والرقم والإجمالي');
select tst.eq((select e.before ->> 'code' from ph.purchase_return_edits e where e.return_id = current_setting('tst.rr')::bigint), 'R-84', 'والاشعار قبل التعديل محفوظ');
select tst.eq((select concat_ws(' / ', x ->> 'edits', x ->> 'code', jsonb_array_length(x -> 'lines')) from (select ph.purchase_view('purchase_return', current_setting('tst.rr')::bigint) as x) y),
              '1 / R-84B / 1', '«بحث»: الاشعار بعد التعديل');
select tst.fails($$update ph.purchase_returns set credit_note_no = 'x' where id = current_setting('tst.rr')::bigint$$, 'اترحّل', 'من برا التعديل: الاشعار مقفول');
select tst.fails($$delete from ph.purchase_return_lines where return_id = current_setting('tst.rr')::bigint$$, 'مرحّل', 'وسطوره مقفولة');
select tst.fails($$delete from ph.purchase_return_edits$$, 'مابيتعدلش', 'السجل مابيتمسحش');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000012')) ->> 'repeat')::boolean, true, 'نفس التعديل اتبعت تاني');
select tst.eq((ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000013',
  'return_id', current_setting('tst.rr')::bigint, 'credit_note_no', 'R-84B', 'net_total', 54,
  'lines', (select jsonb_agg(jsonb_build_object('item_id', x ->> 'item_id', 'batch_id', x ->> 'batch_id', 'packs', x ->> 'packs', 'disc', x ->> 'disc', 'price', x ->> 'price'))
            from jsonb_array_elements(ph.purchase_return_edit_load(current_setting('tst.rr')::bigint) -> 'lines') x))) ->> 'unchanged')::boolean, true,
              'السطور زي ما هي: مفيش حاجة اتغيرت');
reset role;
update ph.items set public_price = 15 where id = 716;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', z ->> 'price', z ->> 'disc') from jsonb_array_elements(ph.purchase_return_edit_load(current_setting('tst.rr')::bigint) -> 'lines') z),
              '18.00 / 0.000000', 'سعر الكارت نزل تحت قيمة الاشعار: السعر = القيمة ÷ العلب والخصم صفر (مش بالسالب)');
reset role;
update ph.items set public_price = 20 where id = 716;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000014',
  'return_id', current_setting('tst.rr')::bigint, 'credit_note_no', 'R-84B',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 716, 'batch_id', current_setting('tst.b716')::bigint, 'packs', 6))))$$,
  'أكتر من الموجود', 'مايرجعش أكتر من الموجود + اللي في الاشعار');
select tst.fails($$select ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000015',
  'return_id', current_setting('tst.rr')::bigint, 'location_id', 32000,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 716, 'batch_id', current_setting('tst.b716')::bigint, 'packs', 1))))$$, 'مخزن الاشعار', 'مخزن الاشعار مايتغيرش');
select tst.fails($$select ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000016',
  'return_id', current_setting('tst.rr')::bigint, 'lines', '[]'::jsonb))$$, 'حذف الاشعار', 'فاضي: بيقول استعمل «حذف الاشعار»');
-- المورد اتغيّر: الاشعار طلع من حساب الأول ودخل حساب التاني
select tst.eq((ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000017',
  'return_id', current_setting('tst.rr')::bigint, 'supplier_id', (select id from ph.suppliers where legacy_id = '9841'), 'credit_note_no', 'R-84B', 'net_total', 54,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 716, 'batch_id', current_setting('tst.b716')::bigint, 'packs', 3, 'disc', 10)))) ->> 'total')::numeric, 54::numeric,
              'المورد اتغيّر والإجمالي زي ما هو');
reset role;
select tst.eq((select string_agg(s.legacy_id || '=' || q.a, ' | ' order by s.legacy_id) from
                 (select party_id, sum(amount) as a from ph.party_ledger where doc_type = 'purchase_return' and doc_id = current_setting('tst.rr')::bigint group by 1) q
               join ph.suppliers s on s.id = q.party_id), '9001=0.00 | 9841=-54.00', 'حساب المورد الأول رجع زي ما كان، والتاني عليه الاشعار');

-- الاشعار المعمول من فاتورة («−»): بيتبع الفاتورة
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.rq', ph.save_purchase(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000002',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-RET-Q',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 717, 'packs', 2, 'price', 10),
                             jsonb_build_object('item_id', 717, 'packs', 1, 'price', 10, 'returned', true)))) ->> 'purchase_id', false);
select tst.fails($$select ph.purchase_return_edit_load((select id from ph.purchase_returns where purchase_id = current_setting('tst.rq')::bigint))$$,
  'معمول من فاتورة المشتريات رقم T-RET-Q', 'المعمول من فاتورة مايتعدلش لوحده');
select tst.fails($$select ph.delete_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000021',
  'return_id', (select id from ph.purchase_returns where purchase_id = current_setting('tst.rq')::bigint)))$$, 'معمول من فاتورة', 'ولا يتمسح لوحده');

-- الحذف: اللي رجع بيرجع المخزون، والاشعار بيطلع من حساب المورد
select set_config('tst.rd', ph.delete_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000022',
  'return_id', current_setting('tst.rr')::bigint))::text, false);
reset role;
select tst.eq((select concat_ws(' / ', x ->> 'code', x ->> 'old_total', x ->> 'lines', x ->> 'deleted') from (select current_setting('tst.rd')::jsonb as x) y),
              'R-84B / 54.00 / 1 / true', 'الاشعار اتمسح');
select tst.eq((select concat_ws(' / ', status, total, header_adjust, no is not null, (select count(*) from ph.purchase_return_lines where return_id = x.id))
               from ph.purchase_returns x where x.id = current_setting('tst.rr')::bigint), 'deleted / 0.00 / 0.00 / t / 0', 'الرأس فاضل برقمه من غير سطور');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 716), 10::numeric, 'TAB رجع المخزون كله');
select tst.eq((select concat_ws(' / ', sum(amount), max(note) filter (where amount > 0 and note like 'حذف%')) from ph.party_ledger
               where doc_type = 'purchase_return' and doc_id = current_setting('tst.rr')::bigint and party_id = (select id from ph.suppliers where legacy_id = '9841')),
              '0.00 / حذف مرتجع مشتريات', 'حساب المورد: الاشعار طلع منه');
select tst.eq(ph.purchase_view('purchase_return', current_setting('tst.rr')::bigint) is null, true, '«بحث»: الممسوح مابيظهرش');
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات') and ok), 2::bigint,
              'فحص الدفاتر سليم بعد التعديل والحذف');
select tst.fails($$update ph.purchase_returns set credit_note_no = 'x' where id = current_setting('tst.rr')::bigint$$, 'اتمسح', 'الممسوح مقفول');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.delete_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000022')) ->> 'repeat')::boolean, true, 'نفس الحذف اتبعت تاني');
select tst.fails($$select ph.delete_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000023',
  'return_id', current_setting('tst.rr')::bigint))$$, 'اتمسح', 'اتمسح قبل كده');
-- اتقفل في «سداد»: مابيتمسحش، وموردُه مايتغيرش
select set_config('tst.rs', ph.save_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000031',
  'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-84S',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 717, 'batch_id', current_setting('tst.b717')::bigint, 'packs', 1)))) ->> 'return_id', false);
reset role;
insert into ph.settled_purchases (doc_type, doc_id) values ('purchase_return', current_setting('tst.rs')::bigint);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.delete_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000032',
  'return_id', current_setting('tst.rs')::bigint))$$, 'اتقفل في «سداد»', 'المقفول في «سداد» مابيتمسحش');
select tst.fails($$select ph.edit_purchase_return(jsonb_build_object('client_uuid', '84848484-0000-0000-0000-000000000033',
  'return_id', current_setting('tst.rs')::bigint, 'supplier_id', (select id from ph.suppliers where legacy_id = '9841'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 717, 'batch_id', current_setting('tst.b717')::bigint, 'packs', 1))))$$,
  'موردُه مايتغيرش', 'ولا موردُه يتغيّر');
-- الصلاحيات: الصيدلي لأ (المرتجع للمالك والمدير)، والمدير من غير «يمكنه تعديل فواتير الشراء» لأ
reset role;
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.purchase_return_edit_load(current_setting('tst.rs')::bigint)$$, 'مسموح', 'الصيدلي مايعدّلش المرتجع');
reset role;
update ph.staff set role = 'manager', perms = '{"edit_purchases": false}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.purchase_return_edit_load(current_setting('tst.rs')::bigint)$$, 'غير مسموح لك بتعديل فواتير المشتريات', 'المدير من غير الصلاحية');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/edit_purchase_return', 'rpc/delete_purchase_return', 'rpc/purchase_return_edit_load')
               and keys = '{preturns}'), 3::bigint, 'التعديل والحذف من قايمة «مرتجع مشتريات»');
rollback;

-- الدفعة 85: «لتغيير قيمة الفاتورة» في «تصفية مشتريات» زي فارما فلاي: القيمة الآجلة الجديدة، والفرق على الفاتورة كلها وفي حساب المورد.
-- في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (721, 'DEMO VAL TAB', 1, 10, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- فاتورة 4 علب × 10 = 40، واشعار علبة = 10
select set_config('tst.vp', ph.save_purchase(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VAL-A',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 721, 'packs', 4)))) ->> 'purchase_id', false);
reset role;
select set_config('tst.vb', (select batch_id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vp')::bigint)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vr', ph.save_purchase_return(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000002',
  'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-VAL',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 721, 'batch_id', current_setting('tst.vb')::bigint, 'packs', 1)))) ->> 'return_id', false);
reset role;
select set_config('tst.vbal', (select coalesce(balance, 0) from ph.party_balances where party_type = 'supplier' and party_id = current_setting('tst.sup')::int)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');

-- الفاتورة: القيمة الآجلة 40 ← 37.50
select set_config('tst.vc', ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000011',
  'doc_type', 'purchase', 'doc_id', current_setting('tst.vp')::bigint, 'owed', 37.5))::text, false);
select tst.eq((select concat_ws(' / ', x ->> 'code', x ->> 'total', x ->> 'old_total', x ->> 'repeat') from (select current_setting('tst.vc')::jsonb as x) y),
              'T-VAL-A / 37.50 / 40.00 / false', 'قيمة الفاتورة اتغيرت: 37.50 بدل 40');
reset role;
select tst.eq((select concat_ws(' / ', total, header_adjust, (select sum(cost_total) from ph.purchase_invoice_lines where invoice_id = x.id))
               from ph.purchase_invoices x where x.id = current_setting('tst.vp')::bigint), '37.50 / -2.50 / 40.00', 'الفرق على الفاتورة كلها، والسطور زي ما هي');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = current_setting('tst.sup')::int)
               - current_setting('tst.vbal')::numeric, -2.50, 'حساب المورد قلّ 2.50');
select tst.eq((select concat_ws(' / ', amount, note) from ph.party_ledger where doc_type = 'purchase' and doc_id = current_setting('tst.vp')::bigint order by id desc limit 1),
              '-2.50 / تغيير قيمة الفاتورة', 'حركة الفرق في حساب المورد');
select tst.eq((select concat_ws(' / ', c ->> 'kind', c ->> 'from', e.old_total, e.new_total) from ph.purchase_edits e, jsonb_array_elements(e.changes) c
               where e.purchase_id = current_setting('tst.vp')::bigint), 'total / سداد مشتريات / 40.00 / 37.50', 'السجل: «سداد مشتريات»');
select tst.eq((select count(*) from ph.item_cost_points where purchase_id = current_setting('tst.vp')::bigint and unit_cost = 10), 1::bigint, 'تكلفة الصنف (قانون التكلفة) زي ما هي');
select tst.eq((select (x ->> 'total')::numeric from (select ph.supplier_unsettled(current_setting('tst.sup')::int) as u) y, jsonb_array_elements(y.u -> 'rows') x
               where x ->> 'doc_type' = 'purchase' and (x ->> 'doc_id')::bigint = current_setting('tst.vp')::bigint), 37.50::numeric, '«تصفية مشتريات»: القيمة الآجلة الجديدة');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000011')) ->> 'repeat')::boolean, true, 'نفس التغيير اتبعت تاني');
select tst.eq((ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000012',
  'doc_type', 'purchase', 'doc_id', current_setting('tst.vp')::bigint, 'owed', 37.5)) ->> 'unchanged')::boolean, true, 'نفس القيمة: مفيش حاجة اتغيرت');
select tst.fails($$select ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000013',
  'doc_type', 'purchase', 'doc_id', current_setting('tst.vp')::bigint, 'owed', -1))$$, 'بالسالب', 'القيمة بالسالب لأ');

-- الاشعار: 10 ← 12 (المورد عليه أكتر لينا)
select tst.eq((ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000021',
  'doc_type', 'purchase_return', 'doc_id', current_setting('tst.vr')::bigint, 'owed', 12)) ->> 'old_total')::numeric, 10::numeric, 'قيمة الاشعار اتغيرت');
reset role;
select tst.eq((select concat_ws(' / ', total, header_adjust) from ph.purchase_returns where id = current_setting('tst.vr')::bigint), '12.00 / 2.00', 'الاشعار: 12 والفرق على الاشعار كله');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = current_setting('tst.sup')::int)
               - current_setting('tst.vbal')::numeric, -4.50, 'حساب المورد: −2.50 من الفاتورة و−2 من الاشعار');
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات') and ok), 2::bigint, 'فحص الدفاتر سليم');
select tst.fails($$update ph.purchase_invoices set total = 1 where id = current_setting('tst.vp')::bigint$$, 'اترحّل', 'الفاتورة مقفولة من برا التغيير');

-- المنقولة من فارما فلاي، والصلاحيات
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000031',
  'doc_type', 'purchase', 'doc_id', current_setting('tst.vp')::bigint, 'owed', 30))$$, 'مسموح', 'الكاشير لأ');
reset role;
update ph.staff set role = 'manager', perms = '{"edit_purchases": false}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.change_purchase_total(jsonb_build_object('client_uuid', '85858585-0000-0000-0000-000000000032',
  'doc_type', 'purchase', 'doc_id', current_setting('tst.vp')::bigint, 'owed', 30))$$, 'غير مسموح لك بتعديل فواتير المشتريات', 'المدير من غير الصلاحية');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path = 'rpc/change_purchase_total' and keys = '{paysupplier}'), 1::bigint, 'من قايمة «تصفية مشتريات»');
rollback;

-- الدفعة 86: «نسبة الخصم الممنوحة للعميل» على كارت العميل الآجل زي فارما فلاي (البيع الآجل بيتعمل بيها لوحده)
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.dc', ph.save_customer('{"name":"عميل خصم تجربة","phones":[],"credit_limit":500,"discount_pct":7.5}') ->> 'id', false);
select tst.eq((ph.customer_card(current_setting('tst.dc')::bigint) ->> 'discount_pct')::numeric, 7.50::numeric, 'الكارت: نسبة الخصم 7.5');
select tst.eq((select discount_pct from ph.v_customer_pick where id = current_setting('tst.dc')::bigint), 7.50::numeric, 'واختيار العميل في البيع شايفها');
select ph.save_customer(jsonb_build_object('id', current_setting('tst.dc')::bigint, 'name', 'عميل خصم تجربة', 'phones', '[]'::jsonb, 'credit_limit', 600));
select tst.eq((ph.customer_card(current_setting('tst.dc')::bigint) ->> 'discount_pct')::numeric, 7.50::numeric, 'حفظ من غير النسبة: النسبة زي ما هي');
select tst.fails($$select ph.save_customer(jsonb_build_object('id', current_setting('tst.dc')::bigint, 'name', 'عميل خصم تجربة', 'discount_pct', 101))$$, 'اكبر من 100', 'أكتر من 100% لأ');
select tst.fails($$select ph.save_customer(jsonb_build_object('id', current_setting('tst.dc')::bigint, 'name', 'عميل خصم تجربة', 'discount_pct', -1))$$, 'بالسالب', 'بالسالب لأ');
reset role;
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.save_customer(jsonb_build_object('id', current_setting('tst.dc')::bigint, 'name', 'عميل خصم تجربة', 'discount_pct', 20))$$,
                 'للمالك والمدير', 'الصيدلي مايغيّرش نسبة الخصم');
select tst.fails($$select ph.save_customer('{"name":"عميل خصم تاني","discount_pct":5}')$$, 'للمالك والمدير', 'ولا يعمل عميل جديد بخصم');
select tst.eq((ph.save_customer(jsonb_build_object('id', current_setting('tst.dc')::bigint, 'name', 'عميل خصم تجربة', 'area', 'منطقة تجربة', 'discount_pct', 7.5)) ->> 'name'),
              'عميل خصم تجربة', 'الصيدلي يعدّل باقي الكارت والنسبة زي ما هي');
select tst.eq((select concat_ws(' / ', area, discount_pct) from ph.customers where id = current_setting('tst.dc')::bigint), 'منطقة تجربة / 7.50', 'اتحفظ والنسبة زي ما هي');
reset role;
select tst.fails($$update ph.customers set discount_pct = 120 where id = current_setting('tst.dc')::bigint$$, 'check', 'الدفتر نفسه مايقبلش أكتر من 100');
rollback;

-- الدفعة 87: البيع بيكتب «Expiry logic error» و«Non registered ExpiryDate» في «قائمة المهام» زي فارما فلاي، ساعة ما البياع يكمّل
-- في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (722, 'DEMO EXP TAB', 1, 10, true);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- صلاحيتين عليهم رصيد: قريبة (+100 يوم) وبعيدة (+400 يوم)
select ph.save_purchase(jsonb_build_object('client_uuid', '87878787-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-EXP-A',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 722, 'packs', 3, 'expiry', current_date + 100),
                             jsonb_build_object('item_id', 722, 'packs', 2, 'expiry', current_date + 400))));
reset role;
select set_config('tst.near', (select id from ph.batches where item_id = 722 and expiry = current_date + 100)::text, false);
select set_config('tst.far', (select id from ph.batches where item_id = 722 and expiry = current_date + 400)::text, false);
select set_config('tst.other', (select min(id) from ph.batches where item_id = 500)::text, false);
select set_config('tst.tk', (select coalesce(max(id), 0) from ph.tasks)::text, false);
select tst.eq(jsonb_array_length(ph.pos_item('722') -> 'batches'), 2, 'الصنف عليه صلاحيتين في البيع');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.sale_expiry_task(jsonb_build_object('item_id', 722, 'kind', 'early', 'batch_id', current_setting('tst.far')::bigint)) ->> 'written',
              'true', 'البعيدة وفيه أقرب عليها رصيد: «Expiry logic error»');
select tst.eq(ph.sale_expiry_task(jsonb_build_object('item_id', 722, 'kind', 'early', 'batch_id', current_setting('tst.near')::bigint)) ->> 'written',
              'false', 'الأقرب: مفيش مهمة');
select tst.eq(ph.sale_expiry_task(jsonb_build_object('item_id', 722, 'kind', 'early', 'batch_id', current_setting('tst.other')::bigint)) ->> 'written',
              'false', 'تشغيلة صنف تاني: مفيش مهمة');
select tst.eq(ph.sale_expiry_task(jsonb_build_object('item_id', 722, 'kind', 'unreg', 'month', to_char(current_date + 700, 'YYYY-MM'))) ->> 'written',
              'true', 'شهر مالوش تشغيلة: «Non registered ExpiryDate»');
select tst.eq(ph.sale_expiry_task(jsonb_build_object('item_id', 722, 'kind', 'unreg', 'month', to_char(current_date + 100, 'YYYY-MM'))) ->> 'written',
              'false', 'شهر مسجل: مفيش مهمة');
select tst.fails($$select ph.sale_expiry_task('{"item_id": 722, "kind": "unreg", "month": "2028-13"}')$$, 'الصلاحية لازم تبقى زي', 'شهر غلط');
select tst.fails($$select ph.sale_expiry_task('{"item_id": 722, "kind": "other"}')$$, 'نوع المهمة غلط', 'نوع غلط');
select tst.fails($$select ph.sale_expiry_task('{"item_id": 999999, "kind": "early", "batch_id": 1}')$$, 'الصنف مش موجود', 'صنف مش موجود');
reset role;
select tst.eq((select string_agg(body || ':' || item_id, ' | ' order by id) from ph.tasks where id > current_setting('tst.tk')::bigint),
              'Expiry logic error for [DEMO EXP TAB]:722 | Non registered ExpiryDate for [DEMO EXP TAB]:722', 'قائمة المهام: المهمتين بس');
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/sale_expiry_task'), '{sales}', 'بصلاحية البيع');
set role anon;
select tst.fails($$select ph.sale_expiry_task('{"item_id": 722, "kind": "early"}')$$, 'permission denied', 'من برا البرنامج لأ');
reset role;
rollback;

-- الدفعة 88: «الخصم» على المرتجع زي فارما فلاي: اللي بيرجع للعميل الصافي، والسطور بقيمتها
-- في transaction بيترجع
begin;
select set_config('tst.cu', (select id from ph.customers where phone = '201000000009')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- مرتجع نقدي علبة × 30 بخصم 2.50: الدرج بيطلع منه 27.50
select set_config('tst.r1', ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000001', 'refund', 'cash', 'discount', 2.5,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1, 'units', 0, 'expiry', to_char(current_date + 100, 'YYYY-MM'))))) ->> 'return_id', false);
reset role;
select tst.eq((select total::text from ph.sale_returns where id = current_setting('tst.r1')::bigint), '27.50', 'إجمالي المرتجع بالصافي');
select tst.eq((select sum(value)::text from ph.sale_return_lines where return_id = current_setting('tst.r1')::bigint), '30.00', 'والسطر بقيمته قبل الخصم');
select tst.eq((select sum(amount)::text from ph.money_moves where doc_type = 'sale_return' and doc_id = current_setting('tst.r1')::bigint), '-27.50', 'الدرج: الصافي بس');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000001', 'discount', 2.5,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1)))) ->> 'repeat', 'true', 'نفس المرتجع اتبعت تاني');
-- مرتجع آجل بخصم: حساب العميل بالصافي
select set_config('tst.r2', ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000002', 'refund', 'credit',
  'customer_id', current_setting('tst.cu')::bigint, 'discount', '3',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1, 'units', 0, 'expiry', to_char(current_date + 100, 'YYYY-MM'))))) ->> 'return_id', false);
reset role;
select tst.eq((select sum(amount)::text from ph.party_ledger where doc_type = 'sale_return' and doc_id = current_setting('tst.r2')::bigint), '-27.00', 'حساب العميل: الصافي');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000003', 'discount', -1,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1))))$$, 'الخصم على المرتجع مايبقاش بالسالب', 'بالسالب لأ');
select tst.fails($$select ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000004', 'discount', 31,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1))))$$, 'الخصم أكبر من قيمة المرتجع', 'أكبر من المرتجع لأ');
select tst.fails($$select ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000005', 'discount', 'x',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1))))$$, 'الخصم أرقام بس', 'مش رقم لأ');
select tst.fails(format($$select ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000006', 'discount', 1,
  'sale_id', %s, 'lines', jsonb_build_array(jsonb_build_object('sale_line_id', 1, 'qty_units', 1))))$$,
  (select id from ph.sales where status = 'posted' order by id limit 1)), 'بياخد خصمها لوحده', 'المرتجع من فاتورة: من غير خصم مكتوب');
-- من غير خصم زي الأول
select tst.eq(ph.post_sale_return(jsonb_build_object('client_uuid', '88888888-0000-0000-0000-000000000007',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'packs', 1, 'units', 0, 'expiry', to_char(current_date + 100, 'YYYY-MM'))))) ->> 'total', '30.00', 'من غير خصم: زي ما كان');
reset role;
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات') and ok), 2::bigint, 'فحص الدفاتر سليم');
rollback;

-- الدفعة 89: أسماء حركات «تعديل فاتورة مشتريات» زي فارما فلاي في «تقرير حركة الأصناف» وكارت الصنف.
-- من غير transaction (الحفظ والتعديل لازم يبقوا في عمليتين زي الشاشة)، وفي آخر الملف عشان مايأثرش على اللي قبله
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (790, 'DEMO MOVE A', 1, 10, false), (791, 'DEMO MOVE B', 1, 10, false), (792, 'DEMO MOVE C', 1, 10, false), (793, 'DEMO MOVE D', 1, 10, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.mv', ph.save_purchase(jsonb_build_object('client_uuid', '89898989-0000-0000-0000-000000000001',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-MOVES', 'net_total', 50,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 790, 'packs', 3), jsonb_build_object('item_id', 791, 'packs', 2)))) ->> 'purchase_id', false);
select set_config('tst.mv2', ph.save_purchase(jsonb_build_object('client_uuid', '89898989-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-MOVES2', 'net_total', 10,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 793, 'packs', 1)))) ->> 'purchase_id', false);
reset role;
select set_config('tst.mv790', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.mv')::bigint and item_id = 790)::text, false);
-- قبل التعديل: «مشتريات» زي الأول
select tst.eq((select string_agg(coalesce(ph.move_edit_op(m.doc_type, m.doc_id, m.batch_id, m.at, m.qty_units), 'مشتريات'), ' | ' order by m.id)
               from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = current_setting('tst.mv')::bigint),
              'مشتريات | مشتريات', 'حركة الحفظ مش تعديل');
-- التعديل في عملية تانية: A بقى 5 علب، B اتمسح، C اتضاف
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.edit_purchase(jsonb_build_object('client_uuid', '89898989-0000-0000-0000-000000000003',
  'purchase_id', current_setting('tst.mv')::bigint, 'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-MOVES', 'net_total', 60,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.mv790')::bigint, 'item_id', 790, 'packs', 5, 'price', 10),
    jsonb_build_object('item_id', 792, 'packs', 1, 'price', 10)))) is not null;
select ph.delete_purchase(jsonb_build_object('client_uuid', '89898989-0000-0000-0000-000000000004', 'purchase_id', current_setting('tst.mv2')::bigint)) is not null;
reset role;
select tst.eq((select string_agg(i.name_en || ': ' || coalesce(ph.move_edit_op(m.doc_type, m.doc_id, m.batch_id, m.at, m.qty_units), 'مشتريات'), ' | ' order by m.id)
               from ph.stock_moves m join ph.items i on i.id = m.item_id where m.doc_type = 'purchase' and m.doc_id = current_setting('tst.mv')::bigint),
              'DEMO MOVE A: مشتريات | DEMO MOVE B: مشتريات | DEMO MOVE A: تعديل فاتورة مشتريات - تعديل الصنف | '
              'DEMO MOVE C: تعديل فاتورة مشتريات - اضافة صنف جديد | DEMO MOVE B: تعديل فاتورة مشتريات - حذف الصنف',
              'كل حركة تعديل باسمها زي فارما فلاي');
select tst.eq((select string_agg(coalesce(ph.move_edit_op(m.doc_type, m.doc_id, m.batch_id, m.at, m.qty_units), 'مشتريات'), ' | ' order by m.id)
               from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = current_setting('tst.mv2')::bigint),
              'مشتريات | تعديل فاتورة مشتريات - حذف الصنف', 'حذف الفاتورة كلها: «حذف الصنف» لكل سطر');
select tst.eq(ph.move_edit_op('sale', 1, 1, now(), -1), null, 'البيع مالوش اسم تعديل');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- التقرير والكارت بالأسامي الجديدة (النوع «حركة المشتريات» زي ما هو)
select tst.eq((select string_agg(x ->> 'op', ' | ' order by x ->> 'op')
               from jsonb_array_elements(ph.report_moves(jsonb_build_object('from', ph.business_day() - 2, 'to', ph.business_day() + 1,
                                                                            'kinds', jsonb_build_array('purchases'), 'item_id', 791)) -> 'rows') x),
              'تعديل فاتورة مشتريات - حذف الصنف | مشتريات', 'التقرير: «حذف الصنف» في حركة المشتريات');
select tst.eq((select string_agg(x ->> 'op', ' | ' order by x ->> 'op') from jsonb_array_elements(ph.item_moves(790)) x),
              'تعديل فاتورة مشتريات - تعديل الصنف | مشتريات', 'كارت الصنف: «تعديل الصنف»');
select tst.eq((select string_agg(x ->> 'op', ' | ') from jsonb_array_elements(ph.item_moves(792)) x),
              'تعديل فاتورة مشتريات - اضافة صنف جديد', 'كارت الصنف: «اضافة صنف جديد»');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
reset role;
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات') and ok), 2::bigint, 'فحص الدفاتر سليم');

-- الدفعة 91: «ارباح الفاتورة» من شاشة البيع: تكلفة الوحدة بقانون التكلفة (آخر شرا) وبالمتوسط، لمين بيشوف التكاليف بس
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (794, 'DEMO PROFIT 2S', 2, 20, false), (795, 'DEMO PROFIT NONE', 1, 9, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- شرا أول: 4 علب × 20 بخصم 25% = 60 (العلبة 15، الجزء 7.50)؛ وبعده 2 علبة بخصم 50% = 20 (العلبة 10، الجزء 5)
select ph.save_purchase(jsonb_build_object('client_uuid', '91919191-0000-0000-0000-000000000001',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-PROFIT1', 'net_total', 60,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 794, 'packs', 4, 'disc', 25)))) is not null;
select ph.save_purchase(jsonb_build_object('client_uuid', '91919191-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-PROFIT2', 'net_total', 20,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 794, 'packs', 2, 'disc', 50)))) is not null;
select set_config('tst.bc', ph.bill_costs('{"items": [794, 795, 794, 999999]}')::text, false);
select tst.eq((select string_agg(x ->> 'item_id', ',') from jsonb_array_elements(current_setting('tst.bc')::jsonb) x), '794,795', 'صنف مرة واحدة، والكود اللي مش موجود مالوش سطر');
select tst.eq((current_setting('tst.bc')::jsonb -> 0 ->> 'law')::numeric, 5.0000, 'القانون: آخر شرا (الجزء 5)');
select tst.eq((current_setting('tst.bc')::jsonb -> 0 ->> 'avg')::numeric, 6.6667, 'المتوسط: 80 ÷ 12 جزء');
select tst.eq(current_setting('tst.bc')::jsonb -> 1 ->> 'law', null, 'صنف مالوش شرا: من غير تكلفة');
select tst.fails($$select ph.bill_costs('{"items": "794"}')$$, 'أصناف الفاتورة مش مبعوتة', 'لازم قايمة');
select tst.fails($$select ph.bill_costs('{"items": ["x"]}')$$, 'كود الصنف أرقام بس', 'الكود أرقام');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.bill_costs('{"items": [794]}') -> 0 ->> 'law')::numeric, 5.0000, 'الصيدلي بيشوفها');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.bill_costs('{"items": [794]}'), null, 'الكاشير لأ');
reset role;
rollback;

-- الدفعة 93: عروض الصنف من كارته (فارما فلاي تاب «أخرى» و«عروض خصم سعر»): القايمة، و«متأكد من حذف هذا العرض؟»
--   عرض الصنف لوحده بيقف، وعرض فيه أصناف تانية الصنف بس بيخرج منه. للمالك والمدير بس
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry)
values (796, 'DEMO OFFER ONE', 1, 30, false), (797, 'DEMO OFFER TWO A', 1, 12, false), (798, 'DEMO OFFER TWO B', 1, 8, false);
create temp table io_t as
  select to_char(now() at time zone 'Africa/Cairo' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI') as f,
         to_char(now() at time zone 'Africa/Cairo' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI') as t;
grant select on io_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select (ph.save_offer(jsonb_build_object('name', 'خصم سعر: DEMO OFFER ONE', 'pct', 10, 'from', (select f from io_t), 'to', (select t from io_t),
  'items', '[796]'::jsonb)) ->> 'id')::bigint as io1 \gset
select (ph.save_offer(jsonb_build_object('name', 'عرض صنفين', 'pct', 5, 'from', (select f from io_t), 'to', (select t from io_t),
  'items', '[797, 798]'::jsonb)) ->> 'id')::bigint as io2 \gset
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'pct', x ->> 'state', x ->> 'items', coalesce(x ->> 'user', '') <> '')
               from jsonb_array_elements(ph.item_offers(796)) x), 'خصم سعر: DEMO OFFER ONE / 10.00 / running / 1 / t',
              'كارت الصنف: عرضه بالنسبة والحالة وعدد الأصناف و«المستخدم»');
select tst.eq((select string_agg(x ->> 'items', ',') from jsonb_array_elements(ph.item_offers(797)) x), '2', 'العرض اللي فيه صنفين');
select tst.eq(jsonb_array_length(ph.item_offers(500)), 0, 'صنف مالوش عروض: قايمة فاضية');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.item_offers(796)$$, 'مش مسموح', 'الصيدلي مايشوفش عروض الصنف');
select tst.fails(format($$select ph.item_offer_drop('{"offer_id": %s, "item_id": 796}')$$, :io1), 'مش مسموح', 'ولا يحذفها');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format($$select ph.item_offer_drop('{"offer_id": %s, "item_id": 796}')$$, :io2), 'مش في العرض', 'صنف مش في العرض');
select tst.fails($$select ph.item_offer_drop('{"offer_id": 999999999, "item_id": 796}')$$, 'مش موجود', 'عرض مش موجود');
-- عرض فيه صنفين: الصنف بس بيخرج، والتاني شغال
select tst.eq(ph.item_offer_drop(jsonb_build_object('offer_id', :io2, 'item_id', 797)) ->> 'stopped', 'false', 'الصنف خرج من العرض');
select tst.eq(jsonb_array_length(ph.item_offers(797)), 0, 'ومابقاش في كارته');
select tst.eq((select concat_ws(' / ', o ->> 'state', o #>> '{items,0,item_id}', jsonb_array_length(o -> 'items')) from ph.offer_get(:io2) o), 'running / 798 / 1',
              'العرض لسه شغال على الصنف التاني');
-- عرض الصنف لوحده: بيقف
select tst.eq(ph.item_offer_drop(jsonb_build_object('offer_id', :io1, 'item_id', 796)) ->> 'stopped', 'true', 'عرض الصنف لوحده اتوقف');
select tst.eq((select string_agg(x ->> 'state', ',') from jsonb_array_elements(ph.item_offers(796)) x), 'stopped', 'وفي كارته «اتوقف»');
select tst.fails(format($$select ph.item_offer_drop('{"offer_id": %s, "item_id": 796}')$$, :io1), 'اتوقف قبل كده', 'مايتحذفش مرتين');
reset role;
select tst.eq(concat_ws(' / ', ph.offer_pct(796, now()), ph.offer_pct(797, now()), ph.offer_pct(798, now())), '0 / 0 / 5.00',
              'البيع: مفيش خصم على الاتنين اللي اتشالوا، والتالت بخصمه');
rollback;
-- الدفعة 94: «تصميم لواصق» (ملفات) زي فارما فلاي: لاصق جديد برسايل فارما فلاي، العناصر بأنواعها (والرسالة الثابتة)، تعديل البيانات،
--   «افتراضى»، والحذف (الافتراضى مايتمسحش). للمالك والمشرف بس
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.save_label_design('{"name": " ", "page_w": 4, "page_h": 3, "label_w": 3, "label_h": 2, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'لم تدخل اسم مناسب', 'لاصق من غير اسم');
select tst.fails($$select ph.save_label_design('{"name": "ZEBRA2", "page_w": 4, "page_h": 3, "label_w": 3, "label_h": 2, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'تم استخدام هذا الاسم من قبل', 'اسم موجود (من غير فرق الحروف الكبيرة)');
select tst.fails($$select ph.save_label_design('{"name": "لاصق تجربة", "page_w": 4, "page_h": 3, "label_w": 5, "label_h": 2, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'عرض اللاصق اكبر من عرض الصفحة', 'اللاصق أعرض من الصفحة');
select tst.fails($$select ph.save_label_design('{"name": "لاصق تجربة", "page_w": 4, "page_h": 3, "label_w": 3, "label_h": 4, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'طول اللاصق اكبر من طول الصفحة', 'اللاصق أطول من الصفحة');
select tst.fails($$select ph.save_label_design('{"name": "لاصق تجربة", "page_w": "x", "page_h": 3, "label_w": 3, "label_h": 2, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'يجب ادخال قيمة رقمية فى هذا المجال', 'رقم غلط');
select tst.fails($$select ph.save_label_design('{"name": "لاصق تجربة", "page_w": 4, "page_h": 3, "label_w": 3, "label_h": 2, "cols": 7, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'عدد الأعمدة من 1 لـ 6', 'أعمدة كتير');
select (ph.save_label_design('{"name": "لاصق تجربة", "page_w": 4.1, "page_h": 2.8, "label_w": 3.8, "label_h": 2.5, "cols": 1, "rows": 1, "left_margin": 0.2, "top_margin": 0, "h_gap": 0, "v_gap": 0}') ->> 'id')::int as ld1 \gset
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'default', x ->> 'label_w', x ->> 'label_h', jsonb_array_length(x -> 'elements'))
               from jsonb_array_elements(ph.labels_data() -> 'designs') x where (x ->> 'id')::int = :ld1), 'لاصق تجربة / false / 3.80 / 2.50 / 0',
              'لاصق جديد فاضي، مش الافتراضى');
-- العناصر
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 7, "x": 0, "y": 0, "size": 6, "angle": 0}]'::jsonb))$$, :ld1),
                 'يجب ادخال قيمة فى عينة البيانات', 'رسالة ثابتة من غير كلام');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 0, "x": 0, "y": 0, "size": 6, "angle": 0}, {"type": 0, "x": 0, "y": 1, "size": 6, "angle": 0}]'::jsonb))$$, :ld1),
                 'موجود في اللاصق قبل كده', 'نفس النوع مرتين');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 0, "x": 5, "y": 0, "size": 6, "angle": 0}]'::jsonb))$$, :ld1),
                 'بره اللاصق', 'مكان بره اللاصق');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 12, "x": 0, "y": 0, "size": 6, "angle": 0}]'::jsonb))$$, :ld1),
                 'نوع العنصر مش معروف', 'نوع مش معروف');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 0, "x": 0, "y": 0, "size": 6, "angle": 0, "align": 4}]'::jsonb))$$, :ld1),
                 'لليسار أو للوسط أو لليمين', 'محاذاة غلط');
select tst.eq(jsonb_array_length((select x -> 'elements' from jsonb_array_elements(ph.save_label_design(jsonb_build_object('id', :ld1, 'elements',
                '[{"type": 0, "x": 0, "y": 1.8, "size": 7, "bold": true, "align": 1, "angle": 0}, {"type": 8, "x": 3.6, "y": 0.2, "size": 5, "align": 2, "angle": 0, "example": "رسالة تجربة"}]'::jsonb)) -> 'designs') x
              where (x ->> 'id')::int = :ld1)), 2, 'العنصرين اتحفظوا');
select tst.eq((select concat_ws(' / ', e ->> 'type', e ->> 'align', e ->> 'example', e ->> 'bold') from jsonb_array_elements(ph.labels_data() -> 'designs') x, jsonb_array_elements(x -> 'elements') e
               where (x ->> 'id')::int = :ld1 and e ->> 'type' = '8'), '8 / 2 / رسالة تجربة / false', 'الرسالة الثابتة بكلامها ولليمين');
-- تعديل بيانات اللاصق: العناصر بتفضل
select tst.eq((ph.save_label_design(jsonb_build_object('id', :ld1, 'name', 'لاصق تجربة 2', 'page_w', 4.1, 'page_h', 2.8, 'label_w', 3.8, 'label_h', 2.4, 'cols', 1, 'rows', 1,
                 'left_margin', 0.2, 'top_margin', 0, 'h_gap', 0, 'v_gap', 0)) ->> 'id')::int, :ld1, 'تعديل بيانات اللاصق');
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'label_h', jsonb_array_length(x -> 'elements')) from jsonb_array_elements(ph.labels_data() -> 'designs') x where (x ->> 'id')::int = :ld1),
              'لاصق تجربة 2 / 2.40 / 2', 'الاسم والطول اتغيروا والعناصر زي ما هي');
select tst.eq(jsonb_array_length((select x -> 'elements' from jsonb_array_elements(ph.save_label_design(jsonb_build_object('id', :ld1, 'elements',
                '[{"type": 18, "x": 0, "y": 0, "size": 6, "angle": 0}, {"type": 19, "x": 0, "y": 0.5, "size": 6, "angle": 0}, {"type": 20, "x": 0, "y": 1, "size": 6, "angle": 0}, {"type": 21, "x": 0, "y": 1.5, "size": 6, "angle": 0}, {"type": 22, "x": 0, "y": 2, "size": 6, "angle": 0}, {"type": 23, "x": 1, "y": 0, "size": 6, "angle": 0}]'::jsonb)) -> 'designs') x
              where (x ->> 'id')::int = :ld1)), 6, 'رقم الباركود وسعر القطعة والملاحظات والتصنيف والضمان ورقم الفاتورة');
-- «افتراضى» والحذف
select tst.eq((select string_agg(x ->> 'name', ',') from jsonb_array_elements(ph.label_design_default(:ld1) -> 'designs') x where (x ->> 'default')::boolean), 'لاصق تجربة 2',
              'بقى الافتراضى (واحد بس)');
select tst.fails(format($$select ph.delete_label_design(%s)$$, :ld1), 'انت تقوم بمسح اللاصق الافتراضى', 'الافتراضى مايتمسحش');
select tst.eq((select string_agg(x ->> 'name', ',') from jsonb_array_elements(ph.label_design_default((select (x ->> 'id')::int from jsonb_array_elements(ph.labels_data() -> 'designs') x
                where x ->> 'name' = 'zebra2')) -> 'designs') x where (x ->> 'default')::boolean), 'zebra2', 'الافتراضى رجع zebra2');
select tst.eq(jsonb_array_length(ph.delete_label_design(:ld1) -> 'designs'), 4, 'اتمسح ورجعوا الأربعة');
select tst.fails($$select ph.delete_label_design(999999)$$, 'مش موجود', 'لاصق مش موجود');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.label_design_default(1)$$, 'مش مسموح', 'الصيدلي مايغيرش الافتراضى');
select tst.fails($$select ph.save_label_design('{"name": "لاصق صيدلي"}')$$, 'مش مسموح', 'ولا يعمل لاصق');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/save_label_design', 'rpc/label_design_default', 'rpc/delete_label_design') and keys = '{labeldesign,chequedesign}'), 3::bigint,
              'من بند «تصميم لواصق»');
rollback;

-- الدفعة 95: «انهاء الفترة المالية» زي فارما فلاي: الفترة الشغالة بتتقفل بأرقام «حساب المكسب والخسارة» وفترة جديدة بتبدأ بمخزون آخرها،
--   ومفيش فترات = أول فترة من أول عملية. للمالك والمشرف بس
begin;
delete from ph.fiscal_periods;
insert into ph.fiscal_periods (start_at, starting_stock) values (date_trunc('minute', now()) - interval '2 days', 100);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.ep', ph.end_fiscal_period()::text, false);
select tst.eq(current_setting('tst.ep')::jsonb #>> '{closed,to}', (select current_setting('tst.ep')::jsonb ->> 'open_since'), 'الفترة اتقفلت دلوقتي والجديدة بدأت في نفس الدقيقة');
select tst.eq((current_setting('tst.ep')::jsonb #>> '{closed,starting_stock}')::numeric, 100.00, 'مخزون أول الفترة زي ما كان');
select tst.eq((select count(*) from jsonb_each(current_setting('tst.ep')::jsonb -> 'closed') e where e.value = 'null'::jsonb), 0::bigint,
              'كل أرقام الفترة اتحسبت (المبيعات والمشتريات والمصروفات والمقبوضات والمخزون والدخل)');
select tst.eq((select concat_ws(' / ', x ->> 'no', x ->> 'open', x ->> 'to') from jsonb_array_elements(ph.fiscal_periods_list()) with ordinality a(x, n) where n = 1),
              '2 / true', 'الفترة الجديدة فوق وشغالة');
select tst.eq((ph.fiscal_periods_list() -> 0 ->> 'starting_stock')::numeric, (ph.fiscal_periods_list() -> 1 ->> 'ending_stock')::numeric,
              'الجديدة بتبدأ بمخزون آخر اللي قبلها');
select tst.eq((ph.fiscal_periods_list() -> 1 ->> 'days')::int, 2, 'الفترة اللي اتقفلت: يومين');
select tst.eq((select count(*) from ph.refresh_requests q where q.kind = 'backup' and q.done_at is null) >= 1, true, 'وطلبت نسخة احتياطية كاملة زي فارما فلاي');
select tst.fails($$select ph.end_fiscal_period()$$, 'لسه بادئة دلوقتي', 'مايتقفلش مرتين في نفس الدقيقة');
select tst.eq((ph.fiscal_period_now() ->> 'time'), to_char(date_trunc('minute', now()) at time zone 'Africa/Cairo', 'HH24:MI'), '«حساب المكسب والخسارة» بيفتح من الفترة الجديدة');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.end_fiscal_period()$$, 'مش مسموح', 'الصيدلي مايقفلش الفترة');
select tst.fails($$select ph.fiscal_periods_list()$$, 'مش مسموح', 'ولا يشوف الفترات');
-- مفيش فترات خالص: أول فترة من أول عملية في الدفتر
reset role;
delete from ph.fiscal_periods;
-- (لو أول عملية في الدفتر في نفس الدقيقة دي، الفترة مايتقفلش: الاختبار ده بيتخطى)
select coalesce(to_char(x.t at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'), 'none') as ep_first
from (select nullif(date_trunc('minute', least((select min(s.at) from ph.sales s where s.status = 'posted'),
        (select min(i.posted_at) from ph.purchase_invoices i where i.status = 'posted'))), date_trunc('minute', now())) as t) x \gset
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(case when :'ep_first' = 'none' then 'none' else ph.end_fiscal_period() #>> '{closed,from}' end, :'ep_first', 'مفيش فترات: أول فترة من أول عملية');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/fiscal_periods_list', 'rpc/end_fiscal_period') and keys = '{endperiod}'), 2::bigint, 'من بند «انهاء الفترة المالية»');
rollback;

-- الدفعة 96: «ادوات ادارية للصيانة» زي فارما فلاي: تحديث بيانات البرنامج (ANALYZE)، وأرقام الموبايلات القديمة للنظام الجديد (2011)، للمالك بس
select tst.eq(concat_ws(' ', ph.mobile_2011('0123456789'), ph.mobile_2011('0101234567'), ph.mobile_2011('0161234567'), ph.mobile_2011('0191234567')),
              '01223456789 01001234567 01061234567 01091234567', 'موبايلات قديمة: 012←0122، 010←0100، 016←0106، 019←0109');
select tst.eq(concat_ws(' ', ph.mobile_2011('0171234567'), ph.mobile_2011('0181234567'), ph.mobile_2011('0111234567'), ph.mobile_2011('0141234567')),
              '01271234567 01281234567 01111234567 01141234567', 'و017←0127، 018←0128، 011←0111، 014←0114');
select tst.eq(concat_ws(' ', ph.mobile_2011('20181234567'), ph.mobile_2011('+20111234567'), ph.mobile_2011('012-345 6789')),
              '201281234567 201111234567 01223456789', 'الدولي (20) والمسافات والشَرط');
select tst.eq(concat_ws('|', ph.mobile_2011('01001234567'), ph.mobile_2011('0151234567'), ph.mobile_2011('0223456789'), ph.mobile_2011(null)), '',
              'الجديد والأرضي و015 مايتغيروش');
begin;
insert into ph.customers (name, phone) values ('عميل رقم قديم تجربة', '20109876543'), ('عميل رقمه اتاخد تجربة', '20123456789'),
                                              ('عميل رقم جديد تجربة', '201223456789');
insert into ph.phone_people (no, name) values (99001, 'دليل تجربة') returning id as pp_id \gset
insert into ph.phone_numbers (person_id, tel) values (:pp_id, '019 111 2233');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.am', ph.admin_mobiles(false)::text, false);
select tst.eq((select string_agg(concat_ws(' ', e ->> 'kind', e ->> 'old', e ->> 'new', e ->> 'taken'), ' / ' order by e ->> 'old')
                 from jsonb_array_elements(current_setting('tst.am')::jsonb -> 'list') e where e ->> 'who' like '%تجربة%'),
              'دليل التليفونات 019 111 2233 01091112233 false / عميل 20109876543 201009876543 false / عميل 20123456789 201223456789 true',
              'بيوري القديم وجديده، والرقم اللي الجديد بتاعه لعميل تاني بيتعلم');
select tst.eq((select count(*) from ph.customers where phone = '20109876543'), 1::bigint, 'العرض مابيغيرش حاجة');
select set_config('tst.am', ph.admin_mobiles(true)::text, false);
select tst.eq((select string_agg(phone, ' ' order by phone) from ph.customers where name like 'عميل % تجربة'),
              '201009876543 201223456789 20123456789', 'التعديل: القديم بقى جديد، واللي رقمه الجديد متاخد فضل زي ما هو');
select tst.eq((select tel from ph.phone_numbers where person_id = :pp_id), '01091112233', 'ودليل التليفونات اتعدل');
select tst.eq((ph.admin_mobiles(false) -> 'list') @> '[{"old": "20109876543"}]'::jsonb, false, 'مرة تانية: مفيش القديم ده');
select tst.eq((ph.admin_refresh_stats() ->> 'tables')::int > 50, true, 'تحديث بيانات البرنامج: كل جداول الدفتر');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.admin_mobiles(false)$$, 'مش مسموح', 'الصيدلي مايشوفهاش');
select tst.fails($$select ph.admin_refresh_stats()$$, 'مش مسموح', 'ولا يحدث البيانات');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/admin_mobiles', 'rpc/admin_refresh_stats') and keys = '{admintools}'), 2::bigint, 'من بند «ادوات ادارية للصيانة»');
rollback;

-- الدفعة 97: «ادخال اصناف من ملف اكسل» زي فارما فلاي: معاينة من غير ما يكتب، والموجود (باركود أو اسم وسعر) مابيتكررش، للمالك بس
begin;
insert into ph.items (id, name_en, public_price) values (970001, 'IMPORT TEST OLD 10 TAB', 30);
insert into ph.item_barcodes (barcode, item_id) values ('6229970000017', 970001);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.rows', '[
  {"name": "IMPORT TEST NEW  20 TAB", "price": "12.5", "barcode": "6229970000024", "parts": "2", "company": "شركة تجربة استيراد", "name_ar": "صنف تجربة جديد"},
  {"name": "import test old 10 tab", "price": "30"},
  {"name": "WHATEVER", "barcode": "6229970000017"},
  {"name": "X"},
  {"name": "IMPORT TEST BAD PRICE", "price": "-1"},
  {"name": "IMPORT TEST NEW 20 TAB", "price": "12.50"},
  {"name": "IMPORT TEST CODE", "code": "970001"},
  {"name": "IMPORT TEST CODE FREE", "code": "970002", "price": "abc"}]', false);
select set_config('tst.im', ph.import_items(jsonb_build_object('dry', true, 'rows', current_setting('tst.rows')::jsonb))::text, false);
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'added', x ->> 'existing', x ->> 'bad') from (select current_setting('tst.im')::jsonb as x) a),
              '8 / 1 / 3 / 4', 'المعاينة: 8 سطور، 1 جديد، 3 موجودين، 4 فيهم مشكلة');
select tst.eq((select string_agg(concat_ws(' ', e ->> 'n', e ->> 'status', e ->> 'note', e ->> 'dup_of'), ' | ' order by (e ->> 'n')::int)
                 from jsonb_array_elements(current_setting('tst.im')::jsonb -> 'rows') e),
              '1 new | 2 exists موجود (كود 970001) | 3 exists موجود (كود 970001) | 4 bad اسم الصنف ناقص | 5 bad سعر البيع لازم يبقى أكبر من صفر | ' ||
              '6 exists مكرر في الملف 1 | 7 bad الكود 970001 لصنف تاني | 8 bad رقم مش مظبوط في السعر أو الأجزاء أو الكود',
              'كل سطر بحالته: الموجود بالاسم والسعر أو بالباركود، والمكرر في الملف، والكود المتاخد');
select tst.eq((select count(*) from ph.items where name_en = 'IMPORT TEST NEW 20 TAB') + (select count(*) from ph.manufacturers where name = 'شركة تجربة استيراد'),
              0::bigint, 'المعاينة مابتكتبش حاجة (ولا الشركة)');
select set_config('tst.im', ph.import_items(jsonb_build_object('dry', false, 'rows', current_setting('tst.rows')::jsonb))::text, false);
select tst.eq((current_setting('tst.im')::jsonb ->> 'added')::int, 1, 'الإدخال: صنف واحد');
select tst.eq((select concat_ws(' / ', i.name_en, i.name_ar, i.public_price, i.pack_parts, m.name, b.barcode) from ph.items i
                 left join ph.manufacturers m on m.id = i.manufacturer_id left join ph.item_barcodes b on b.item_id = i.id
                where i.name_en like 'IMPORT TEST NEW%'),
              'IMPORT TEST NEW 20 TAB / صنف تجربة جديد / 12.50 / 2 / شركة تجربة استيراد / 6229970000024', 'بالاسم (المسافات الزيادة اتشالت) والسعر والأجزاء والشركة والباركود');
select tst.eq((ph.import_items(jsonb_build_object('dry', true, 'rows', current_setting('tst.rows')::jsonb)) ->> 'added')::int, 0, 'مرة تانية: مفيش جديد');
select tst.fails($$select ph.import_items('{"dry": true, "rows": []}')$$, 'مفيش أصناف', 'ملف فاضي');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.import_items('{"dry": true, "rows": [{"name": "IMPORT TEST"}]}')$$, 'مش مسموح', 'الصيدلي مايدخلش أصناف من ملف');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path = 'rpc/import_items' and keys = '{admintools}'), 1::bigint, 'من «ادوات ادارية للصيانة»');
rollback;

-- الدفعة 98: «استرجاع نسخة احتياطية» زي فارما فلاي: النسخ اللي اتعملت (آخر كام نسخة)، وطلب للجهاز باسم الملف، للمالك بس
begin;
delete from ph.refresh_requests where kind in ('backup', 'restore');
update ph.settings set backup_keep = 2 where id = 1;
insert into ph.refresh_requests (kind, done_at, result) values
  ('backup', '2026-12-01 10:00+02', 'تم: Agza_2026-12-01_1000.dump (1.2 ميجا) في D:\AgzaBackups'),
  ('backup', '2026-12-02 10:00+02', 'فشل: pg_dump وقف'),
  ('backup', '2026-12-03 10:00+02', 'تم: Agza_2026-12-03_1000.dump (1,4 ميجا) في D:\AgzaBackups، E:\Copy؛ ماتعملتش في: F:\X: مش موجود'),
  ('backup', '2026-12-04 10:00+02', 'تم: Agza_2026-12-04_1000.dump (1.5 ميجا) في D:\AgzaBackups');
-- الدفعة 121: الاسترجاع بكلمة سر المالك («ادخل كلمة السر الخاصة بهذه العملية»)
update auth.users set password_hash = extensions.crypt('owner-pass-7', extensions.gen_salt('bf', 4)) where id = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(' ', e ->> 'file', e ->> 'mb', e ->> 'dirs'), ' | ' order by e ->> 'file' desc)
                 from jsonb_array_elements(ph.restore_info() -> 'files') e),
              'Agza_2026-12-04_1000.dump 1.5 D:\AgzaBackups | Agza_2026-12-03_1000.dump 1.4 D:\AgzaBackups، E:\Copy',
              'النسخ اللي نجحت بس، الأحدث الأول، وآخر «كام نسخة» اللي بتفضل في الأماكن');
select tst.eq(ph.restore_info() -> 'pending', 'null'::jsonb, 'مفيش استرجاع مستني');
select tst.fails($$select ph.request_restore('..\x.dump')$$, 'اختار نسخة من القايمة', 'اسم ملف غريب');
select tst.fails($$select ph.request_restore('Agza_2026-12-04_1000.dump')$$, 'ادخل كلمة السر الخاصة بهذه العملية', 'من غير كلمة السر');
select tst.fails($$select ph.request_restore('Agza_2026-12-04_1000.dump', 'wrong-pass-1')$$, 'كلمة السر المدخلة خطأ، حاول مرة اخرى', 'كلمة سر غلط');
select tst.eq((select count(*) from ph.refresh_requests where kind = 'restore'), 0::bigint, 'ومفيش طلب اتسجل');
select tst.fails($$select ph.request_restore('Agza_2026-12-09_1000.dump', 'owner-pass-7')$$, 'لم يتم العثور على ملف النسخة', 'نسخة أجزا ماعملهاش');
select tst.eq(ph.request_restore('Agza_2026-12-04_1000.dump', 'owner-pass-7') ->> 'file', 'Agza_2026-12-04_1000.dump', 'الطلب اتسجل');
select tst.eq((select concat_ws(' ', kind, arg, done_at is null) from ph.refresh_requests where kind = 'restore'), 'restore Agza_2026-12-04_1000.dump t',
              'طلب للجهاز باسم الملف (watch-books.ps1 بيشغّل restore-books.ps1)');
select tst.eq(ph.restore_info() -> 'pending' ->> 'file', 'Agza_2026-12-04_1000.dump', 'وبيبان مستني');
select tst.fails($$select ph.request_restore('Agza_2026-12-03_1000.dump', 'owner-pass-7')$$, 'فيه استرجاع مستني', 'استرجاع واحد في المرة');
select tst.fails($$select ph.request_refresh('restore')$$, 'نوع تحديث مش معروف', 'مش من زرار التحديث');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.restore_info()$$, 'مش مسموح', 'الصيدلي مايشوفهاش');
select tst.fails($$select ph.request_restore('Agza_2026-12-03_1000.dump', 'owner-pass-7')$$, 'مش مسموح', 'ولا يرجّع نسخة (حتى بكلمة سر المالك)');
reset role;
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/restore_info', 'rpc/request_restore') and keys = '{backup}'), 2::bigint, 'من بند «عمل نسخة احتياطية»');
rollback;
-- الدفعة 99: «خيارات النسخ الاحتياطية» زي فارما فلاي: «نسخة عند الخروج» (أي مستخدم) و«نسخة احتياطية بعد ___ دقيقة من لا - عمل»
begin;
delete from ph.refresh_requests where kind = 'backup';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(concat_ws(' ', ph.settings_get() ->> 'backup_on_exit', ph.settings_get() ->> 'backup_idle_minutes'), 'false 0', 'الاتنين مقفولين في الأول');
select tst.eq(ph.exit_backup() ->> 'asked', 'false', 'الخروج من غير الخيار: مفيش نسخة');
select tst.eq((select concat_ws(' ', s ->> 'backup_on_exit', s ->> 'backup_idle_minutes')
                 from (select ph.save_settings(ph.settings_get() || '{"backup_on_exit": true, "backup_idle_minutes": "30"}') as s) x),
              'true 30', 'بيتحفظوا من «اعدادات فلاى»');
select tst.eq((ph.save_settings(ph.settings_get() || '{"backup_idle_minutes": "9999"}') ->> 'backup_idle_minutes')::int, 600, 'الدقايق لحد 600');
select tst.eq((ph.save_settings(ph.settings_get() - 'backup_on_exit' - 'backup_idle_minutes') ->> 'backup_on_exit')::boolean, true, 'حفظ من غيرهم مابيغيرهمش');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.exit_backup() ->> 'asked', 'true', 'الخروج (حتى الصيدلي) بيطلب نسخة');
select tst.eq(ph.exit_backup() ->> 'repeat', 'true', 'خروج تاني والنسخة لسه مستنية: نفس الطلب');
reset role;
select tst.eq((select count(*) from ph.refresh_requests where kind = 'backup' and done_at is null), 1::bigint, 'طلب واحد للجهاز');
update ph.refresh_requests set done_at = now(), result = 'تم: Agza_2026-12-10_1200.dump (1.5 ميجا) في D:\AgzaBackups' where kind = 'backup';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.exit_backup() ->> 'recent', 'true', 'نسخة خلصت من شوية: مفيش نسخة تانية');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"backup_on_exit": false}')$$, 'مش مسموح', 'الإعدادات للمالك بس');
reset role;
rollback;
-- الدفعة 100: تاب «مكونات» في كارت الصنف بيتعدّل زي فارما فلاي: «اضافة» / «حذف» / «تحميل المكونات من صنف آخر» = القايمة كلها مرة واحدة
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (9100, 'DEMO BUNDLE', 1, 60), (9101, 'DEMO BOX TEN', 10, 50), (9102, 'DEMO LOOSE', 1, 5);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 9101, "qty_units": 20}, {"item_id": 9102, "qty_units": "1.5"}]}') -> 0 ->> 'name',
              'DEMO BOX TEN', 'الصيدلي بيحط المكونات، وبترجع بأسمائها');
select tst.eq((select string_agg(item_id || '=' || qty_units, ' ' order by item_id) from ph.item_contents where master_item_id = 9100), '9101=20.00000000 9102=1.50000000',
              'اتسجلت بالوحدات (العبوات × الأجزاء + الأجزاء)');
select tst.eq(jsonb_array_length(ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 9101, "qty_units": 10}]}')), 1, 'القايمة كلها بتتبدّل: «حذف» مكوّن');
select tst.fails($$select ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 9100, "qty_units": 1}]}')$$, 'مايبقاش مكوّن لنفسه', 'الصنف مش مكوّن لنفسه');
select tst.fails($$select ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 9101, "qty_units": 1}, {"item_id": 9101, "qty_units": 2}]}')$$, 'فيه مكوّن متكرر', 'المكوّن مرة واحدة');
select tst.fails($$select ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 9102, "qty_units": 0}]}')$$, 'كمية «DEMO LOOSE» مش مظبوطة', 'الكمية أكبر من صفر');
select tst.fails($$select ph.item_contents_set('{"item_id": 9100, "lines": [{"item_id": 99999999, "qty_units": 1}]}')$$, 'المكوّن رقم 1 مش موجود', 'المكوّن من الأصناف');
select tst.fails($$select ph.item_contents_set('{"item_id": 9101, "lines": [{"item_id": 9102, "qty_units": 1}]}')$$, 'مكوّن في «DEMO BUNDLE»', 'المكوّن مايبقاش له مكونات');
select tst.fails($$select ph.item_contents_set('{"item_id": 9102, "lines": [{"item_id": 9100, "qty_units": 1}]}')$$, '«DEMO BUNDLE» صنف له مكونات', 'والصنف اللي بمكونات مايبقاش مكوّن');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.item_contents_set('{"item_id": 9100, "lines": []}')$$, 'مش مسموح', 'الكاشير مايعدّلش الأصناف');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.item_contents_set(jsonb_build_object('item_id', (select s.item_id from ph.v_stock s group by s.item_id having sum(s.qty_units) <> 0 order by 1 limit 1),
                                                                   'lines', '[{"item_id": 9102, "qty_units": 1}]'::jsonb))$$,
                 'الصنف ده عليه رصيد', 'الصنف اللي عليه رصيد مايبقاش له مكونات (زي اسم المربع: «ليس له رصيد»)');
select tst.eq(ph.item_contents_set('{"item_id": 9100, "lines": []}'), '[]'::jsonb, 'القايمة فاضية = رجع صنف عادي');
reset role;
select tst.eq((select count(*) from ph.item_contents where master_item_id = 9100), 0::bigint, 'ومفيش مكونات عليه');
select tst.eq((select keys from ph.menu_rpcs where path = 'rpc/item_contents_set'), '{items}'::text[], 'من قايمة الأصناف');
update ph.staff set perms = '{"change_item": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('request.method', 'POST', false);
select set_config('request.path', '/rpc/item_contents_set', false);
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'من غير «يمكنه تعديل الاصناف»: مايعدّلش المكونات');
select set_config('request.path', '/item_contents', false);
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'ولا يكتب على الجدول على طول');
select set_config('request.path', '', false);
rollback;
-- الدفعة 101: الشيكات زي فارما فلاي: السداد بشيك ([F3] الشيكات)، «نتيجة الشيكات الشهرية» و«الشيكات» و«تعديل بيانات الشيك»، تنبيه الفتح،
--   و«اختيار البنك المسحوب عليه الشيك». ولمستنا: شيك من عميل، الخزنة يوم الصرف، «اتصرف» و«الغاء الشيك»، و«قرب ميعاده»
begin;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد شيكات تجربة', 'warehouse', '99101');
insert into ph.customers (name, phone, credit_limit) values ('عميل شيكات تجربة', '201000099101', 0);
insert into ph.cash_accounts (branch_id, name, kind, tab) values (1, 'بنك شيكات تجربة', 'bank', 'bank'), (1, 'خزنة شيكات تجربة', 'safe', 'cash');
create temp table chq_t as select (select id from ph.suppliers where name = 'مورد شيكات تجربة') as sup, (select id from ph.customers where name = 'عميل شيكات تجربة') as cust,
  (select id from ph.cash_accounts where name = 'بنك شيكات تجربة') as bank, (select id from ph.cash_accounts where name = 'خزنة شيكات تجربة') as safe;
create temp table chq_b as select coalesce((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from chq_t)), 0) as sup0;
grant select on chq_t, chq_b to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- البنوك («ادخل اسم البنك» / تعديل / حذف)
select tst.eq(ph.cheque_bank_save('{"name": "بنك  العميل تجربة"}') ->> 'name', 'بنك العميل تجربة', 'اضافة بنك (المسافات الزيادة بتتشال)');
select tst.fails($$select ph.cheque_bank_save('{"name": "بنك العميل تجربة"}')$$, 'موجود قبل كده', 'البنك مرة واحدة');
select tst.fails($$select ph.cheque_bank_save('{"name": "x"}')$$, 'ادخل اسم البنك', 'الاسم من حرفين');
select tst.eq(ph.cheque_bank_save(jsonb_build_object('id', (select id from ph.cheque_banks where name = 'بنك العميل تجربة'), 'name', 'بنك عميل تجربة')) ->> 'name',
              'بنك عميل تجربة', 'تعديل اسم البنك');
-- سداد مورد بشيك: المورد بينزل ساعتها، والبنك لأ
select tst.eq(left(ph.pay_supplier(jsonb_build_object('supplier_id', (select sup from chq_t), 'amount', 1500, 'account_id', (select bank from chq_t),
                'cheque', jsonb_build_object('no', '000777', 'due', ph.business_day() + 10))) ->> 'cheque', 3), 'CQ-', 'السداد بشيك بيعمل شيك');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from chq_t)) - (select sup0 from chq_b), -1500.00,
              'المورد نزل 1500 ساعة الشيك');
select tst.eq((select coalesce(sum(amount), 0) from ph.money_moves where account_id = (select bank from chq_t)), 0::numeric, 'والبنك لسه ماتحركش (بيتحرك يوم الصرف)');
select tst.eq((select note from ph.party_ledger where party_type = 'supplier' and party_id = (select sup from chq_t) order by id desc limit 1),
              'شيك رقم 000777 مسحوب على بنك شيكات تجربة بتاريخ ' || to_char(ph.business_day() + 10, 'DD/MM/YYYY'), 'البيان زي فارما فلاي في كشف الحساب');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id": %s, "amount": 10, "account_id": %s, "cheque": {"no": "000777", "due": "%s"}}')$$,
                 (select sup from chq_t), (select bank from chq_t), ph.business_day() + 5), 'متسجل قبل كده', 'نفس رقم الشيك من نفس البنك مرة واحدة');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id": %s, "amount": 10, "account_id": %s, "cheque": {"no": "1", "due": "%s"}}')$$,
                 (select sup from chq_t), (select safe from chq_t), ph.business_day() + 5), 'من «البنوك»', 'الشيك من حساب بنك بس');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id": %s, "amount": 10, "account_id": %s, "cheque": {"no": "2"}}')$$,
                 (select sup from chq_t), (select bank from chq_t)), 'ادخل تاريخ استحقاق الشيك', 'الاستحقاق لازم');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id": %s, "amount": 10, "account_id": %s, "cheque": {"due": "%s"}}')$$,
                 (select sup from chq_t), (select bank from chq_t), ph.business_day()), 'ادخل رقم الشيك', 'الرقم لازم');
select tst.fails(format($$select ph.pay_supplier('{"supplier_id": %s, "amount": 0, "account_id": %s, "cheque": {"no": "3", "due": "%s"}}')$$,
                 (select sup from chq_t), (select bank from chq_t), ph.business_day()), 'اكتب قيمة الشيك', 'الشيك بقيمة');
-- شيك من عميل (لمستنا)
select tst.fails(format($$select ph.collect_customer('{"customer_id": %s, "amount": 300, "account_id": %s, "cheque": {"no": "55", "due": "%s"}}')$$,
                 (select cust from chq_t), (select bank from chq_t), ph.business_day() + 10), 'اختار البنك المسحوب عليه الشيك', 'شيك العميل ببنكه');
select tst.eq(left(ph.collect_customer(jsonb_build_object('customer_id', (select cust from chq_t), 'amount', 300, 'account_id', (select bank from chq_t),
                'cheque', jsonb_build_object('no', '55', 'due', ph.business_day() + 10, 'bank_id', (select id from ph.cheque_banks where name = 'بنك عميل تجربة')))) ->> 'cheque', 3),
              'CQ-', 'استلام شيك من عميل');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select cust from chq_t)), -300.00, 'العميل نزل 300 ساعتها');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.collect_customer('{"customer_id": %s, "amount": 5, "account_id": %s, "cheque": {"no": "56", "due": "%s", "bank_id": 1}}')$$,
                 (select cust from chq_t), (select bank from chq_t), ph.business_day()), 'استلام الشيكات للمالك والمدير بس', 'الصيدلي مايستلمش شيكات');
select tst.eq(ph.cheques_due(), '{"due": [], "soon": []}'::jsonb, 'تنبيه الفتح للمالك والمدير بس (والصيدلي من غير غلط)');
select tst.fails($$select ph.cheques_month('{}')$$, 'مش مسموح', 'نتيجة الشيكات للمالك والمدير');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «نتيجة الشيكات الشهرية» و«الشيكات»
select tst.eq((select concat_ws(' ', d ->> 'n', d ->> 'total', d ->> 'out', d ->> 'in')
                 from jsonb_array_elements(ph.cheques_month(jsonb_build_object('y', extract(year from ph.business_day() + 10), 'm', extract(month from ph.business_day() + 10))) -> 'days') d
                where (d ->> 'day')::date = ph.business_day() + 10), '2 1800.00 1 1', 'يوم الاستحقاق: شيكين بـ 1800 (صادر وارد)');
select tst.eq((select string_agg(concat_ws(':', x ->> 'direction', x ->> 'party', x ->> 'cheque_no', x ->> 'status'), ' ' order by x ->> 'direction' desc)
                 from jsonb_array_elements(ph.cheques_day(jsonb_build_object('day', ph.business_day() + 10)) -> 'rows') x),
              'out:مورد شيكات تجربة:000777:pending in:عميل شيكات تجربة:55:pending', 'شيكات اليوم بأسمائها');
select tst.eq((select (a ->> 'cheques')::numeric from jsonb_array_elements(ph.cash_accounts_list()) a where (a ->> 'id')::int = (select bank from chq_t)), -1200.00,
              '«تحت الصرف» جنب البنك: -1500 + 300');
-- «تعديل بيانات الشيك»
reset role;
create temp table chq_o as select id from ph.cheques where cheque_no = '000777';
grant select on chq_o to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.cheque_update(jsonb_build_object('id', (select id from chq_o), 'amount', 1600, 'due', ph.business_day() + 10, 'cheque_no', '000777')) ->> 'amount')::numeric,
              1600.00, 'تعديل القيمة');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select sup from chq_t)) - (select sup0 from chq_b), -1600.00,
              'الفرق اتسجل في حساب المورد');
select tst.fails(format($$select ph.cheque_update('{"id": %s, "amount": 0, "due": "%s", "cheque_no": "1"}')$$, (select id from chq_o), ph.business_day()),
                 'أكبر من صفر', 'القيمة أكبر من صفر');
-- الفتح بعد ميعاده: بيتصرف ويتكتب في قائمة المهام (مرة واحدة)
select ph.cheque_update(jsonb_build_object('id', (select id from chq_o), 'amount', 1600, 'due', ph.business_day() - 1, 'cheque_no', '000777'));
select tst.eq(ph.cheques_due() #>> '{due,0,text}', 'يوجد شيك لصالح: مورد شيكات تجربة قيمة الشيك: 1,600.00 بتاريخ: ' || to_char(ph.business_day() - 1, 'DD/MM/YYYY'),
              'تنبيه الفتح زي فارما فلاي');
select tst.eq((select coalesce(sum(amount), 0) from ph.money_moves where account_id = (select bank from chq_t)), -1600.00, 'البنك اتخصم يوم الصرف');
select tst.eq(jsonb_array_length(ph.cheques_due() -> 'due'), 0, 'الفتح التاني مايصرفش تاني');
select tst.fails(format($$select ph.cheque_update('{"id": %s, "amount": 1700, "due": "%s", "cheque_no": "000777"}')$$, (select id from chq_o), ph.business_day()),
                 'اتصرف: القيمة والمستفيد مايتغيروش', 'بعد الصرف القيمة ماتتغيرش');
select tst.fails(format($$select ph.cheque_cancel(%s)$$, (select id from chq_o)), 'اتصرف يوم', 'اللي اتصرف مايتلغيش');
select tst.eq((select note from ph.cheques where id = (select id from chq_o)) is null and
              (ph.cheque_update(jsonb_build_object('id', (select id from chq_o), 'amount', 1600, 'due', ph.business_day() - 1, 'cheque_no', '000778', 'note', 'اتكتب غلط')) ->> 'cheque_no') = '000778',
              true, 'بعد الصرف: الرقم والبيان بيتعدّلوا');
-- «الغاء الشيك» (اترفض): المديونية بترجع
select tst.eq(ph.cheque_cancel((select id from ph.cheques where cheque_no = '55')) ->> 'status', 'cancelled', 'الغاء شيك العميل');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select cust from chq_t)), 0.00, 'ومديونيته رجعت');
select tst.fails(format($$select ph.cheque_cancel(%s)$$, (select id from ph.cheques where cheque_no = '55')), 'اتلغى قبل كده', 'مرة واحدة');
-- «اتصرف» بإيدك، و«قرب ميعاده»
select ph.pay_supplier(jsonb_build_object('supplier_id', (select sup from chq_t), 'amount', 200, 'account_id', (select bank from chq_t),
                       'cheque', jsonb_build_object('no', '000779', 'due', ph.business_day() + 2)));
select tst.eq(ph.cheques_due() #>> '{soon,0,cheque_no}', '000779', 'الشيك اللي ميعاده بعد يومين في التنبيه');
select tst.eq(ph.cheque_collect((select id from ph.cheques where cheque_no = '000779')) ->> 'status', 'collected', '«اتصرف» قبل ميعاده');
select tst.eq((select coalesce(sum(amount), 0) from ph.money_moves where account_id = (select bank from chq_t)), -1800.00, 'والبنك اتخصم');
select tst.fails(format($$select ph.cheque_collect(%s)$$, (select id from ph.cheques where cheque_no = '000779')), 'اتصرف قبل كده', 'مرة واحدة');
select tst.eq((select string_agg(x ->> 'note', ' | ' order by x ->> 'no') from jsonb_array_elements(ph.supplier_payments((select sup from chq_t)::int) -> 'rows') x),
              'شيك رقم 000777 مسحوب على بنك شيكات تجربة بتاريخ ' || to_char(ph.business_day() + 10, 'DD/MM/YYYY') ||
              ' | شيك رقم 000779 مسحوب على بنك شيكات تجربة بتاريخ ' || to_char(ph.business_day() + 2, 'DD/MM/YYYY'), 'متابعة المدفوعات بالشيكات');
-- حذف بنك عليه شيكات: بيستخبى بس، ولو اتكتب تاني بيرجع
select tst.eq(ph.cheque_bank_delete((select id from ph.cheque_banks where name = 'بنك عميل تجربة')) ->> 'hidden', 'true', 'البنك اللي عليه شيكات بيستخبى');
select tst.eq((select count(*) from jsonb_array_elements(ph.cheque_banks_list()) b where b ->> 'name' = 'بنك عميل تجربة'), 0::bigint, 'ومابيظهرش في القايمة');
select tst.eq(ph.cheque_bank_save('{"name": "بنك عميل تجربة"}') ->> 'id', (select id::text from ph.cheque_banks where name = 'بنك عميل تجربة'), 'اسمه تاني = يرجع هو');
select tst.eq(ph.cheque_bank_save('{"name": "بنك تاني تجربة"}') ->> 'name', 'بنك تاني تجربة', 'بنك جديد');
select tst.eq(ph.cheque_bank_delete((select id from ph.cheque_banks where name = 'بنك تاني تجربة')) ->> 'hidden', 'false', 'البنك الفاضي بيتمسح');
reset role;
select tst.eq((select count(*) from ph.tasks where body like 'يوجد شيك لصالح: مورد شيكات تجربة%'), 1::bigint, 'التذكير في «قائمة المهام» مرة واحدة');
select tst.eq((select count(*) from ph.menu_rpcs where path like 'rpc/cheque%' and path <> 'rpc/cheque_designs_data'), 8::bigint, 'من قايمة «نتيجة الشيكات» والتصفيتين');
rollback;
-- الدفعة 102: «تصميم شيكات» (نفس جدول اللواصق بنوع cheque وعناصر الشيك 12..17) والتصميم الجاهز، و«طباعة لواصق» بتشوف اللواصق بس
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(x ->> 'name', ',') from jsonb_array_elements(ph.cheque_designs_data() -> 'designs') x where (x ->> 'default')::boolean),
              'شيك (17.5 × 8 سم)', 'تصميم الشيك الجاهز افتراضى');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.labels_data() -> 'designs')), 4, '«طباعة لواصق» مابتشوفش الشيكات');
select tst.eq((select string_agg(e ->> 'type', ',' order by (e ->> 'type')::int) from jsonb_array_elements(ph.cheque_designs_data() -> 'designs') x, jsonb_array_elements(x -> 'elements') e),
              '12,13,14,15', 'التاريخ والمستفيد والمبلغ رقما وكتابة');
-- تصميم شيك جديد: نفس الاسم مسموح بين النوعين، والعناصر بأنواع الشيك
select (ph.save_label_design('{"kind": "cheque", "name": "zebra2", "page_w": 18, "page_h": 8.5, "label_w": 17, "label_h": 8, "cols": 1, "rows": 1, "left_margin": 0.3, "top_margin": 0.2, "h_gap": 0, "v_gap": 0}') ->> 'id')::int as cd1 \gset
select tst.eq((select x ->> 'default' from jsonb_array_elements(ph.cheque_designs_data() -> 'designs') x where (x ->> 'id')::int = :cd1), 'false', 'الجديد مش افتراضى (فيه افتراضى)');
select tst.fails($$select ph.save_label_design('{"kind": "cheque", "name": "ZEBRA2", "page_w": 18, "page_h": 8.5, "label_w": 17, "label_h": 8, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'تم استخدام هذا الاسم من قبل', 'الاسم مرة واحدة في الشيكات');
select tst.fails($$select ph.save_label_design('{"kind": "cheque", "name": "شيك عريض", "page_w": 10, "page_h": 8.5, "label_w": 17, "label_h": 8, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'عرض الشيك اكبر من عرض الصفحة', 'رسالة الشيك');
select tst.fails($$select ph.save_label_design('{"kind": "x", "name": "y", "page_w": 18, "page_h": 8.5, "label_w": 17, "label_h": 8, "cols": 1, "rows": 1, "left_margin": 0, "top_margin": 0, "h_gap": 0, "v_gap": 0}')$$,
                 'نوع التصميم مش معروف', 'نوع غلط');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 0, "x": 1, "y": 1, "size": 9, "angle": 0}]'::jsonb))$$, :cd1),
                 'نوع العنصر مش معروف', 'اسم الصنف مش من عناصر الشيك');
select tst.fails(format($$select ph.save_label_design(jsonb_build_object('id', %s, 'elements', '[{"type": 13, "x": 20, "y": 1, "size": 9, "angle": 0}]'::jsonb))$$, :cd1),
                 'بره الشيك', 'مكان بره الشيك');
select tst.eq(jsonb_array_length((select x -> 'elements' from jsonb_array_elements(ph.save_label_design(jsonb_build_object('id', :cd1, 'elements',
                '[{"type": 12, "x": 12, "y": 1, "size": 11, "angle": 0}, {"type": 15, "x": 16, "y": 3, "size": 10, "align": 2, "angle": 0}, {"type": 2, "x": 1, "y": 7, "size": 8, "angle": 0},
                  {"type": 7, "x": 1, "y": 6, "size": 8, "angle": 0, "example": "يصرف للمستفيد الأول"}]'::jsonb)) -> 'designs') x where (x ->> 'id')::int = :cd1)), 4,
              'عناصر الشيك (ومعاها اسم الصيدلية ورسالة ثابتة)');
select tst.eq((select string_agg(x ->> 'name', ',') from jsonb_array_elements(ph.label_design_default(:cd1) -> 'designs') x where (x ->> 'default')::boolean), 'zebra2',
              'افتراضى الشيكات لوحده');
select tst.eq((select x ->> 'name' from jsonb_array_elements(ph.labels_data() -> 'designs') x where (x ->> 'default')::boolean), 'zebra2', 'وافتراضى اللواصق زي ما هو');
select tst.fails(format($$select ph.delete_label_design(%s)$$, :cd1), 'انت تقوم بمسح الشيك الافتراضى', 'الافتراضى مايتمسحش');
select ph.label_design_default((select (x ->> 'id')::int from jsonb_array_elements(ph.cheque_designs_data() -> 'designs') x where x ->> 'name' = 'شيك (17.5 × 8 سم)'));
select tst.eq(jsonb_array_length(ph.delete_label_design(:cd1) -> 'designs'), 1, 'اتمسح ورجع التصميم الجاهز');
select tst.fails(format($$select ph.delete_label_design(%s)$$, (select (x ->> 'id')::int from jsonb_array_elements(ph.cheque_designs_data() -> 'designs') x)),
                 'انت تقوم بمسح الشيك الافتراضى', 'آخر تصميم شيك (الافتراضى) مايتمسحش');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.cheque_designs_data()$$, 'مش مسموح', 'تصميمات الشيكات للمالك والمدير');
reset role;
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/cheque_designs_data'), '{checks,chequedesign}', 'من «نتيجة الشيكات» و«تصميم شيكات»');
rollback;
-- الدفعة 103: «اضافة خصم على صنف» (فارما فلاي frmPosDiscount): نسبة على السطر بإيد البياع، بتبدّل العرض، والصنف اللي سعره صفر مايتخصمش.
--   في transaction بيترجع (بيعمل فواتير)
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (10301, 'DISC TAB', 2, 40);
insert into ph.items (id, name_en, pack_parts, public_price, variable_price) values (10302, 'DISC VARIABLE', 1, 5, true);
create temp table hd_t as
  select to_char(now() at time zone 'Africa/Cairo' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI') as f,
         to_char(now() at time zone 'Africa/Cairo' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI') as t;
grant select on hd_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 10301, 'packs', 6, 'expiry', current_date + 300, 'unit_cost', 25)));
select (ph.save_offer(jsonb_build_object('name', 'عرض تجربة 103', 'pct', 10, 'from', (select f from hd_t), 'to', (select t from hd_t), 'items', '[10301]'::jsonb)) ->> 'id')::bigint as hdo \gset
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- علبتين 80، خصم 25٪ على الصنف بدل العرض (10٪) = 60، والنسبة على السطر ومعلّمة «بإيد البياع»
select (ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000001", "lines": [{"item_id": 10301, "packs": 2, "disc": 25}],
  "payments": [{"method": "cash", "amount": 60}]}') ->> 'sale_id')::bigint as hds \gset
reset role;
select tst.eq((select concat_ws(' ', s.total, (select string_agg(distinct sl.offer_pct::text || '/' || sl.hand_disc, ',') from ph.sale_lines sl where sl.sale_id = s.id))
               from ph.sales s where s.id = :hds), '60.00 25.00/true', 'خصم على الصنف: 80 − 25٪ = 60 بدل العرض');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- علبة ونص (3 أجزاء = 60) بخصم 12.5٪ = 52.50
select tst.eq(ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000002", "lines": [{"item_id": 10301, "packs": 1, "units": 1, "disc": 12.5}],
  "payments": [{"method": "cash", "amount": 52.5}]}') ->> 'total', '52.50', 'الخصم على علبة وجزء');
-- من غير خصم: العرض زي ما هو (80 − 10٪ = 72)
select tst.eq(ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000003", "lines": [{"item_id": 10301, "packs": 2, "offer": 10}],
  "payments": [{"method": "cash", "amount": 72}]}') ->> 'total', '72.00', 'من غير خصم الصنف: العرض شغال');
select tst.fails($$select ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000004", "lines": [{"item_id": 10302, "packs": 1, "price": 0, "disc": 5}]}')$$,
                 'لا يمكن عمل خصم على صنف سعر بيعه صفر', 'صنف «سعر متغيّر» اتكتب سعره صفر');
select tst.fails($$select ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000005", "lines": [{"item_id": 10301, "packs": 1, "disc": 120}]}')$$,
                 'لا يمكن ادخال نسبة خصم اكبر من 100%', 'أكتر من 100٪');
select tst.fails($$select ph.post_sale('{"client_uuid": "10310310-0000-0000-0000-000000000006", "lines": [{"item_id": 10301, "packs": 1, "disc": -5}]}')$$,
                 'لازم تبقى أكبر من صفر', 'بالسالب');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «اتباع بيه» في العرض: الفاتورة اللي اتباعت بالعرض بس، مش اللي اتخصمت بإيد البياع
select tst.eq((ph.offer_get(:hdo) ->> 'sold')::int, 1, 'العرض اتباع بيه مرة (الخصم بإيد البياع مش محسوب)');
-- «متابعة المبيعات»: خصم الأصناف = 80 − 60
select tst.eq((select (x ->> 'items_discount')::numeric from jsonb_array_elements(ph.sales_follow('{"kind":"cash","limit":5000}') -> 'rows') x
               where x ->> 'kind' = 'sale' and (x ->> 'id')::bigint = :hds), 20.00::numeric, 'متابعة المبيعات: خصم الصنف 20');
reset role;
rollback;
-- الدفعة 104: «عروض خصومات»: «[F10] حفظ» (العرض بيتحفظ ومابيبدأش: مالوش أثر في البيع ومابيقفلش الصنف) و«ابدأ»، و«كل العروض».
--   في transaction بيترجع
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (10401, 'OFFER DRAFT TAB', 1, 20);
create temp table od_t as
  select to_char(now() at time zone 'Africa/Cairo' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI') as f,
         to_char(now() at time zone 'Africa/Cairo' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI') as t;
grant select on od_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «حفظ»: محفوظ ومابدأش، ومالوش خصم في البيع
select (ph.save_offer(jsonb_build_object('name', 'عرض محفوظ', 'pct', 15, 'from', (select f from od_t), 'to', (select t from od_t), 'items', '[10401]'::jsonb,
  'draft', true)) ->> 'id')::bigint as od1 \gset
select tst.eq(concat_ws(' / ', ph.offer_get(:od1) ->> 'state', ph.pos_item('10401') ->> 'offer'), 'draft / 0',
              '«حفظ»: محفوظ ومالوش أثر في البيع');
select tst.eq((select x ->> 'state' from jsonb_array_elements(ph.offer_list('{}')) x where (x ->> 'id')::bigint = :od1), 'draft', 'وفي «العروض الحالية»');
-- المحفوظ مابيقفلش الصنف: عرض تاني على نفس الصنف بيبدأ
select (ph.save_offer(jsonb_build_object('name', 'عرض شغال', 'pct', 5, 'from', (select f from od_t), 'to', (select t from od_t), 'items', '[10401]'::jsonb)) ->> 'id')::bigint as od2 \gset
select tst.eq(ph.pos_item('10401') ->> 'offer', '5.00', 'الشغال بس اللي بيتحسب');
-- «ابدأ» على المحفوظ والصنف عليه عرض شغال: الشرط وقت «ابدأ»
select tst.fails(format($$select ph.save_offer(jsonb_build_object('id', %s, 'name', 'عرض محفوظ', 'pct', 15, 'from', '%s', 'to', '%s', 'items', '[10401]'::jsonb))$$,
  :od1, (select f from od_t), (select t from od_t)), 'عليه عرض «عرض شغال»', '«ابدأ»: الصنف في عرض واحد في نفس الوقت');
select ph.stop_offer(jsonb_build_object('id', :od2));
select tst.eq((ph.save_offer(jsonb_build_object('id', :od1, 'name', 'عرض محفوظ', 'pct', 15, 'from', (select f from od_t), 'to', (select t from od_t),
  'items', '[10401]'::jsonb)) ->> 'draft'), 'false', '«ابدأ» بعد إيقاف التاني');
select tst.eq(concat_ws(' / ', ph.offer_get(:od1) ->> 'state', ph.pos_item('10401') ->> 'offer'), 'running / 15.00',
              'شغال في البيع');
-- «حفظ» على عرض بدأ: التعديل بيتحفظ وهو شغال
select ph.save_offer(jsonb_build_object('id', :od1, 'name', 'عرض محفوظ', 'pct', 12, 'from', (select f from od_t), 'to', (select t from od_t),
  'items', '[10401]'::jsonb, 'draft', true));
select tst.eq(concat_ws(' / ', ph.offer_get(:od1) ->> 'state', ph.pos_item('10401') ->> 'offer'), 'running / 12.00', '«حفظ» على عرض شغال مابيوقفوش');
-- «كل العروض»: الشغال واللي اتوقف
select tst.eq((select string_agg(x ->> 'state', ',' order by x ->> 'id') from jsonb_array_elements(ph.offer_list('{"all": true}')) x
               where (x ->> 'id')::bigint in (:od1, :od2)), 'running,stopped', '«كل العروض» فيها الشغال واللي اتوقف');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.offer_list('{}')) x where (x ->> 'id')::bigint = :od2), 0, 'و«العروض الحالية» من غير اللي اتوقف');
reset role;
rollback;
-- الدفعة 105: «تعديل الحساب» بيغيّر الرصيد الأفتتاحي (الفرق حركة «رصيد افتتاحي» جديدة)، ودرج الكاش لأ
begin;
create temp table ao_t as select ph.cash_drawer_id() as d, (select name from ph.cash_accounts where id = ph.cash_drawer_id()) as n,
  (select coalesce(sum(amount), 0) from ph.money_moves where account_id = ph.cash_drawer_id() and doc_type = 'opening') as o;
grant select on ao_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select (ph.save_cash_account('{"name":"بنك افتتاحي 105","tab":"bank","opening":100}') ->> 'id')::smallint as ao1 \gset
select tst.eq((select concat_ws(' / ', x ->> 'opening', x ->> 'balance') from jsonb_array_elements(ph.cash_accounts_list()) x where (x ->> 'id')::int = :ao1),
              '100.00 / 100.00', 'القايمة فيها الرصيد الأفتتاحي');
select ph.save_cash_account(jsonb_build_object('id', :ao1, 'name', 'بنك افتتاحي 105', 'tab', 'bank', 'active', true, 'opening', 150));
select tst.eq((select concat_ws(' / ', x ->> 'opening', x ->> 'balance') from jsonb_array_elements(ph.cash_accounts_list()) x where (x ->> 'id')::int = :ao1),
              '150.00 / 150.00', 'التعديل غيّر الأفتتاحي والرصيد');
select tst.eq((select string_agg(amount::text || ' ' || note, ' | ' order by id) from ph.money_moves where account_id = :ao1 and doc_type = 'opening'),
              '100.00 رصيد افتتاحي | 50.00 تعديل الرصيد الافتتاحي من 100.00 لـ 150.00', 'الفرق حركة جديدة والقديمة زي ما هي');
-- من غير «opening» أو بنفس القيمة: مفيش حركة
select ph.save_cash_account(jsonb_build_object('id', :ao1, 'name', 'بنك افتتاحي 105', 'tab', 'bank', 'active', true));
select ph.save_cash_account(jsonb_build_object('id', :ao1, 'name', 'بنك افتتاحي 105', 'tab', 'bank', 'active', true, 'opening', 150));
select tst.eq((select count(*)::int from ph.money_moves where account_id = :ao1), 2, 'نفس الرصيد: مفيش حركة');
select ph.save_cash_account(jsonb_build_object('id', :ao1, 'name', 'بنك افتتاحي 105', 'tab', 'bank', 'active', true, 'opening', 0));
select tst.eq((select concat_ws(' / ', x ->> 'opening', x ->> 'balance') from jsonb_array_elements(ph.cash_accounts_list()) x where (x ->> 'id')::int = :ao1),
              '0.00 / 0.00', 'الأفتتاحي صفر');
-- درج الكاش: الأفتتاحي مايتعدّلش من هنا
select tst.fails(format($$select ph.save_cash_account(jsonb_build_object('id', %s, 'name', %L, 'tab', 'cash', 'active', true, 'opening', %s))$$,
  (select d from ao_t), (select n from ao_t), (select o + 10 from ao_t)), 'ده درج الكاش', 'درج الكاش مايتعدّلش أفتتاحيه');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.save_cash_account(jsonb_build_object('id', %s, 'name', 'بنك افتتاحي 105', 'opening', 500))$$, :ao1), '', 'الصيدلي مايعدّلش الحسابات');
reset role;
rollback;
-- الدفعة 106: البيع بكارت / محفظة جنب النقدي (فارما فلاي «كروت ائتمان» بالقيمة والرقم): كل طريقة لحسابها، والرقم بيتحفظ
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (10601, 'CARD PAY TAB', 1, 50);
insert into ph.cash_accounts (branch_id, name, kind, tab) values ((select id from ph.branches order by id limit 1), 'بنك كروت 106', 'bank', 'bank');
insert into ph.payment_methods values ('card', 'فيزا', (select id from ph.cash_accounts where name = 'بنك كروت 106')),
                                      ('wallet', 'محفظة', (select id from ph.cash_accounts where name = 'بنك كروت 106'));
create temp table cp_t as select (select id from ph.cash_accounts where name = 'بنك كروت 106') as bank;
grant select on cp_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 10601, 'packs', 10, 'unit_cost', 30)));
select tst.eq((select string_agg(x ->> 'code' || ':' || (x ->> 'name'), ',') from jsonb_array_elements(ph.receipt_info() -> 'pay_methods') x), 'card:فيزا,wallet:محفظة',
              'شاشة البيع بتعرف طرق الدفع اللي ليها حساب');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- 3 علب = 150: 100 فيزا برقم + 50 نقدي
select (ph.post_sale('{"client_uuid": "10610610-0000-0000-0000-000000000001", "lines": [{"item_id": 10601, "packs": 3}],
  "payments": [{"method": "cash", "amount": 50}, {"method": "card", "amount": 100, "ref": " 4321 "}]}') ->> 'sale_id')::bigint as cps \gset
reset role;
select tst.eq((select string_agg(sp.method || ' ' || sp.amount || ' ' || coalesce(sp.ref, '-') || ' ' || (sp.account_id = (select bank from cp_t)), ' | ' order by sp.method)
               from ph.sale_payments sp where sp.sale_id = :cps), 'card 100.00 4321 true | cash 50.00 - false', 'الفيزا لحساب البنك برقمها والباقي نقدي');
select tst.eq((select sum(amount)::text from ph.money_moves where doc_type = 'sale' and doc_id = :cps and account_id = (select bank from cp_t)), '100.00', 'حركة الفيزا على البنك');
select tst.eq((select concat_ws(' ', total, paid, on_credit) from ph.sales where id = :cps), '150.00 150.00 0.00', 'الفاتورة مدفوعة كلها');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(x ->> 'method' || ' ' || (x ->> 'amount') || ' ' || coalesce(x ->> 'ref', '-'), ' | ' order by x ->> 'method')
               from jsonb_array_elements(ph.sale_follow_detail('sale', :cps) -> 'payments') x), 'فيزا 100.00 4321 | كاش 50.00 -', '«متابعة المبيعات» فيها الرقم');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- كلها محفظة من غير رقم
select tst.eq(ph.post_sale('{"client_uuid": "10610610-0000-0000-0000-000000000002", "lines": [{"item_id": 10601, "packs": 1}],
  "payments": [{"method": "wallet", "amount": 50}]}') ->> 'paid', '50', 'المحفظة لوحدها');
select tst.fails($$select ph.post_sale('{"client_uuid": "10610610-0000-0000-0000-000000000003", "lines": [{"item_id": 10601, "packs": 1}],
  "payments": [{"method": "card", "amount": 60}]}')$$, 'أكتر من الإجمالي', 'الكارت أكتر من الفاتورة');
select tst.fails($$select ph.post_sale('{"client_uuid": "10610610-0000-0000-0000-000000000004", "lines": [{"item_id": 10601, "packs": 1}],
  "payments": [{"method": "instapay", "amount": 50}]}')$$, 'طريقة دفع مش معروفة', 'طريقة مش متسجلة');
reset role;
rollback;

-- الدفعة 107: «كوبونات الهدايا» والدفع بالكوبون زي فارما فلاي (GiftCards، و«رصيد الكوبون» في شباك الدفع)
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (10701, 'COUPON PAY TAB', 1, 40);
insert into ph.cash_accounts (branch_id, name, kind, tab) values ((select id from ph.branches order by id limit 1), 'خزنة كوبونات 107', 'safe', 'cash');
insert into ph.gift_cards (serial, holder, initial_value, balance, expires_on) values ('OLD-1', 'كوبون قديم تجربة', 50, 50, ph.business_day() - 1);
create temp table gc_t as select (select id from ph.cash_accounts where name = 'خزنة كوبونات 107') as safe;
grant select on gc_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 10701, 'packs', 10, 'unit_cost', 25)));
select tst.eq(ph.receipt_info() ->> 'coupons', 'false', 'مفيش كوبون عليه رصيد شغال: شباك الدفع مايعرضش سطر الكوبون');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.gift_card_save('{"value": 100}')$$, '', 'الكاشير مابيصدرش كوبونات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- كوبون اتدفع تمنه في الخزنة، والرقم لوحده
select set_config('tst.gc', ph.gift_card_save(jsonb_build_object('value', '100', 'holder', ' عميل كوبون تجربة ', 'account_id', (select safe from gc_t),
  'client_uuid', '10710710-0000-0000-0000-000000000001'))::text, false);
select tst.eq((select concat_ws(' ', x ->> 'serial', x ->> 'holder', x ->> 'initial', x ->> 'balance', x ->> 'state', x ->> 'account')
               from (select current_setting('tst.gc')::jsonb x) q), '1001 عميل كوبون تجربة 100.00 100.00 active خزنة كوبونات 107', 'الرقم لوحده من 1001');
select tst.eq(ph.gift_card_save(jsonb_build_object('value', '100', 'client_uuid', '10710710-0000-0000-0000-000000000001')) ->> 'repeat', 'true',
              'نفس الطلب اتبعت تاني: مايتعملش كوبون تاني');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((ph.gift_card_info('1001') ->> 'balance') || ' ' || (ph.gift_card_info(' 1001 ') ->> 'holder'), '100.00 عميل كوبون تجربة',
              '«رصيد الكوبون: … باسم: …» للكاشير');
select tst.eq(ph.gift_card_info('9999') is null, true, 'رقم مش موجود');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- كوبون هدية من الصيدلية برقم مكتوب، من غير فلوس
select tst.eq((ph.gift_card_save('{"serial": "GIFT-7", "value": 30, "expires_on": "2099-12-31"}') ->> 'account') is null, true, 'الهدية مالهاش حساب');
select tst.fails($$select ph.gift_card_save('{"serial": "GIFT-7", "value": 10}')$$, 'تمت اضافة كوبون له هذاالرقم المتسلسل من قبل', 'الرقم مايتكررش (رسالة فارما فلاي)');
select tst.fails($$select ph.gift_card_save('{"value": 10, "expires_on": "2000-01-01"}')$$, 'تاريخ الصلاحية فات', 'صلاحية فاتت');
select tst.fails($$select ph.gift_card_save('{"value": "abc"}')$$, 'اكتب قيمة الكوبون', 'القيمة أرقام');
select tst.fails($$select ph.gift_card_save('{"serial": "١٢ ٣", "value": 10}')$$, 'رقم الكوبون أرقام وحروف انجليزي', 'الرقم انجليزي');
select tst.eq(ph.receipt_info() ->> 'coupons', 'true', 'فيه كوبونات: سطر الكوبون بيبان');
reset role;
select tst.eq((select string_agg(m.amount || ' ' || m.doc_type || ' ' || m.note, ' | ' order by m.id) from ph.money_moves m
                where m.doc_type = 'coupon'), '100.00 coupon بيع كوبون هدية · رقم 1001 باسم عميل كوبون تجربة', 'فلوس الكوبون المدفوع بس دخلت الخزنة');
select tst.eq((select account_id from ph.money_moves where doc_type = 'coupon') = (select safe from gc_t), true, 'في الحساب اللي اتختار');
select tst.eq((select string_agg(g.serial || ':' || m.note, ' | ' order by m.id) from ph.gift_card_moves m join ph.gift_cards g on g.id = m.card_id
                where m.doc_type = 'issue'), '1001:اتدفع تمنه في خزنة كوبونات 107 | GIFT-7:هدية من الصيدلية', 'سجل الإصدار');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- 3 علب = 120: 100 من الكوبون + 20 نقدي
select set_config('tst.gs', ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000011", "lines": [{"item_id": 10701, "packs": 3}],
  "payments": [{"method": "cash", "amount": 20}, {"method": "coupon", "amount": 100, "ref": "1001"}]}')::text, false);
select tst.eq((current_setting('tst.gs')::jsonb ->> 'coupon_left') || ' ' || (current_setting('tst.gs')::jsonb ->> 'paid'), '0.00 120', 'الكوبون خلص والفاتورة مدفوعة');
select tst.fails($$select ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000012", "lines": [{"item_id": 10701, "packs": 1}],
  "payments": [{"method": "coupon", "amount": 10, "ref": "1001"}]}')$$, 'رصيد الكوبون 0.00 بس', 'الرصيد مايكفيش');
select tst.fails($$select ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000013", "lines": [{"item_id": 10701, "packs": 1}],
  "payments": [{"method": "coupon", "amount": 10, "ref": "NOPE"}]}')$$, 'مفيش كوبون رقمه NOPE', 'رقم مش موجود');
select tst.fails($$select ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000014", "lines": [{"item_id": 10701, "packs": 1}],
  "payments": [{"method": "coupon", "amount": 10}]}')$$, 'اكتب رقم الكوبون', 'من غير رقم');
select tst.fails($$select ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000015", "lines": [{"item_id": 10701, "packs": 1}],
  "payments": [{"method": "coupon", "amount": 10, "ref": "OLD-1"}]}')$$, 'صلاحيته خلصت', 'كوبون صلاحيته خلصت');
-- كوبون الهدية + نقدي
select tst.eq(ph.post_sale('{"client_uuid": "10710710-0000-0000-0000-000000000016", "lines": [{"item_id": 10701, "packs": 1}],
  "payments": [{"method": "coupon", "amount": 30, "ref": "GIFT-7"}, {"method": "cash", "amount": 10}]}') ->> 'coupon_left', '0.00', 'كوبون الهدية في فاتورة تانية');
reset role;
select tst.eq((select string_agg(sp.method || ' ' || sp.amount || ' ' || coalesce(sp.ref, '-') || ' ' || coalesce(sp.account_id::text, 'null'), ' | ' order by sp.method)
               from ph.sale_payments sp where sp.sale_id = (current_setting('tst.gs')::jsonb ->> 'sale_id')::bigint) like 'cash 20.00 - % | coupon 100.00 1001 null',
              true, 'الكوبون برقمه ومن غير حساب');
select tst.eq((select sum(amount)::text from ph.money_moves where doc_type = 'sale' and doc_id = (current_setting('tst.gs')::jsonb ->> 'sale_id')::bigint), '20.00',
              'الخزنة دخلها النقدي بس');
select tst.eq((select balance::text from ph.gift_cards where serial = '1001'), '0.00', 'رصيد الكوبون اتخصم');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'kind', x ->> 'amount', x ->> 'after', (x ->> 'no') is not null), ' | ')
               from jsonb_array_elements(ph.gift_card_moves_list((select (current_setting('tst.gc')::jsonb ->> 'id')::bigint))) x),
              'issue 100.00 100.00 f | sale -100.00 0.00 t', '«الحركة»: الإصدار والفاتورة برقمها والرصيد بعدها');
select tst.eq((select string_agg(x ->> 'method' || ' ' || (x ->> 'amount') || ' ' || coalesce(x ->> 'ref', '-'), ' | ' order by x ->> 'method')
               from jsonb_array_elements(ph.sale_follow_detail('sale', (current_setting('tst.gs')::jsonb ->> 'sale_id')::bigint) -> 'payments') x),
              'كاش 20.00 - | كوبون 100.00 1001', '«متابعة المبيعات» فيها الكوبون برقمه');
-- التعديل: الرصيد مايعدّيش الأفتتاحى، والقيمة الأصلية ثابتة، والتعديل في السجل
select set_config('tst.g7', (select (x ->> 'id') from jsonb_array_elements(ph.gift_card_list('{"all": true, "q": "gift"}')) x), false);
select tst.fails(format($$select ph.gift_card_save('{"id": %s, "serial": "GIFT-7", "balance": 40}')$$, current_setting('tst.g7')),
                 'الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى', 'رسالة فارما فلاي');
select tst.fails(format($$select ph.gift_card_save('{"id": %s, "serial": "GIFT-7", "value": 50}')$$, current_setting('tst.g7')), 'مابيتغيرش', 'القيمة الأصلية ثابتة');
select tst.eq(ph.gift_card_save(jsonb_build_object('id', current_setting('tst.g7')::bigint, 'serial', 'GIFT-8', 'holder', 'هدية تجربة', 'balance', '25'))
              ->> 'balance', '25.00', 'رجّعنا له رصيد');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'kind', x ->> 'amount', x ->> 'after', x ->> 'note'), ' | ')
               from jsonb_array_elements(ph.gift_card_moves_list(current_setting('tst.g7')::bigint)) x where x ->> 'kind' = 'adjust'),
              'adjust 25.00 25.00 تعديل الرصيد من 0.00 لـ 25.00', 'التعديل باسم اللي عمله في السجل');
select tst.eq((select string_agg(x ->> 'serial', ',') from jsonb_array_elements(ph.gift_card_list()) x), 'GIFT-8', 'القايمة: اللي عليه رصيد وصلاحيته شغالة بس');
select tst.eq((select string_agg(x ->> 'serial' || ':' || (x ->> 'state'), ',') from jsonb_array_elements(ph.gift_card_list('{"all": true}')) x),
              'GIFT-8:active,1001:used,OLD-1:expired', '«كل الكوبونات» بحالتها');
reset role;
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/gift_card_info'), '{sales,coupons}', 'رصيد الكوبون من البيع ومن الشاشة');
rollback;
-- الدفعة 108: «حفظ عملية البيع مع استلام جزء من الثمن» و«المبيعات المحفوظة» (استلام نقدية) و«مبيعات نقدية لم تسدد» (كاشير منفصل)، زي فارما فلاي
begin;
insert into ph.items (id, name_en, pack_parts, public_price) values (10801, 'OPEN SALE TAB', 1, 50);
create temp table os_t as select (select account_id from ph.payment_methods where code = 'cash') as acc;
grant select on os_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 10801, 'packs', 10, 'unit_cost', 30)));
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- علبتين = 100: اتدفع 30 والباقي على «اسم العملية»
select set_config('tst.op', ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000001", "lines": [{"item_id": 10801, "packs": 2}],
  "payments": [{"method": "cash", "amount": 30}], "open_kind": "partial", "open_name": " عميلة باقي تجربة "}')::text, false);
select tst.eq(concat_ws(' ', current_setting('tst.op')::jsonb ->> 'paid', current_setting('tst.op')::jsonb ->> 'unpaid', current_setting('tst.op')::jsonb ->> 'on_credit'),
              '30 70.00 0', 'المدفوع 30 والباقي 70 على الفاتورة، مش آجل');
select tst.fails($$select ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000002", "lines": [{"item_id": 10801, "packs": 1}],
  "payments": [{"method": "cash", "amount": 10}], "open_kind": "partial", "open_name": "  "}')$$, 'اكتب اسم العملية', 'لازم اسم العملية');
select tst.fails($$select ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000003", "lines": [{"item_id": 10801, "packs": 1}],
  "open_kind": "later", "open_name": "س"}')$$, 'نوع البيعة الغير مسددة مش معروف', 'نوع غلط');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000004", "lines": [{"item_id": 10801, "packs": 1}],
  "customer_id": %s, "open_kind": "partial", "open_name": "س"}')$$, (select id from ph.customers order by id limit 1)), 'من غير عميل آجل', 'يا آجل على العميل يا على اسم العملية');
select tst.fails($$select ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000005", "lines": [{"item_id": 10801, "packs": 1}],
  "payments": [{"method": "cash", "amount": 50}], "open_kind": "cashier"}')$$, 'هو اللي بيستلم الفلوس', 'الكاشير المنفصل: البياع مابيستلمش');
-- كاشير منفصل: البياع بيحفظ من غير فلوس
select set_config('tst.oc', ph.post_sale('{"client_uuid": "10810810-0000-0000-0000-000000000006", "lines": [{"item_id": 10801, "packs": 1}],
  "open_kind": "cashier"}')::text, false);
select tst.eq(current_setting('tst.oc')::jsonb ->> 'unpaid', '50.00', 'الفاتورة كلها مستنية الكاشير');
reset role;
select tst.eq((select concat_ws(' ', s.open_kind, s.open_name, s.paid, s.on_credit, s.unpaid, s.customer_id is null) from ph.sales s
               where s.id = (current_setting('tst.op')::jsonb ->> 'sale_id')::bigint), 'partial عميلة باقي تجربة 30.00 0.00 70.00 t', 'الفاتورة باسم العملية والباقي عليها');
select tst.eq((select coalesce(sum(amount), 0)::text from ph.money_moves where doc_type = 'sale'
                and doc_id in ((current_setting('tst.op')::jsonb ->> 'sale_id')::bigint, (current_setting('tst.oc')::jsonb ->> 'sale_id')::bigint)), '30.00',
              'الدرج دخله اللي اتدفع بس');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select ok from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط'), true, 'المدفوع + الآجل + الغير مسدد = الإجمالي');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- «تقرير المبيعات» و«متابعة المبيعات»: نوع «نقدية غير مسددة»
select tst.eq((select string_agg(concat_ws(' ', x ->> 'paid', x ->> 'remaining'), ' | ' order by x ->> 'remaining')
               from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x where x ->> 'type' = 'نقدية غير مسددة'), '0.00 50.00 | 30.00 70.00',
              'تقرير المبيعات: النوع والمدفوع والباقي');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_sales('{"open": false}') -> 'rows') x where x ->> 'type' = 'نقدية غير مسددة'), 0::bigint,
              'من غير «المبيعات النقدية الغير مسددة»');
select tst.eq((ph.sales_follow('{"kind": "open"}') ->> 'sales_n') || ' ' || (ph.sales_follow('{"kind": "open"}') ->> 'open_left'), '2 120.00', 'متابعة المبيعات: فلتر «نقدية غير مسددة»');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'name', x ->> 'paid', x ->> 'left'), ' | ') from jsonb_array_elements(ph.open_sales_list('{"kind": "partial"}')) x),
              'عميلة باقي تجربة 30.00 70.00', '«المبيعات المحفوظة»');
select tst.eq(jsonb_array_length(ph.open_sales_list('{"kind": "partial", "q": "باقي"}')) || ' ' || jsonb_array_length(ph.open_sales_list('{"kind": "partial", "q": "zzz"}')),
              '1 0', 'البحث بجزء من الاسم');
select tst.eq((select string_agg(x ->> 'left', ',') from jsonb_array_elements(ph.open_sales_list(jsonb_build_object('kind', 'cashier',
               'q', current_setting('tst.oc')::jsonb ->> 'no'))) x), '50.00', 'الكاشير: برقم الفاتورة (من البون)');
-- «استلام نقدية»
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "10810810-0000-0000-0000-000000000011", "sale_id": %s, "amount": "abc"}')$$,
                 current_setting('tst.op')::jsonb ->> 'sale_id'), 'اكتب المبلغ أرقام بس', 'المبلغ أرقام');
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "10810810-0000-0000-0000-000000000012", "sale_id": %s, "amount": "0"}')$$,
                 current_setting('tst.op')::jsonb ->> 'sale_id'), 'أكبر من صفر', 'صفر');
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "10810810-0000-0000-0000-000000000013", "sale_id": %s, "amount": "80"}')$$,
                 current_setting('tst.op')::jsonb ->> 'sale_id'), 'المبلغ (80.00) أكتر من الباقي على العملية (70.00)', 'أكتر من الباقي');
select set_config('tst.c1', ph.open_sale_collect(jsonb_build_object('client_uuid', '10810810-0000-0000-0000-000000000014',
  'sale_id', (current_setting('tst.op')::jsonb ->> 'sale_id')::bigint, 'amount', 50))::text, false);
select tst.eq(concat_ws(' ', current_setting('tst.c1')::jsonb ->> 'before', current_setting('tst.c1')::jsonb ->> 'amount', current_setting('tst.c1')::jsonb ->> 'left'),
              '30.00 50 20.00', 'اتدفع 50 من الباقي');
select tst.eq(ph.open_sale_collect(jsonb_build_object('client_uuid', '10810810-0000-0000-0000-000000000014',
  'sale_id', (current_setting('tst.op')::jsonb ->> 'sale_id')::bigint, 'amount', 50)) ->> 'repeat', 'true', 'نفس الاستلام اتبعت تاني: مايتسجلش مرتين');
select tst.eq(ph.open_sale_collect(jsonb_build_object('client_uuid', '10810810-0000-0000-0000-000000000015',
  'sale_id', (current_setting('tst.op')::jsonb ->> 'sale_id')::bigint, 'amount', '20.00')) ->> 'left', '0.00', 'خلص الباقي');
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "10810810-0000-0000-0000-000000000016", "sale_id": %s, "amount": "1"}')$$,
                 current_setting('tst.op')::jsonb ->> 'sale_id'), 'تم التحصيل لهذا البون من قبل', 'مفيش باقي (رسالة فارما فلاي)');
select tst.eq(jsonb_array_length(ph.open_sales_list('{"kind": "partial"}')) || ' ' ||
              (select concat_ws(' ', x ->> 'left', x ->> 'collected') from jsonb_array_elements(ph.open_sales_list('{"kind": "partial", "all": true}')) x),
              '0 0.00 2', 'اتسددت: تطلع من القايمة وتبان في «الكل»');
-- الكاشير بيقفل البيعة مرة واحدة
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "10810810-0000-0000-0000-000000000017", "sale_id": %s, "amount": "10"}')$$,
                 current_setting('tst.oc')::jsonb ->> 'sale_id'), 'بتتقفل مرة واحدة', 'الكاشير: المبلغ كله');
select tst.eq(ph.open_sale_collect(jsonb_build_object('client_uuid', '10810810-0000-0000-0000-000000000018',
  'sale_id', (current_setting('tst.oc')::jsonb ->> 'sale_id')::bigint, 'amount', '50')) ->> 'left', '0.00', 'الكاشير استلم');
select tst.eq(jsonb_array_length(ph.open_sales_list('{"kind": "cashier"}')), 0, 'مفيش حاجة مستنية الكاشير');
reset role;
select tst.eq((select string_agg(m.amount || ' ' || split_part(m.note, ' · ', 1) || ' ' || (m.account_id = (select acc from os_t)), ' | ' order by m.id)
               from ph.money_moves m where m.doc_type = 'sale_rest'),
              '50.00 استلام نقدية - مبيعات محفوظة true | 20.00 استلام نقدية - مبيعات محفوظة true | 50.00 مبيعات نقدية true', 'الفلوس دخلت درج «نقدي» ساعة الاستلام');
select tst.eq((select note like '%باسم عميلة باقي تجربة' from ph.money_moves where doc_type = 'sale_rest' order by id limit 1), true, 'البيان فيه رقم الفاتورة والاسم');
select tst.fails($$update ph.sale_collections set amount = 1$$, '', 'الاستلام مايتعدّلش');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',') from ph.health_check()
               where check_name in ('حساب فواتير البيع مظبوط', 'تحصيل المبيعات الغير مسددة مظبوط') and ok), 'حساب فواتير البيع مظبوط,تحصيل المبيعات الغير مسددة مظبوط',
              'فحص الدفاتر سليم');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'what', x ->> 'amount', x ->> 'left'), ' | ')
               from jsonb_array_elements(ph.open_sale_detail((current_setting('tst.op')::jsonb ->> 'sale_id')::bigint) -> 'moves') x),
              'وقت البيع 30.00 70.00 | استلام نقدية 50.00 20.00 | استلام نقدية 20.00 0.00', 'الحركة: وقت البيع وكل استلام والباقي بعده');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'item_id', x ->> 'qty', x ->> 'total'), ' | ')
               from jsonb_array_elements(ph.open_sale_detail((current_setting('tst.op')::jsonb ->> 'sale_id')::bigint) -> 'lines') x), '10801 2.00 100.00',
              'سطور الفاتورة للإيصال');
select tst.eq((select concat_ws(' ', d ->> 'paid', d ->> 'open_left', jsonb_array_length(d -> 'collections'))
               from ph.sale_follow_detail('sale', (current_setting('tst.op')::jsonb ->> 'sale_id')::bigint) d), '30.00 0.00 2',
              '«متابعة المبيعات»: المدفوع وقت البيع والاستلامات');
select tst.eq((ph.sales_follow('{"kind": "open"}') ->> 'sales_n'), '0', 'مفيش «نقدية غير مسددة» بعد الاستلام');
select tst.eq((select x ->> 'type' from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x
                where x ->> 'no' = current_setting('tst.op')::jsonb ->> 'no'), 'نقدية', 'اتسددت: نقدية في التقرير');
select tst.fails(format($$select ph.open_sale_detail(%s)$$, (select max(id) from ph.sales where open_kind is null)), 'مش من المبيعات الغير مسددة', 'بيعة عادية');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs where path like 'rpc/open_sale%'),
              'rpc/open_sale_collect={sales,unpaid} rpc/open_sale_detail={sales,unpaid} rpc/open_sales_list={sales,unpaid}', 'من شاشة البيع ومن قايمة «مبيعات نقدية لم تسدد»');
rollback;

-- الدفعة 110: «كروت العملاء - نقدا» زي فارما فلاي (IsCashCustomer، «بيانات عميل نقدى»، «تقرير العملاء النقدي»، والعميل في «مبيعات نقدية»)
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price) values (11001, 'CASH CUST TAB', 1, 50);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11001, 'packs', 10, 'unit_cost', 30)));
select tst.eq(concat_ws(' ', ph.receipt_info() ->> 'cash_customers', ph.receipt_info() ->> 'cash_customer_must'), 'false false',
              'العملاء النقدي مقفولين لحد ما المالك يفتحهم من الإعدادات');
-- كارت نقدي جديد من المالك: الخصم والمدينة والبريد
select set_config('tst.cc', ph.save_customer('{"cash": true, "name": "عميل نقدي تجربة", "phones": ["01001112223"], "address": "شارع تجربة",
  "city": " مدينة تجربة ", "email": "cash@example.com", "discount_pct": 5}') ->> 'id', false);
select tst.eq((select concat_ws(' ', is_cash, is_credit, is_delivery, city, email, discount_pct) from ph.customers where id = current_setting('tst.cc')::bigint),
              't f f مدينة تجربة cash@example.com 5.00', 'كارت نقدي: مش آجل ولا توصيل، وخصمه ومدينته وبريده');
select tst.eq((select concat_ws(' ', c ->> 'is_cash', c ->> 'city', c ->> 'email', c ->> 'discount_pct') from ph.customer_card(current_setting('tst.cc')::bigint) c),
              'true مدينة تجربة cash@example.com 5.00', '«بيانات عميل نقدى» بترجع خانات الكارت');
select tst.eq((select is_cash from ph.v_customer_pick where id = current_setting('tst.cc')::bigint), true, 'الاختيار في البيع بيعرف إنه نقدي');
select tst.fails($$select ph.save_customer('{"cash": true, "name": " عميل نقدي تجربة "}')$$, 'هذا الأسم تمت اضافته من قبل', 'نفس الاسم مرتين (رسالة فارما فلاي)');
select tst.fails($$select ph.save_customer('{"cash": true, "name": "عميل بريد غلط", "email": "mail"}')$$, 'البريد الالكترونى مش مظبوط', 'البريد لازم فيه @');
-- عميل آجل بقى نقدي كمان: المنطقة والحدود ماتتمسحش من كارت النقدي، وكارت الآجل بعدها مابيمسحش المدينة
select set_config('tst.cr', ph.save_customer('{"name": "عميل آجل ونقدي", "area": "منطقة تجربة", "credit_limit": 300, "max_ticket": 50}') ->> 'id', false);
select ph.save_customer(jsonb_build_object('id', current_setting('tst.cr')::bigint, 'cash', true, 'name', 'عميل آجل ونقدي', 'address', 'عنوان', 'city', 'مدينة'));
select tst.eq((select concat_ws(' ', is_cash, is_credit, area, credit_limit, max_ticket, city) from ph.customers where id = current_setting('tst.cr')::bigint),
              't t منطقة تجربة 300.00 50.00 مدينة', 'الكارت الآجل اتعلّم نقدي وخاناته فضلت');
select ph.save_customer(jsonb_build_object('id', current_setting('tst.cr')::bigint, 'name', 'عميل آجل ونقدي', 'area', 'منطقة تجربة', 'credit_limit', 300, 'max_ticket', 50));
select tst.eq((select city from ph.customers where id = current_setting('tst.cr')::bigint), 'مدينة', 'كارت الآجل سايب المدينة');
-- الإعدادات: «استخدام العملاء النقدى» و«لازم يتختار»، و«لازم» من غير «استخدام» بيتقفل
select tst.eq((select concat_ws(' ', s ->> 'use_cash_customers', s ->> 'cash_customer_must')
               from ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "use_cash_customers": true, "cash_customer_must": true}') s),
              'true true', 'المالك فتح العملاء النقدي وخلاه إجباري');
select tst.eq(concat_ws(' ', ph.receipt_info() ->> 'cash_customers', ph.receipt_info() ->> 'cash_customer_must'), 'true true', 'شاشة البيع بتعرف');
select tst.eq((select concat_ws(' ', s ->> 'use_cash_customers', s ->> 'cash_customer_must')
               from ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "use_cash_customers": false, "cash_customer_must": true}') s),
              'false false', '«لازم يتختار» بيتقفل مع «استخدام العملاء النقدى»');
select ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "use_cash_customers": true}');
select tst.eq(ph.receipt_info() ->> 'cash_customers', 'true', 'مفتوحين تاني');

select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.save_customer('{"id": %s, "cash": true, "name": "عميل نقدي تجربة", "discount_pct": 9}')$$, current_setting('tst.cc')),
                 'للمالك والمدير بس', 'الصيدلي مايغيرش خصم العميل');
select tst.eq(ph.save_customer(format('{"id": %s, "cash": true, "name": "عميل نقدي تجربة", "address": "شارع تجربة", "city": "مدينة تجربة", "email": "cash@example.com"}',
                                      current_setting('tst.cc'))::jsonb) ->> 'name', 'عميل نقدي تجربة', 'الصيدلي بيعدّل الكارت من غير الخصم');
select tst.eq((select discount_pct::text from ph.customers where id = current_setting('tst.cc')::bigint), '5.00', 'والخصم فضل زي ما هو');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- بيعة نقدية بالعميل النقدي وخصمه من كارته (5% من 100 = 5)
select set_config('tst.cs', ph.post_sale(format('{"client_uuid": "11011011-0000-0000-0000-000000000001", "customer_id": %s, "discount": 5,
  "lines": [{"item_id": 11001, "packs": 2}], "payments": [{"method": "cash", "amount": 95}]}', current_setting('tst.cc'))::jsonb)::text, false);
select tst.fails($$select ph.cash_customers_report()$$, '', 'الكاشير مايشوفش تقرير العملاء');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select concat_ws(' ', customer_id = current_setting('tst.cc')::bigint, total, on_credit, open_kind is null) from ph.sales
               where id = (current_setting('tst.cs')::jsonb ->> 'sale_id')::bigint), 't 95.00 0.00 t', 'بيعة نقدية عليها العميل ومفيش آجل');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'name', x ->> 'sales_n', x ->> 'total', x ->> 'city', x ->> 'discount_pct', x ->> 'last_at' is not null), ' | '
                                 order by x ->> 'sales_n')
               from jsonb_array_elements(ph.cash_customers_report()) x),
              'عميل آجل ونقدي 0 0 مدينة 0.00 f | عميل نقدي تجربة 1 95.00 مدينة تجربة 5.00 t', '«تقرير العملاء النقدي»: مبيعات كل عميل وآخر شرا');
select tst.eq((select x ->> 'sales_n' from jsonb_array_elements(ph.cash_customers_report(jsonb_build_object('from', ph.business_day() + 1))) x
                where x ->> 'name' = 'عميل نقدي تجربة'), '0', 'بفترة: مفيش مبيعات بعد النهارده');
select tst.eq((select x ->> 'kind' || ' ' || coalesce(x ->> 'customer', '') from jsonb_array_elements(ph.sales_follow('{"kind": "all"}') -> 'rows') x
                where x ->> 'no' = current_setting('tst.cs')::jsonb ->> 'no'), 'sale عميل نقدي تجربة', '«متابعة المبيعات» فيها اسم العميل النقدي');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs
                where path in ('rpc/save_customer', 'rpc/card_set_active', 'rpc/cash_customers_report')),
              'rpc/card_set_active={creditcards,hdcards,cashcards,patientcards,wholesalecards,suppliers} rpc/cash_customers_report={cashcards} rpc/save_customer={creditcards,hdcards,cashcards,patientcards,wholesalecards}',
              'من «كروت العملاء ← نقدا»');
rollback;

-- الدفعة 111: «عملاء تابعون» زي فارما فلاي (MayHaveSub، SubCustomers، «رقم / اسم الموظف» في «مبيعات آجلة»، «اسم المشترك» في التصفية)
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price) values (11101, 'SUB CUST TAB', 1, 40);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11101, 'packs', 10, 'unit_cost', 20)));
select set_config('tst.sc', ph.save_customer('{"name": "شركة تجربة", "subs": true}') ->> 'id', false);
select set_config('tst.sd', ph.save_customer('{"name": "عميل آجل عادي"}') ->> 'id', false);
select tst.eq((select concat_ws(' ', has_subs, is_credit) from ph.customers where id = current_setting('tst.sc')::bigint), 't t', '«تطبيق أعضاء تابعون» اتعلّم');
select tst.eq((select concat_ws(' ', c ->> 'has_subs', c ->> 'subs_n') from ph.customer_card(current_setting('tst.sc')::bigint) c), 'true 0', 'الكارت بيرجّع العلامة وعدد الموظفين');
select tst.eq((select has_subs from ph.v_customer_pick where id = current_setting('tst.sc')::bigint), true, 'شباك «مبيعات آجلة» بيعرف');
select ph.save_customer(jsonb_build_object('id', current_setting('tst.sc')::bigint, 'name', 'شركة تجربة'));
select tst.eq((select has_subs from ph.customers where id = current_setting('tst.sc')::bigint), true, 'من غير "subs" العلامة زي ما هي');
-- «عملاء تابعون»: رقم العامل واسمه
select ph.save_customer_sub(jsonb_build_object('customer_id', current_setting('tst.sc')::bigint, 'no', '101', 'name', 'موظف تجربة أول'));
select tst.fails(format($$select ph.save_customer_sub('{"customer_id": %s, "no": "101", "name": "موظف تاني"}')$$, current_setting('tst.sc')),
                 'رقم الموظف 101 متسجل لـ «موظف تجربة أول»', 'نفس الرقم لموظفين');
select tst.fails(format($$select ph.save_customer_sub('{"customer_id": %s, "no": "109", "name": " "}')$$, current_setting('tst.sc')), 'اكتب اسم الموظف', 'الاسم لازم');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.s2', ph.save_customer_sub(jsonb_build_object('customer_id', current_setting('tst.sc')::bigint, 'no', '102', 'name', 'موظف تجربة تاني')) ->> 'id', false);
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.save_customer_sub('{"customer_id": %s, "name": "موظف الكاشير"}')$$, current_setting('tst.sc')), '', 'الكاشير مايضيفش موظفين');
-- بيعة آجلة بالرقم بس: الاسم من القايمة، وموظف جديد بيتسجل في القايمة لوحده
select set_config('tst.q1', ph.post_sale(format('{"client_uuid": "11111111-0000-0000-0000-000000000001", "customer_id": %s, "sub_no": " 101 ",
  "lines": [{"item_id": 11101, "packs": 1}]}', current_setting('tst.sc'))::jsonb)::text, false);
select tst.eq(concat_ws(' ', current_setting('tst.q1')::jsonb ->> 'sub_no', current_setting('tst.q1')::jsonb ->> 'sub_name', current_setting('tst.q1')::jsonb ->> 'on_credit'),
              '101 موظف تجربة أول 40.00', 'الرقم جاب الاسم، والفاتورة آجل');
select ph.post_sale(format('{"client_uuid": "11111111-0000-0000-0000-000000000002", "customer_id": %s, "sub_no": "103", "sub_name": "موظف جديد",
  "lines": [{"item_id": 11101, "packs": 2}]}', current_setting('tst.sc'))::jsonb);
select ph.post_sale(format('{"client_uuid": "11111111-0000-0000-0000-000000000003", "customer_id": %s, "sub_name": "موظف حر",
  "lines": [{"item_id": 11101, "packs": 1}]}', current_setting('tst.sd'))::jsonb);
select tst.fails($$select ph.post_sale('{"client_uuid": "11111111-0000-0000-0000-000000000004", "sub_no": "5", "lines": [{"item_id": 11101, "packs": 1}],
  "payments": [{"method": "cash", "amount": 40}]}')$$, 'رقم واسم الموظف بيتكتبوا مع عميل آجل', 'الموظف من غير عميل');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11111111-0000-0000-0000-000000000005", "customer_id": %s, "sub_name": "%s",
  "lines": [{"item_id": 11101, "packs": 1}]}')$$, current_setting('tst.sc'), repeat('x', 61)), 'اسم الموظف: 60 حرف بالكتير', 'الاسم طويل');
select tst.eq((select string_agg(concat_ws(':', ext_no, name), ' ' order by ext_no) from ph.customer_subs where customer_id = current_setting('tst.sc')::bigint),
              '101:موظف تجربة أول 102:موظف تجربة تاني 103:موظف جديد', 'الموظف الجديد اتسجل في قايمة الشركة');
select tst.eq((select count(*)::int from ph.customer_subs where customer_id = current_setting('tst.sd')::bigint), 0, 'العميل من غير «تطبيق أعضاء تابعون»: مفيش تسجيل');
select tst.fails(format($$update ph.sale_subs set sub_name = 'تاني' where sale_id = %s$$, current_setting('tst.q1')::jsonb ->> 'sale_id'), '', 'موظف الفاتورة مايتعدّلش');
-- القايمة: مبيعات كل موظف (الكاشير من غير مبالغ)، والمكتوبين على الفواتير ومش في القايمة
select tst.eq((select string_agg(concat_ws(' ', x ->> 'no', x ->> 'sales_n', x ->> 'total'), ' | ' order by x ->> 'no')
               from jsonb_array_elements(ph.customer_subs_list(current_setting('tst.sc')::bigint) -> 'rows') x), '101 1 | 102 0 | 103 1', 'الكاشير بيشوف الأسماء والعدد بس');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'no', x ->> 'name', x ->> 'sales_n', x ->> 'total', x ->> 'last_at' is not null), ' | ' order by x ->> 'no')
               from jsonb_array_elements(ph.customer_subs_list(current_setting('tst.sc')::bigint) -> 'rows') x),
              '101 موظف تجربة أول 1 40.00 t | 102 موظف تجربة تاني 0 0 f | 103 موظف جديد 1 80.00 t', '«عملاء تابعون»: مبيعات كل موظف');
select tst.eq((select concat_ws(' ', x ->> 'id' is null, x ->> 'name', x ->> 'sales_n')
               from jsonb_array_elements(ph.customer_subs_list(current_setting('tst.sd')::bigint) -> 'rows') x), 't موظف حر 1', 'موظف مكتوب على الفاتورة ومش في القايمة');
select ph.save_customer_sub(jsonb_build_object('id', current_setting('tst.s2')::bigint, 'active', false));
select tst.eq((select concat_ws(' ', x ->> 'name', x ->> 'active') from jsonb_array_elements(ph.customer_subs_list(current_setting('tst.sc')::bigint) -> 'rows') x
                where x ->> 'no' = '102'), 'موظف تجربة تاني false', 'الحذف = محذوف ويرجع');
select tst.eq((select concat_ws(' ', c ->> 'has_subs', c ->> 'subs_n') from ph.customer_card(current_setting('tst.sc')::bigint) c), 'true 2', 'العدد من غير المحذوف');
-- «تصفية مبيعات أجلة»: «اسم المشترك»، و«متابعة المبيعات»: الموظف على الفاتورة
select tst.eq((select string_agg(coalesce(x ->> 'sub', '-'), ' | ' order by (x ->> 'doc_id')::bigint)
               from jsonb_array_elements(ph.customer_unsettled(current_setting('tst.sc')::bigint) -> 'rows') x), 'موظف تجربة أول · 101 | موظف جديد · 103', '«اسم المشترك»');
select tst.eq((select concat_ws(' ', d ->> 'sub_no', d ->> 'sub_name') from ph.sale_follow_detail('sale', (current_setting('tst.q1')::jsonb ->> 'sale_id')::bigint) d),
              '101 موظف تجربة أول', 'تفاصيل الفاتورة فيها الموظف');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs where path in ('rpc/customer_subs_list', 'rpc/save_customer_sub')),
              'rpc/customer_subs_list={creditcards,sales} rpc/save_customer_sub={creditcards}', 'من «كروت العملاء ← آجلون» وشاشة البيع');
rollback;

-- الدفعة 112: «جدولة المديونية» و«اقساط مستحقة على العملاء» زي فارما فلاي (CreditInstallments)، و«تقسيط تلقائي» و«عليه قسط مستحق» في البيع
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price) values (11201, 'INST TAB', 1, 100);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11201, 'packs', 20, 'unit_cost', 60)));
select set_config('tst.ic', ph.save_customer('{"name": "عميل أقساط تجربة"}') ->> 'id', false);
select set_config('tst.icash', ph.save_customer('{"cash": true, "name": "عميل نقدي أقساط"}') ->> 'id', false);
select ph.post_sale(format('{"client_uuid": "11211211-0000-0000-0000-000000000001", "customer_id": %s, "lines": [{"item_id": 11201, "packs": 3}]}', current_setting('tst.ic'))::jsonb);
select tst.eq((select concat_ws(' ', s ->> 'balance', s ->> 'total', s ->> 'unscheduled', jsonb_array_length(s -> 'rows'), s ->> 'can_edit')
               from ph.customer_schedule(current_setting('tst.ic')::bigint) s), '300.00 0 300.00 0 true', '«جدولة المديونية» فاضية: كل المديونية من غير جدولة');
-- «تقسيط تلقائي»: يحسب من غير ما يحفظ، والكسور على آخر قسط
select tst.eq((select string_agg(x ->> 'amount', ' ' order by o) from jsonb_array_elements(ph.split_installments(jsonb_build_object('customer_id', current_setting('tst.ic')::bigint,
                 'count', 3, 'first_due', ph.business_day() + 30, 'preview', true)) -> 'rows') with ordinality t(x, o)), '100.00 100.00 100.00', 'تقسيم الـ300 على 3');
select tst.eq((select string_agg(x ->> 'amount', ' ' order by o) from jsonb_array_elements(ph.split_installments(jsonb_build_object('customer_id', current_setting('tst.ic')::bigint,
                 'count', 3, 'total', 100, 'first_due', ph.business_day() + 30, 'preview', true)) -> 'rows') with ordinality t(x, o)), '33.33 33.33 33.34', 'الكسور على آخر قسط');
select tst.eq((select count(*)::int from ph.customer_installments where customer_id = current_setting('tst.ic')::bigint), 0, 'المعاينة مابتحفظش');
select ph.split_installments(jsonb_build_object('customer_id', current_setting('tst.ic')::bigint, 'count', 2, 'first_due', date '2031-01-31', 'every', 'month'));
select tst.eq((select string_agg(due_on || ':' || amount, ' ' order by due_on) from ph.customer_installments where customer_id = current_setting('tst.ic')::bigint),
              '2031-01-31:150.00 2031-02-28:150.00', 'قسطين كل شهر (آخر الشهر بيفضل آخر الشهر)');
select tst.eq((select concat_ws(' ', s ->> 'total', s ->> 'unscheduled') from ph.customer_schedule(current_setting('tst.ic')::bigint) s), '300.00 0.00', 'مجموع الاقساط = المديونية');
select tst.fails(format($$select ph.split_installments('{"customer_id": %s, "count": 2, "first_due": "%s"}')$$, current_setting('tst.ic'), ph.business_day() + 30),
                 'مفيش مديونية من غير جدولة', 'كل المديونية متجدولة');
select tst.fails(format($$select ph.split_installments('{"customer_id": %s, "count": 0, "total": 50, "first_due": "%s"}')$$, current_setting('tst.ic'), ph.business_day() + 30),
                 'عدد الأقساط من 1 لـ 120', 'عدد الأقساط');
-- «بيانات قسط»: قسط فات ميعاده
select set_config('tst.i1', ph.save_installment(jsonb_build_object('customer_id', current_setting('tst.ic')::bigint, 'due_on', ph.business_day() - 5, 'amount', 50)) ->> 'id', false);
select tst.eq((select concat_ws(' ', x ->> 'amount', x ->> 'late_days', x ->> 'collected') from jsonb_array_elements(ph.customer_schedule(current_setting('tst.ic')::bigint) -> 'rows') x
                where x ->> 'id' = current_setting('tst.i1')), '50.00 5 false', 'متأخر 5 أيام');
select tst.eq((select concat_ws(' ', inst_late, inst_late_amount, inst_first_due = ph.business_day() - 5) from ph.v_customer_pick where id = current_setting('tst.ic')::bigint),
              '1 50.00 t', 'شباك «مبيعات آجلة» بيعرف إن عليه قسط مستحق');
select tst.eq((select concat_ws(' ', r ->> 'n', r ->> 'total', r -> 'rows' -> 0 ->> 'name', r -> 'rows' -> 0 ->> 'late_days') from ph.installments_due() r), '1 50.00 عميل أقساط تجربة 5',
              '«اقساط مستحقة على العملاء» لحد النهارده');
select tst.eq((select concat_ws(' ', r ->> 'n', r ->> 'total') from ph.installments_due(jsonb_build_object('to', '2031-02-01', 'customer_id', current_setting('tst.ic')::bigint)) r),
              '2 200.00', 'لحد تاريخ ولعميل واحد');
-- «اتحصل» ويرجع
select ph.save_installment(jsonb_build_object('id', current_setting('tst.i1')::bigint, 'collected', true));
select tst.eq((select concat_ws(' ', collected, paid_on = ph.business_day()) from ph.customer_installments where id = current_setting('tst.i1')::bigint), 't t', 'اتحصل النهارده');
select tst.eq((select inst_late from ph.v_customer_pick where id = current_setting('tst.ic')::bigint), 0, 'المتحصل مش مستحق');
select tst.eq((select (r ->> 'n')::int from ph.installments_due() r), 0, 'ولا في التقرير');
select tst.eq((select concat_ws(' ', s ->> 'total', s ->> 'collected_total') from ph.customer_schedule(current_setting('tst.ic')::bigint) s), '300.00 50.00', 'المتحصل لوحده');
select ph.save_installment(jsonb_build_object('id', current_setting('tst.i1')::bigint, 'collected', false));
select tst.eq((select concat_ws(' ', collected, paid_on is null) from ph.customer_installments where id = current_setting('tst.i1')::bigint), 'f t', 'رجع لسه');
select tst.fails(format($$select ph.save_installment('{"customer_id": %s, "due_on": "2031-03-01", "amount": 0}')$$, current_setting('tst.ic')), 'قيمة القسط لازم أكبر من صفر', 'قيمة صفر');
select tst.fails(format($$select ph.save_installment('{"customer_id": %s, "amount": 10}')$$, current_setting('tst.ic')), 'اكتب تاريخ الاستحقاق', 'من غير تاريخ');
select tst.fails(format($$select ph.save_installment('{"customer_id": %s, "due_on": "2031-03-01", "amount": 12.345}')$$, current_setting('tst.ic')), 'بالقرش بس', 'تلات أرقام بعد العلامة');
select tst.fails(format($$select ph.save_installment('{"customer_id": %s, "due_on": "2031-03-01", "amount": 10}')$$, current_setting('tst.icash')), 'اختار عميل آجل', 'العميل النقدي مالوش جدولة');
-- الصيدلي: بيشوف ومابيعدّلش، والكاشير: الشباك بس
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select s ->> 'can_edit' from ph.customer_schedule(current_setting('tst.ic')::bigint) s), 'false', 'الصيدلي بيشوف الجدولة');
select tst.fails(format($$select ph.save_installment('{"customer_id": %s, "due_on": "2031-03-01", "amount": 10}')$$, current_setting('tst.ic')), '', 'الصيدلي مايضيفش قسط');
select tst.eq((select (r ->> 'n')::int from ph.split_installments(jsonb_build_object('customer_id', current_setting('tst.ic')::bigint, 'count', 2, 'total', 10,
                 'first_due', ph.business_day() + 30, 'preview', true)) r), 2, 'المعاينة مسموحة');
select tst.fails(format($$select ph.split_installments('{"customer_id": %s, "count": 2, "total": 10, "first_due": "%s"}')$$, current_setting('tst.ic'), ph.business_day() + 30),
                 '', 'الحفظ لأ');
select tst.eq((select (r ->> 'n')::int from ph.installments_due() r), 1, 'الصيدلي بيشوف التقرير');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.customer_schedule(%s)$$, current_setting('tst.ic')), '', 'الكاشير مايفتحش الجدولة');
select tst.eq((select inst_late from ph.v_customer_pick where id = current_setting('tst.ic')::bigint), 1, 'بس شباك البيع بيقوله');
select tst.fails(format($$insert into ph.customer_installments (customer_id, due_on, amount) values (%s, '2031-03-01', 5)$$, current_setting('tst.ic')), '', 'الجدول للقراية بس');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.delete_installment(current_setting('tst.i1')::bigint);
select tst.fails(format($$select ph.delete_installment(%s)$$, current_setting('tst.i1')), 'القسط ده مش موجود', 'اتحذف');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs
                where path in ('rpc/customer_schedule', 'rpc/save_installment', 'rpc/delete_installment', 'rpc/split_installments', 'rpc/installments_due')),
              'rpc/customer_schedule={creditcards} rpc/delete_installment={creditcards} rpc/installments_due={creditcards} rpc/save_installment={creditcards} rpc/split_installments={creditcards}',
              'من «كروت العملاء ← آجلون»');
rollback;

-- الدفعة 113: «نسبة التحمل» قبل وبعد الخصم، «متغيرة»، و«اضافة قيمة ثابتة لكل المبيعات» (الدمغة) زي فارما فلاي
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price) values (11301, 'COVER TAB', 1, 100);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11301, 'packs', 20, 'unit_cost', 60)));
select set_config('tst.vc', ph.save_customer('{"name": "شركة تحمل تجربة", "pay_before": 10, "pay_after": 20, "fixed_fee": 1.5, "pay_variable": true}') ->> 'id', false);
select tst.eq((select concat_ws(' ', c ->> 'pay_before', c ->> 'pay_after', c ->> 'fixed_fee', c ->> 'pay_variable') from ph.customer_card(current_setting('tst.vc')::bigint) c),
              '10.00 20.00 1.50 true', 'الكارت: نسبة التحمل قبل وبعد الخصم والدمغة و«متغيرة»');
select tst.eq((select concat_ws(' ', pay_before, pay_after, fixed_fee, pay_variable) from ph.v_customer_pick where id = current_setting('tst.vc')::bigint),
              '10.00 20.00 1.50 t', 'شباك البيع بيعرفهم');
select tst.fails(format($$select ph.save_customer('{"id": %s, "name": "شركة تحمل تجربة", "pay_after": 120}')$$, current_setting('tst.vc')), 'نسبة التحمل من 0 لـ 100', 'نسبة فوق 100');
select tst.fails(format($$select ph.save_customer('{"id": %s, "name": "شركة تحمل تجربة", "fixed_fee": 20000}')$$, current_setting('tst.vc')), 'القيمة الثابتة لكل مبيعة', 'دمغة كبيرة');
-- بيعة آجلة: 100 قبل الخصم، خصم 10، دمغة 1.50 → الإجمالي 91.50، والمريض دفع 30، والباقي على الحساب
select set_config('tst.vs', ph.post_sale(format('{"client_uuid": "11311311-0000-0000-0000-000000000001", "customer_id": %s, "fee": 1.5, "discount": 10,
   "lines": [{"item_id": 11301, "packs": 1}], "payments": [{"method": "cash", "amount": 30}]}', current_setting('tst.vc'))::jsonb)::text, false);
select tst.eq((select concat_ws(' ', current_setting('tst.vs')::jsonb ->> 'total', current_setting('tst.vs')::jsonb ->> 'fee', current_setting('tst.vs')::jsonb ->> 'on_credit')),
              '91.50 1.50 61.50', 'الدمغة فوق القيمة بعد الخصم، واللي مااتدفعش على الحساب');
select tst.eq((select concat_ws(' ', subtotal, discount, fee, total, paid, on_credit) from ph.sales where id = (current_setting('tst.vs')::jsonb ->> 'sale_id')::bigint),
              '100.00 10.00 1.50 91.50 30.00 61.50', 'الفاتورة بالدمغة');
select tst.eq((select amount from ph.party_ledger where doc_type = 'sale' and doc_id = (current_setting('tst.vs')::jsonb ->> 'sale_id')::bigint), 61.50::numeric, 'حساب الشركة');
select tst.eq((select d ->> 'fee' from ph.sale_follow_detail('sale', (current_setting('tst.vs')::jsonb ->> 'sale_id')::bigint) d), '1.50', 'تفاصيل الفاتورة فيها الدمغة');
select tst.eq((select r ->> 'fee' from ph.post_sale(format('{"client_uuid": "11311311-0000-0000-0000-000000000001", "customer_id": %s, "fee": 1.5,
   "lines": [{"item_id": 11301, "packs": 1}]}', current_setting('tst.vc'))::jsonb) r), '1.50', 'نفس الفاتورة تاني بترجع الدمغة');
-- الكارت اتغيّر من ساعة ما الشباك حسب: بنقول
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11311311-0000-0000-0000-000000000002", "customer_id": %s, "fee": 2, "lines": [{"item_id": 11301, "packs": 1}]}')$$,
                 current_setting('tst.vc')), 'الدمغة على العميل اتغيّرت (1.50 دلوقتي)', 'دمغة غير الكارت');
-- بيع نقدي لنفس العميل (من غير fee): مالوش دمغة
select tst.eq((select concat_ws(' ', r ->> 'total', r ->> 'fee') from ph.post_sale(format('{"client_uuid": "11311311-0000-0000-0000-000000000003", "customer_id": %s,
   "lines": [{"item_id": 11301, "packs": 1}], "payments": [{"method": "cash", "amount": 100}]}', current_setting('tst.vc'))::jsonb) r), '100.00 0', 'النقدي مالوش دمغة');
select tst.eq((select ok from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط'), true, 'الإجمالي = السطور − الخصم + الدمغة');
-- الصيدلي: بيحفظ الكارت من غيرهم، ومايغيّرهمش
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select ph.save_customer(format('{"id": %s, "name": "شركة تحمل تجربة 2"}', current_setting('tst.vc'))::jsonb);
select tst.eq((select concat_ws(' ', name, pay_before, pay_after, fixed_fee, pay_variable) from ph.customers where id = current_setting('tst.vc')::bigint),
              'شركة تحمل تجربة 2 10.00 20.00 1.50 t', 'الصيدلي غيّر الاسم بس');
select tst.fails(format($$select ph.save_customer('{"id": %s, "name": "شركة تحمل تجربة", "pay_after": 25}')$$, current_setting('tst.vc')), 'للمالك والمدير بس', 'الصيدلي مايغيّرش نسبة التحمل');
select tst.fails(format($$select ph.save_customer('{"id": %s, "name": "شركة تحمل تجربة", "pay_variable": false}')$$, current_setting('tst.vc')), 'للمالك والمدير بس', 'ولا «متغيرة»');
select ph.save_customer(format('{"id": %s, "name": "شركة تحمل تجربة", "pay_after": 20, "fixed_fee": 1.50}', current_setting('tst.vc'))::jsonb);
select tst.eq((select name from ph.customers where id = current_setting('tst.vc')::bigint), 'شركة تحمل تجربة', 'نفس القيم من الصيدلي مش تغيير');
reset role;
rollback;
-- الدفعة 114: كارت عميل التوصيل زي فارما فلاي «حساب جديد» (اللقب، المبنى، الشارع، المنطقة، الدور، الشقة، معلومات اخرى، خصم،
-- «تمكين العميل من الشراء نقدا»)
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.hd', ph.save_customer('{"delivery": true, "name": "عميل توصيل تجربة", "title": "أستاذ", "building": "12", "street": "شارع التجربة",
   "area": "حي التجربة", "floor": "3", "flat": "5", "address": "جنب الصيدلية", "phones": ["01011223344"], "discount_pct": 5, "cash_ok": true}') ->> 'id', false);
select tst.eq((select concat_ws('|', c ->> 'title', c ->> 'building', c ->> 'street', c ->> 'area', c ->> 'floor', c ->> 'flat', c ->> 'address', c ->> 'discount_pct', c ->> 'is_delivery', c ->> 'is_cash', c ->> 'is_credit')
               from ph.customer_card(current_setting('tst.hd')::bigint) c),
              'أستاذ|12|شارع التجربة|حي التجربة|3|5|جنب الصيدلية|5.00|true|true|false', 'الكارت: العنوان المفصّل والخصم و«تمكين العميل من الشراء نقدا»');
select tst.eq((select count(*) from ph.v_customer_pick where id = current_setting('tst.hd')::bigint and is_cash), 1::bigint, 'بيتختار في «مبيعات نقدية»');
-- حد الأجل وشروط التعاقد مش في كارت التوصيل: الحفظ مابيلمسهمش
update ph.customers set credit_limit = 500, terms = 'شروط قديمة' where id = current_setting('tst.hd')::bigint;
select ph.save_customer(format('{"id": %s, "delivery": true, "name": "عميل توصيل تجربة", "title": "", "building": "14", "street": "شارع التجربة", "area": "حي التجربة",
   "floor": "", "flat": "", "address": "", "phones": ["01011223344"], "cash_ok": false}', current_setting('tst.hd'))::jsonb);
select tst.eq((select concat_ws('|', coalesce(title, '-'), building, coalesce(floor, '-'), coalesce(address, '-'), is_cash, credit_limit, terms, discount_pct) from ph.customers where id = current_setting('tst.hd')::bigint),
              '-|14|-|-|f|500.00|شروط قديمة|5.00', 'شيل العلامة بيشيله من النقدي، والحدود والخصم زي ما هما');
-- كارت آجل عادي مابيبعتش «cash_ok»: النقدي بتاعه زي ما هو
select set_config('tst.cc', ph.save_customer('{"cash": true, "name": "عميل نقدي وتوصيل"}') ->> 'id', false);
select ph.save_customer(format('{"id": %s, "delivery": true, "name": "عميل نقدي وتوصيل", "building": "1"}', current_setting('tst.cc'))::jsonb);
select tst.eq((select concat_ws(' ', is_cash, is_delivery) from ph.customers where id = current_setting('tst.cc')::bigint), 't t', 'من غير cash_ok النقدي بيفضل');
select tst.fails(format($$select ph.save_customer('{"id": %s, "delivery": true, "name": "عميل توصيل تجربة", "building": "123456789012345678901"}')$$, current_setting('tst.hd')),
                 'رقم المبنى والدور والشقة', 'رقم مبنى طويل');
-- الصيدلي: بيعدّل العنوان، ومايغيّرش الخصم
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select ph.save_customer(format('{"id": %s, "delivery": true, "name": "عميل توصيل تجربة", "building": "14", "street": "شارع تاني", "floor": "2"}', current_setting('tst.hd'))::jsonb);
select tst.eq((select concat_ws(' ', street, floor, discount_pct) from ph.customers where id = current_setting('tst.hd')::bigint), 'شارع تاني 2 5.00', 'الصيدلي عدّل العنوان');
select tst.fails(format($$select ph.save_customer('{"id": %s, "delivery": true, "name": "عميل توصيل تجربة", "discount_pct": 9}')$$, current_setting('tst.hd')), 'للمالك والمدير بس', 'الصيدلي مايغيّرش الخصم');
reset role;
rollback;
-- الدفعة 115: «توصيل طلبات» زي فارما فلاي (frmPOSHD: عميل توصيل، مندوب، «المبلغ المتوقع دفعه» و«النقد المنصرف كباقى») و«مبيعات توصيل لم تسلم»
-- (frmPOSHDPending: «اتمام التوصيل»، «تغيير العميل»، «تغيير مندوب التوصيل»)، والتوصيل في «متابعة المبيعات» و«تقرير المبيعات» و«المبيعات الشهرية»
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price) values (11501, 'DELIVERY TAB', 1, 100);
create temp table hd_t as select (select account_id from ph.payment_methods where code = 'cash') as acc;
grant select on hd_t to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11501, 'packs', 20, 'unit_cost', 60)));
select set_config('tst.b1', ph.emp_save('{"kind": "delivery", "name": "مندوب توصيل أول", "phones": ["01022223333"]}') ->> 'id', false);
select set_config('tst.b2', ph.emp_save('{"kind": "delivery", "name": "مندوب توصيل تاني"}') ->> 'id', false);
select set_config('tst.h1', ph.save_customer('{"delivery": true, "name": "عميل توصيل أول", "title": "أستاذ", "building": "7", "street": "شارع التجربة",
   "area": "حي التجربة", "floor": "3", "flat": "5", "phones": ["01011112222"]}') ->> 'id', false);
select set_config('tst.h2', ph.save_customer('{"delivery": true, "name": "عميل توصيل تاني", "street": "شارع تاني"}') ->> 'id', false);
select set_config('tst.hc', ph.save_customer('{"name": "عميل آجل مش توصيل"}') ->> 'id', false);
select tst.eq((select concat_ws(' ', is_delivery, is_credit, building, street) from ph.v_customer_pick where id = current_setting('tst.h1')::bigint),
              't f 7 شارع التجربة', 'شباك «توصيل طلبات» بيعرف عميل التوصيل وعنوانه');
-- «أقصى نسبة خصم على مبيعات التوصيل»
select tst.eq((select s ->> 'hd_max_discount' from ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "hd_max_discount": "7"}') s),
              '7.00', 'المالك حط حد خصم التوصيل');
select tst.eq(ph.receipt_info() ->> 'hd_max_discount', '7.00', 'شاشة البيع بتعرفه');
select tst.fails($$select ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "hd_max_discount": "120"}')$$,
                 'لا يمكن ادخال نسبة خصم اكبر من 100%', 'أكبر من 100 (رسالة فارما فلاي)');
select tst.eq((select s ->> 'hd_max_discount' from ph.save_settings('{"pharmacy_name": "صيدلية تجربة", "backup_dirs": ["D:\\AgzaBackups"], "hd_max_discount": ""}') s) is null,
              true, 'فاضي = زي حد المبيعات');

select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select string_agg(concat_ws(' ', x ->> 'name', x ->> 'out', x -> 'phones' ->> 0), ' | ' order by x ->> 'name') from jsonb_array_elements(ph.delivery_boys()) x),
              'مندوب توصيل أول 0 01022223333 | مندوب توصيل تاني 0', 'المندوبين للشباك (الكاشير كمان)');
select tst.fails($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000001", "open_kind": "delivery", "expected": 200,
   "lines": [{"item_id": 11501, "packs": 2}]}')$$, 'يجب اختيار عميل أولا', 'من غير عميل (رسالة فارما فلاي)');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000002", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": 200, "lines": [{"item_id": 11501, "packs": 2}]}')$$, current_setting('tst.hc'), current_setting('tst.b1')), 'مش عميل توصيل', 'عميل آجل');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000003", "open_kind": "delivery", "customer_id": %s,
   "expected": 200, "lines": [{"item_id": 11501, "packs": 2}]}')$$, current_setting('tst.h1')), 'اختار مندوب التوصيل', 'من غير مندوب');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000004", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": 150, "lines": [{"item_id": 11501, "packs": 2}]}')$$, current_setting('tst.h1'), current_setting('tst.b1')),
                 'المبلغ المتوقع دفعه يجب ان يكون اكبر من او يساوي الاجمالي', 'المتوقع أقل من الفاتورة (رسالة فارما فلاي)');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000005", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": "ميتين", "lines": [{"item_id": 11501, "packs": 2}]}')$$, current_setting('tst.h1'), current_setting('tst.b1')),
                 'اكتب المبلغ المتوقع دفعه أرقام بس', 'المتوقع أرقام');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000006", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": 200, "lines": [{"item_id": 11501, "packs": 2}], "payments": [{"method": "cash", "amount": 200}]}')$$,
                 current_setting('tst.h1'), current_setting('tst.b1')), 'مفيش دفع دلوقتي', 'التوصيل بيتحاسب لما المندوب يرجع');
-- علبتين = 200، خصم 10، والعميل هيدفع 200: الفكة 10 بتطلع مع المندوب من الدرج
select set_config('tst.d1', ph.post_sale(format('{"client_uuid": "11511511-0000-0000-0000-000000000010", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": "200", "discount": 10, "lines": [{"item_id": 11501, "packs": 2}]}', current_setting('tst.h1'), current_setting('tst.b1'))::jsonb)::text, false);
select tst.eq(concat_ws(' ', current_setting('tst.d1')::jsonb ->> 'total', current_setting('tst.d1')::jsonb ->> 'unpaid', current_setting('tst.d1')::jsonb ->> 'expected',
                        current_setting('tst.d1')::jsonb ->> 'change_out', current_setting('tst.d1')::jsonb ->> 'boy'),
              '190.00 190.00 200 10.00 مندوب توصيل أول', 'الفاتورة كلها مع المندوب، والفكة 10');
select tst.eq((select concat_ws(' ', r ->> 'repeat', r ->> 'expected', r ->> 'change_out') from ph.post_sale(format('{"client_uuid": "11511511-0000-0000-0000-000000000010",
   "open_kind": "delivery", "customer_id": %s, "delivery_boy_id": %s, "expected": "200", "discount": 10, "lines": [{"item_id": 11501, "packs": 2}]}',
   current_setting('tst.h1'), current_setting('tst.b1'))::jsonb) r), 'true 200.00 10.00', 'نفس الفاتورة تاني بترجع المتوقع والفكة');
select tst.eq((select x ->> 'out' from jsonb_array_elements(ph.delivery_boys()) x where x ->> 'id' = current_setting('tst.b1')), '1', 'المندوب معاه طلب برّه');
select tst.eq((select string_agg(concat_ws('|', x ->> 'no', x ->> 'total', x ->> 'expected', x ->> 'change_out', x ->> 'title', x ->> 'customer', x ->> 'address', x ->> 'phone', x ->> 'boy'), ' ')
               from jsonb_array_elements(ph.delivery_list()) x),
              concat_ws('|', current_setting('tst.d1')::jsonb ->> 'no', '190.00', '200.00', '10.00', 'أستاذ', 'عميل توصيل أول', '7 شارع التجربة · الدور 3 · شقة 5 · حي التجربة',
                        '01011112222', 'مندوب توصيل أول'), '«مبيعات توصيل لم تسلم»: الطلب بعنوانه ومندوبه');
select tst.eq((select concat_ws(' ', d ->> 'boy', jsonb_array_length(d -> 'lines'), d -> 'lines' -> 0 ->> 'item_id', d -> 'phones' ->> 0)
               from ph.delivery_detail((current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint) d), 'مندوب توصيل أول 1 11501 01011112222', 'أصناف الطلب للجدول التاني والإيصال');
select tst.eq(jsonb_array_length(ph.open_sales_list('{"kind": "cashier"}')) + jsonb_array_length(ph.open_sales_list('{"kind": "partial"}')), 0, 'التوصيل مش في «المبيعات المحفوظة» ولا الكاشير');
select tst.fails(format($$select ph.open_sale_collect('{"client_uuid": "11511511-0000-0000-0000-000000000011", "sale_id": %s, "amount": "190"}')$$,
                 current_setting('tst.d1')::jsonb ->> 'sale_id'), 'دي بيعة توصيل', 'بيتقفل من «اتمام التوصيل» بس');
-- «تغيير العميل» و«تغيير مندوب التوصيل»
select tst.fails(format($$select ph.delivery_change('{"sale_id": %s, "customer_id": %s}')$$, current_setting('tst.d1')::jsonb ->> 'sale_id', current_setting('tst.hc')),
                 'اختار عميل توصيل', 'عميل آجل مايبقاش عميل الطلب');
select tst.eq((select concat_ws(' ', r ->> 'customer', r ->> 'boy') from ph.delivery_change(jsonb_build_object('sale_id', (current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint,
                 'customer_id', current_setting('tst.h2')::bigint, 'boy_id', current_setting('tst.b2')::integer)) r), 'عميل توصيل تاني مندوب توصيل تاني', 'العميل والمندوب اتغيّروا');
select tst.eq((select string_agg(x ->> 'name' || ' ' || (x ->> 'out'), ' | ' order by x ->> 'name') from jsonb_array_elements(ph.delivery_boys()) x),
              'مندوب توصيل أول 0 | مندوب توصيل تاني 1', 'الطلب بقى مع المندوب التاني');

select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select ok from ph.health_check() where check_name = 'حساب مبيعات التوصيل مظبوط'), true, 'الفكة طلعت والفاتورة لسه مع المندوب');
select tst.eq((select ok from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط'), true, 'المدفوع + الآجل + الغير مسدد = الإجمالي');
select tst.eq(concat_ws(' ', ph.sales_follow('{"kind": "delivery"}') ->> 'sales_n', ph.sales_follow('{"kind": "delivery"}') ->> 'deliv_left',
                        ph.sales_follow('{"kind": "open"}') ->> 'sales_n'), '1 190.00 0', '«متابعة المبيعات»: «توصيل الطلبات» واللي لسه مع المندوب، ومش «غير مسددة»');
select tst.eq((select concat_ws(' ', x ->> 'delivery', x ->> 'boy', x ->> 'deliv_left') from jsonb_array_elements(ph.sales_follow('{"kind": "delivery"}') -> 'rows') x),
              'true مندوب توصيل تاني 190.00', 'الصف فيه المندوب');
select tst.eq(concat_ws(' ', ph.sales_follow(jsonb_build_object('kind', 'all', 'boy_id', current_setting('tst.b2')::integer)) ->> 'sales_n',
                        ph.sales_follow(jsonb_build_object('kind', 'all', 'boy_id', current_setting('tst.b1')::integer)) ->> 'sales_n'), '1 0',
              'من كارت المندوب: فواتيره بس');
select tst.eq((select concat_ws(' ', d ->> 'delivery', d ->> 'boy', d ->> 'expected', d ->> 'change_out', d ->> 'delivered_at' is null)
               from ph.sale_follow_detail('sale', (current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint) d), 'true مندوب توصيل تاني 200.00 10.00 t', 'تفاصيل الفاتورة');
select tst.eq((select concat_ws(' ', x ->> 'type', x ->> 'boy', x ->> 'remaining') from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x where x ->> 'no' = current_setting('tst.d1')::jsonb ->> 'no'),
              'توصيل مندوب توصيل تاني 190.00', '«تقرير المبيعات»: النوع توصيل، و«مندوب التوصيل»، والباقى مع المندوب');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_sales('{"delivery": false}') -> 'rows') x where x ->> 'no' = current_setting('tst.d1')::jsonb ->> 'no'), 0::bigint,
              'من غير «مبيعات توصيل الطلبات»');
select tst.eq(concat_ws(' ', ph.month_sales(null, null, 'delivery') ->> 'n', ph.month_sales(null, null, 'delivery') ->> 'total'), '1 190.00', '«المبيعات الشهرية»: «مبيعات التوصيـل»');

-- «اتمام التوصيل»: المندوب رجع بالـ200 (الفاتورة + الفكة)
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select set_config('tst.dd', ph.delivery_done(jsonb_build_object('client_uuid', '11511511-0000-0000-0000-000000000020',
   'sale_id', (current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint))::text, false);
select tst.eq(concat_ws(' ', current_setting('tst.dd')::jsonb ->> 'expected', current_setting('tst.dd')::jsonb ->> 'boy', current_setting('tst.dd')::jsonb ->> 'repeat'),
              '200.00 مندوب توصيل تاني false', 'اتسلم من المندوب');
select tst.eq(ph.delivery_done(jsonb_build_object('client_uuid', '11511511-0000-0000-0000-000000000020',
   'sale_id', (current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint)) ->> 'repeat', 'true', 'نفس التسليم اتبعت تاني: مايتسجلش مرتين');
select tst.fails(format($$select ph.delivery_done('{"client_uuid": "11511511-0000-0000-0000-000000000021", "sale_id": %s}')$$, current_setting('tst.d1')::jsonb ->> 'sale_id'),
                 'الطلب ده اتسلم قبل كده', 'تسليم تاني');
select tst.fails(format($$select ph.delivery_change('{"sale_id": %s, "boy_id": %s}')$$, current_setting('tst.d1')::jsonb ->> 'sale_id', current_setting('tst.b1')),
                 'اتسلم', 'اللي اتسلم مايتغيّرش');
select tst.eq(jsonb_array_length(ph.delivery_list()) || ' ' || (select count(*) from jsonb_array_elements(ph.delivery_list('{"all": true}')) x where x ->> 'delivered_at' is not null),
              '0 1', 'خرج من القايمة وبيبان في «واللي اتسلم آخر 7 أيام»');
-- من غير فكة: المتوقع = الفاتورة، مفيش حركة وقت البيع
select set_config('tst.d2', ph.post_sale(format('{"client_uuid": "11511511-0000-0000-0000-000000000030", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": 100, "lines": [{"item_id": 11501, "packs": 1}]}', current_setting('tst.h1'), current_setting('tst.b1'))::jsonb)::text, false);
select tst.eq(current_setting('tst.d2')::jsonb ->> 'change_out', '0.00', 'مفيش فكة');
-- «يمكنه اجراء مبيعات توصيل طلبات» مقفولة للكاشير
reset role;
update ph.staff set perms = coalesce(perms, '{}'::jsonb) || '{"sell_hd": false}' where user_id = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "11511511-0000-0000-0000-000000000040", "open_kind": "delivery", "customer_id": %s,
   "delivery_boy_id": %s, "expected": 100, "lines": [{"item_id": 11501, "packs": 1}]}')$$, current_setting('tst.h1'), current_setting('tst.b1')),
                 'غير مسموح لك اجراء مبيعات توصيل طلبات', 'من غير الصلاحية (رسالة فارما فلاي)');
-- مرتجع توصيل: نقدي على عميل التوصيل (المرتجع من غير فاتورة للصيدلي وفوق)
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.r1', ph.post_sale_return(format('{"client_uuid": "11511511-0000-0000-0000-000000000050", "refund": "cash", "customer_id": %s,
   "note": "مرتجع توصيل · المندوب مندوب توصيل أول", "lines": [{"item_id": 11501, "packs": 1}]}', current_setting('tst.h1'))::jsonb)::text, false);
reset role;
select tst.eq((select concat_ws(' ', customer_id = current_setting('tst.h1')::bigint, refund) from ph.sale_returns where client_uuid = '11511511-0000-0000-0000-000000000050'),
              't cash', 'المرتجع على عميل التوصيل وفلوسه كاش');
select tst.eq((select string_agg(m.amount || ' ' || split_part(m.note, ' · ', 1) || ' ' || (m.account_id = (select acc from hd_t)), ' | ' order by m.id)
               from ph.money_moves m where m.doc_type = 'delivery'),
              '-10.00 النقد المنصرف كباقى true | 200.00 استلام نقدية - تسوية مبيعات توصيل طلبات true', 'درج «نقدي»: الفكة طلعت وبعدين المتوقع دخل');
select tst.eq((select concat_ws(' ', sum(amount), count(*)) from ph.sale_collections where sale_id = (current_setting('tst.d1')::jsonb ->> 'sale_id')::bigint), '190.00 1',
              'التحصيل بالفاتورة');
select tst.fails(format($$with x as (select set_config('ph.editing_delivery', '%1$s', true) as v) update ph.sales set total = 1 where id = %1$s and exists (select 1 from x)$$,
                 current_setting('tst.d2')::jsonb ->> 'sale_id'), 'اترحّل', 'القفل: التوصيل بيفتح العميل والمندوب والتسليم بس، مش الإجمالي');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',' order by check_name) from ph.health_check()
               where check_name in ('حساب مبيعات التوصيل مظبوط', 'تحصيل المبيعات الغير مسددة مظبوط', 'حساب فواتير البيع مظبوط') and ok),
              'تحصيل المبيعات الغير مسددة مظبوط,حساب فواتير البيع مظبوط,حساب مبيعات التوصيل مظبوط', 'فحص الدفاتر سليم بعد التسليم');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x where x ->> 'type' = 'توصيل'), 2::bigint, 'الطلبين في التقرير');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs where path like 'rpc/delivery_%'),
              'rpc/delivery_boys={sales,undelivered} rpc/delivery_change={undelivered} rpc/delivery_detail={undelivered} rpc/delivery_done={undelivered} rpc/delivery_list={undelivered}',
              'من «مبيعات توصيل لم تسلم» والمندوبين من شاشة البيع');
rollback;
-- الدفعة 116: «ضريبة القيمة المضافة» في الشرا زي فارما فلاي: الأنواع، علامة الصنف، ضريبة السطر والفاتورة و«1% ضريبة»،
-- والإجمالي زي ما هو (الضريبة جوه الفرق). في transaction بيترجع
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vt', (ph.save_vat_type('{"name": " Vat Egypt 14 ", "pct": 14}') ->> 'id'), false);
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'pct', x ->> 'active', x ->> 'on_purchases', x ->> 'on_sales', x ->> 'items')
               from jsonb_array_elements(ph.vat_types_list()) x where x ->> 'id' = current_setting('tst.vt')), 'Vat Egypt 14 / 14.00 / true / true / false / 0',
              'نوع ضريبة جديد: على المشتريات من الأول');
select tst.fails($$select ph.save_vat_type('{"name": "vat egypt 14", "pct": 5}')$$, 'بنفس الاسم', 'الاسم مايتكررش');
select tst.fails($$select ph.save_vat_type('{"name": "x", "pct": 120}')$$, 'من 0 لـ 100', 'النسبة لحد 100');
select tst.fails($$select ph.save_vat_type('{"name": "x", "pct": "abc"}')$$, 'رقم بس', 'النسبة رقم');
select tst.eq((select concat_ws(' / ', x ->> 'on_sales', x ->> 'active') from jsonb_array_elements((ph.save_vat_type(format('{"id": %s, "name": "Vat Egypt 14", "pct": 14, "on_sales": true}',
               current_setting('tst.vt'))::jsonb) -> 'list')) x where x ->> 'id' = current_setting('tst.vt')), 'true / true', 'التعديل: على المبيعات كمان');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.save_vat_type('{"name": "y", "pct": 1}')$$, 'مش مسموح', 'الصيدلي مايعدّلش الأنواع');
select tst.eq(jsonb_array_length(ph.vat_types_list()) >= 1, true, 'بس بيشوفها (كارت الصنف)');
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, vat_id) values
  (11601, 'DEMO VAT TAB', 1, 100, false, current_setting('tst.vt')::smallint), (11602, 'DEMO NOVAT TAB', 1, 50, false, null);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(concat_ws(' / ', ph.purchase_item('11601') ->> 'vat_pct', ph.purchase_item('11602') ->> 'vat_pct'), '14.00 / 0', 'الصنف في الشرا بنسبة ضريبته');
-- علبتين × 100 بخصم 20 (160) وضريبة 11.2 في العلبة، و4 × 50 بخصم 10 (180) من غير ضريبة: الضريبة 22.40، و«1% ضريبة» 3.40، والإجمالي 359
select set_config('tst.vp', ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VAT', 'net_total', 359, 'one_pct', true,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 11601, 'packs', 2, 'disc', 20, 'tax', 11.2, 'vat_pct', 14),
    jsonb_build_object('item_id', 11602, 'packs', 4, 'disc', 10, 'tax', 0))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'total', v ->> 'lines_total', v ->> 'header_adjust', v ->> 'vat_total', v ->> 'one_pct_value', v ->> 'total_taxless')
               from (select current_setting('tst.vp')::jsonb as v) x), '359.00 / 340.00 / 19.00 / 22.40 / 3.40 / 340.00',
              'الحفظ: الإجمالي = السطور + الفرق (الضريبة − الـ1%)، والاجمالى بدون ضرائب = المجموع الأساسى');
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
               'supplier_doc_no', 'T-VAT', 'lines', '[]'::jsonb)) ->> 'vat_total'), '22.40', 'نفس الفاتورة مرتين: ضريبتها زي ما هي');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11611611-0000-0000-0000-000000000009", "supplier_id": %s, "supplier_doc_no": "T-VAT9",
                 "lines": [{"item_id": 11601, "packs": 1, "tax": 120}]}')$$, current_setting('tst.sup')), 'لحد سعر العلبة', 'الضريبة أكبر من سعر العلبة');
select set_config('tst.vpid', current_setting('tst.vp')::jsonb ->> 'purchase_id', false);
select tst.eq((select concat_ws(' / ', v ->> 'vat_total', v ->> 'one_pct_value', v ->> 'total_taxless',
                 (select string_agg(x ->> 'tax', ',' order by o) from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)))
               from (select ph.purchase_view('purchase', current_setting('tst.vpid')::bigint) as v) y), '22.40 / 3.40 / 340.00 / 11.200,0',
              'الفاتورة في «بحث» بضريبة كل سطر');
reset role;
select set_config('tst.vl1', (select min(id) from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpid')::bigint)::text, false);
select set_config('tst.vl2', (select max(id) from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpid')::bigint)::text, false);
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',') from ph.health_check() where check_name = 'حساب فواتير الشرا مظبوط' and ok), 'حساب فواتير الشرا مظبوط',
              'فحص الدفتر: الإجمالي = السطور + الفرق زي الأول');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', x ->> 'vat_total', x ->> 'one_pct', x #>> '{lines,0,tax}', x #>> '{lines,0,vat_pct}', x #>> '{lines,1,tax}')
               from (select ph.purchase_edit_load(current_setting('tst.vpid')::bigint) as x) y), '22.40 / true / 11.200 / 14.00 / 0', 'التعديل بينزّل الضريبة');
-- الضريبة بس اتغيّرت (السطر التاني 7 في العلبة) والإجمالي زي ما هو: بتتكتب وفي السجل
select set_config('tst.ve', ph.edit_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000002',
  'purchase_id', current_setting('tst.vpid')::bigint, 'supplier_doc_no', 'T-VAT', 'net_total', 359, 'one_pct', true,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.vl1')::bigint, 'item_id', 11601, 'packs', 2, 'disc', 20, 'price', 100, 'tax', 11.2, 'vat_pct', 14),
    jsonb_build_object('line_id', current_setting('tst.vl2')::bigint, 'item_id', 11602, 'packs', 4, 'disc', 10, 'price', 50, 'tax', 7, 'vat_pct', 14))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'unchanged', v ->> 'changes', v ->> 'vat_total', v ->> 'total') from (select current_setting('tst.ve')::jsonb as v) x),
              'false / 1 / 50.40 / 359.00', 'الضريبة بس اتغيّرت: بتتكتب، والإجمالي زي ما هو');
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000002', 'purchase_id', current_setting('tst.vpid')::bigint)) ->> 'repeat'),
              'true', 'نفس التعديل مرتين مايتكتبش تاني');
-- السطر التاني اتمسح وسطر جديد اتضاف بضريبته: الضريبة 33.60، الـ1% 2.40، الإجمالي 271.20
select set_config('tst.ve2', ph.edit_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000003',
  'purchase_id', current_setting('tst.vpid')::bigint, 'supplier_doc_no', 'T-VAT', 'net_total', 271.20, 'one_pct', true,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.vl1')::bigint, 'item_id', 11601, 'packs', 2, 'disc', 20, 'price', 100, 'tax', 11.2, 'vat_pct', 14),
    jsonb_build_object('item_id', 11601, 'packs', 1, 'disc', 20, 'price', 100, 'tax', 11.2, 'vat_pct', 14))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'vat_total', v ->> 'one_pct_value', v ->> 'total', v ->> 'total_taxless') from (select current_setting('tst.ve2')::jsonb as v) x),
              '33.60 / 2.40 / 271.20 / 240.00', 'تعديل: سطر اتمسح وسطر اتضاف بضريبته');
select tst.eq((select concat_ws(' / ', x ->> 'taxless', x ->> 'vat', (x ->> 'by') is distinct from (x ->> 'edited_by'), x ->> 'edited_by' is not null)
               from jsonb_array_elements(ph.report_purchases(jsonb_build_object('from', ph.business_day() - 1, 'to', ph.business_day() + 1)) -> 'rows') x where x ->> 'no' = 'T-VAT'), '240.00 / 33.60 / t / t',
              'تقرير المشتريات: المجموع بدون ضريبة والضريبة، و«اول ادخال» غير «اخر تعديل»');
select tst.eq((select sum((x ->> 'total')::numeric - (x ->> 'taxless')::numeric) from jsonb_array_elements(ph.report_purchases(jsonb_build_object('from', ph.business_day() - 1, 'to', ph.business_day() + 1) || '{"by": "supplier"}') -> 'rows') x),
              31.20::numeric, 'مجمعة للشركات: المجموع بدون ضريبة');
select tst.eq((select string_agg(x ->> 'tax', ',' order by x ->> 'tax') from jsonb_array_elements(ph.report_purchases(jsonb_build_object('from', ph.business_day() - 1, 'to', ph.business_day() + 1) || '{"by": "item"}') -> 'rows') x where x ->> 'no' = 'T-VAT'),
              '11.200,11.200', 'بالأصناف: ضريبة كل سطر');
reset role;
select tst.eq((select count(*) from ph.purchase_line_vat lv join ph.purchase_invoice_lines l on l.id = lv.line_id where l.invoice_id = current_setting('tst.vpid')::bigint),
              2::bigint, 'ضريبة السطر الممسوح اتشالت معاه');
-- الضريبة جوه السعر (202612250400): 3 علب × 100 بخصم 25 = 225 على الورقة، منها ضريبة 9.211 في العلبة (27.63) والتكلفة 197.37. الإجمالي 225
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, vat_id) values
  (11603, 'DEMO VAT INSIDE', 1, 100, false, current_setting('tst.vt')::smallint), (11604, 'DEMO VAT BACK', 1, 40, false, current_setting('tst.vt')::smallint),
  (11605, 'DEMO VAT BONUS', 1, 114, false, current_setting('tst.vt')::smallint);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vin', ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000004',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VATIN', 'net_total', 225,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 11603, 'packs', 3, 'disc', 25, 'cost', 65.79, 'tax', 9.211, 'vat_pct', 14))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'total', v ->> 'lines_total', v ->> 'header_adjust', v ->> 'vat_total', v ->> 'total_taxless')
               from (select current_setting('tst.vin')::jsonb as v) x), '225.00 / 197.37 / 27.63 / 27.63 / 197.37', 'الضريبة جوه السعر: الإجمالي = المكتوب على الورقة');
select tst.eq((select concat_ws(' / ', x #>> '{last,disc}', x #>> '{last,pack_cost}') from (select ph.purchase_item('11603') as x) y), '25.0000 / 65.790',
              'خصم آخر شرا = اللي على الورقة، والتكلفة من غير الضريبة');
-- «−» على سطر عليه ضريبة: 2 × 40 بخصم 20 = 64 (منها 7.86 ضريبة) بترجع كلها للمورد، ومعاها علبة 11603 بـ 75 بتفضل
select set_config('tst.vbal', coalesce((select b.balance from ph.party_balances b where b.party_type = 'supplier' and b.party_id = current_setting('tst.sup')::int), 0)::text, false);
select set_config('tst.vbk', ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000005',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VATBK', 'net_total', 139,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 11604, 'packs', 2, 'disc', 20, 'cost', 28.07, 'tax', 3.93, 'vat_pct', 14, 'returned', true),
                             jsonb_build_object('item_id', 11603, 'packs', 1, 'disc', 25, 'cost', 65.79, 'tax', 9.211, 'vat_pct', 14))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'total', v ->> 'vat_total') from (select current_setting('tst.vbk')::jsonb as v) x), '139.00 / 17.07', 'فاتورة عليها سطر بيرجع: بضريبتها');
select tst.eq((select b.balance from ph.party_balances b where b.party_type = 'supplier' and b.party_id = current_setting('tst.sup')::int) - current_setting('tst.vbal')::numeric,
              75.00::numeric, 'السطر اللي رجع بإشعار رجع بضريبته: على المورد اللي فضل بس');
-- البونص عليه ضريبة زي فارما فلاي: 10 + 1 بونص × 114 بخصم 0: التكلفة 1000، والضريبة 14 × 11 = 154 (140 جوه السعر و14 للبونص)، الإجمالي 1154
select set_config('tst.vbn', ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000006',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VATBN', 'net_total', 1154,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 11605, 'packs', 10, 'bonus', 1, 'disc', 0, 'cost', 100, 'tax', 14, 'vat_pct', 14))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'total', v ->> 'lines_total', v ->> 'vat_total', v ->> 'total_taxless') from (select current_setting('tst.vbn')::jsonb as v) x),
              '1154.00 / 1000.00 / 154.00 / 1000.00', 'ضريبة البونص بتزيد على الإجمالي');
select tst.eq((select concat_ws(' / ', x #>> '{last,disc}', x #>> '{last,pack_cost}') from (select ph.purchase_item('11605') as x) y), '0 / 100.000',
              'وخصم آخر شرا وتكلفته من غيرها');
-- الخصم في الكروت والتقارير = اللي على الورقة مش من التكلفة لوحدها، والمرتجع بضريبته (202612250700)
select tst.eq((select string_agg((x ->> 'item_id') || ':' || (x ->> 'disc'), ' ' order by x ->> 'item_id') from jsonb_array_elements(ph.supplier_discounts(current_setting('tst.sup')::int) -> 'rows') x
               where (x ->> 'item_id')::int in (11603, 11604, 11605)), '11603:25.00 11604:20.00 11605:0.00', '«الخصومات الممنوحة» في كارت المورد');
select tst.eq(ph.purchase_view('purchase', (current_setting('tst.vin')::jsonb ->> 'purchase_id')::bigint) #>> '{lines,0,disc}', '25.0000', '«فتح الفاتورة»: الخصم اللي على الورقة');
select tst.eq((select string_agg(ph.item_purchases(i) #>> '{0,discount}', ' ' order by i) from unnest(array[11603, 11604, 11605]::bigint[]) i), '25.0 20.0 8.0', '«صافي الخصم» في مشتريات الصنف (والبونص بضريبته)');
select tst.eq((select concat_ws(' / ', x ->> 'packs', x ->> 'total') from jsonb_array_elements(ph.report_purchases(jsonb_build_object('from', ph.business_day() - 1, 'to', ph.business_day() + 1) || '{"by": "item_sum"}') -> 'rows') x
               where x ->> 'code' = '11604'), '0 / 0.00', 'تقرير المشتريات: الصنف اللي اتشرى ورجع كله صافيه صفر');
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'vat', x ->> 'taxless') from jsonb_array_elements(ph.report_purchases(jsonb_build_object('from', ph.business_day() - 1, 'to', ph.business_day() + 1)) -> 'rows') x
               where x ->> 'kind' = 'مرتجعات' and (x ->> 'total')::numeric = -64), '-64.00 / -7.86 / -56.14', 'والمرتجع بضريبته بالسالب');
select tst.eq((select ph.purchase_view('purchase_return', r.id) #>> '{lines,0,disc}' from ph.purchase_returns r where r.purchase_id = (current_setting('tst.vbk')::jsonb ->> 'purchase_id')::bigint), '20.0000', 'وخصم المرتجع في إشعاره');
-- نفس التشغيلة في فاتورة تانية من غير ضريبة: المرتجع بضريبة سطر فاتورته هو بس
select set_config('tst.vsh', ph.save_purchase(jsonb_build_object('client_uuid', '11611611-0000-0000-0000-000000000007',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VATSH', 'net_total', 64,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 11604, 'packs', 2, 'disc', 20))))::text, false);
reset role;
set local session_replication_role = replica;
update ph.purchase_invoice_lines l set batch_id = (select rl.batch_id from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id
                                                   where r.purchase_id = (current_setting('tst.vbk')::jsonb ->> 'purchase_id')::bigint)
  where l.invoice_id = (current_setting('tst.vsh')::jsonb ->> 'purchase_id')::bigint;
select tst.eq((select concat_ws(' / ', v.in_value, v.vat) from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id,
                 lateral ph.purchase_return_line_vat(r.id, rl.batch_id, rl.qty_units, rl.value) v
               where r.purchase_id = (current_setting('tst.vbk')::jsonb ->> 'purchase_id')::bigint), '7.86 / 7.86', 'مرتجع على فاتورة عليها ضريبة: بضريبتها');
update ph.purchase_returns r set purchase_id = (current_setting('tst.vsh')::jsonb ->> 'purchase_id')::bigint
  where r.purchase_id = (current_setting('tst.vbk')::jsonb ->> 'purchase_id')::bigint;
set local session_replication_role = origin;
select tst.eq((select count(*) from ph.purchase_returns r join ph.purchase_return_lines rl on rl.return_id = r.id,
                 lateral ph.purchase_return_line_vat(r.id, rl.batch_id, rl.qty_units, rl.value) v
               where r.purchase_id = (current_setting('tst.vsh')::jsonb ->> 'purchase_id')::bigint), 0::bigint, 'ومرتجع على فاتورة من غير ضريبة: من غيرها، حتى لو التشغيلة اتشرت بضريبة قبل كده');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
reset role;
select tst.eq((select string_agg(e.changes #>> '{0,kind}', ',' order by e.id) from ph.purchase_edits e where e.purchase_id = current_setting('tst.vpid')::bigint),
              'vat,add', 'سجل التعديل: الضريبة لوحدها، وبعدين الإضافة والمسح');
select tst.eq(concat_ws(' / ', has_function_privilege('authenticated', 'ph.save_purchase_core(jsonb)', 'execute'),
                 has_function_privilege('authenticated', 'ph.edit_purchase_core(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.write_purchase_vat(bigint, jsonb, bigint)', 'execute')),
              'f / f / f', 'الحفظ والتعديل من غير الضريبة مش متاحين من البرنامج');
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/save_vat_type'), '{vat}', 'من بند «ضريبة القيمة المضافة»');
rollback;
-- الدفعة 117: «ضريبة القيمة المضافة» على المبيعات زي فارما فلاي: فوق السعر، الإجمالي بالضريبة، المرتجع، «تطبيق الضريبة المضافة على
-- هذا الصنف» من البيع، «متابعة المبيعات» و«تقرير المبيعات» و«تقرير ضريبة القيمة المضافة». في transaction بيترجع
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (11701, 'DEMO SALE VAT TAB', 1, 100, false), (11702, 'DEMO SALE NOVAT TAB', 1, 50, false), (11703, 'DEMO LATER VAT TAB', 1, 40, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vt', (ph.save_vat_type('{"name": "ضريبة بيع تجربة", "pct": 14}') ->> 'id'), false);
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 11701, 'packs', 20, 'unit_cost', 60),
  jsonb_build_object('item_id', 11702, 'packs', 20, 'unit_cost', 30), jsonb_build_object('item_id', 11703, 'packs', 20, 'unit_cost', 20)));
reset role;
update ph.items set vat_id = current_setting('tst.vt')::smallint where id = 11701;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.pos_item('11701') ->> 'vat', '0', 'النوع مش «على المبيعات»: البيع من غير ضريبة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_vat_type(format('{"id": %s, "name": "ضريبة بيع تجربة", "pct": 14, "on_sales": true}', current_setting('tst.vt'))::jsonb);
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(concat_ws(' / ', ph.pos_item('11701') ->> 'vat', ph.pos_item('11702') ->> 'vat', ph.pos_item('11701') ->> 'name_en'), '14.00 / 0 / DEMO SALE VAT TAB',
              'على المبيعات: الصنف بنسبة ضريبته في شاشة البيع، والباقي زي ما هو');
-- علبتين × 100 بضريبة 14% (28) + علبة × 50 من غيرها: الإجمالي 278
select set_config('tst.s1', ph.post_sale('{"client_uuid": "11711711-0000-0000-0000-000000000001", "lines": [{"item_id": 11701, "packs": 2, "vat": 14},
  {"item_id": 11702, "packs": 1}], "payments": [{"method": "cash", "amount": 278}]}')::text, false);
select tst.eq((select concat_ws(' / ', round((v ->> 'total')::numeric, 2), round((v ->> 'vat')::numeric, 2), round((v ->> 'on_credit')::numeric, 2))
               from (select current_setting('tst.s1')::jsonb as v) x), '278.00 / 28.00 / 0.00', 'البيع: الضريبة فوق السعر، والإجمالي بيها');
select set_config('tst.sid', current_setting('tst.s1')::jsonb ->> 'sale_id', false);
select tst.eq((select concat_ws(' / ', subtotal, discount, vat, total, paid) from ph.sales where id = current_setting('tst.sid')::bigint),
              '250.00 / 0.00 / 28.00 / 278.00 / 278.00', 'الفاتورة: السطور من غير الضريبة، والضريبة لوحدها جوه الإجمالي');
select tst.eq((select string_agg(concat_ws(' ', l.item_id, v.vat_pct, v.vat), ', ') from ph.sale_line_vat v join ph.sale_lines l on l.id = v.line_id
               where l.sale_id = current_setting('tst.sid')::bigint), '11701 14.00 28.00', 'ضريبة السطر: الصنف اللي عليه ضريبة بس');
select tst.eq((ph.post_sale('{"client_uuid": "11711711-0000-0000-0000-000000000001", "lines": [{"item_id": 11702, "packs": 1}]}') ->> 'vat')::numeric,
              28::numeric, 'نفس الفاتورة مرتين: ضريبتها زي ما هي');
select tst.fails($$select ph.post_sale('{"client_uuid": "11711711-0000-0000-0000-000000000002", "lines": [{"item_id": 11701, "packs": 1, "vat": 0}],
                 "payments": [{"method": "cash", "amount": 100}]}')$$, 'الضريبة على DEMO SALE VAT TAB اتغيّرت', 'الضريبة اتغيّرت من ساعة ما الصنف نزل');
select tst.fails($$select ph.post_sale('{"client_uuid": "11711711-0000-0000-0000-000000000003", "lines": [{"item_id": 11701, "packs": 1}],
                 "payments": [{"method": "cash", "amount": 100}]}')$$, 'ومفيش عميل', 'المدفوع من غير الضريبة: فاضل 14');
-- خصم على الصنف 10% (90) وخصم الفاتورة 2.60: الضريبة على 90 قبل خصم الفاتورة (12.60)، والإجمالي 100
select set_config('tst.s2', ph.post_sale('{"client_uuid": "11711711-0000-0000-0000-000000000004", "lines": [{"item_id": 11701, "packs": 1, "disc": 10, "vat": 14}],
  "discount": 2.60, "payments": [{"method": "cash", "amount": 100}]}')::text, false);
select tst.eq((select concat_ws(' / ', round((v ->> 'total')::numeric, 2), round((v ->> 'vat')::numeric, 2)) from (select current_setting('tst.s2')::jsonb as v) x),
              '100.00 / 12.60', 'الضريبة بعد خصم الصنف وقبل خصم الفاتورة');
-- آجل: الضريبة على حساب العميل مع الباقي
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vc', ph.save_customer('{"name": "عميل ضريبة تجربة"}') ->> 'id', false);
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((ph.post_sale(format('{"client_uuid": "11711711-0000-0000-0000-000000000005", "customer_id": %s, "lines": [{"item_id": 11701, "packs": 1, "vat": 14}]}',
               current_setting('tst.vc'))::jsonb) ->> 'on_credit')::numeric, 114::numeric, 'الآجل بالضريبة');
-- المرتجع لوحده: الضريبة بترجع مع القيمة
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.r1', ph.post_sale_return('{"client_uuid": "11711711-0000-0000-0000-000000000010", "refund": "cash",
  "lines": [{"item_id": 11701, "packs": 1, "vat": 14}, {"item_id": 11702, "packs": 1}]}')::text, false);
select tst.eq((select concat_ws(' / ', round((v ->> 'total')::numeric, 2), round((v ->> 'vat')::numeric, 2)) from (select current_setting('tst.r1')::jsonb as v) x),
              '164.00 / 14.00', 'المرتجع لوحده: القيمة + ضريبة الصنف اللي عليه ضريبة');
select tst.fails($$select ph.post_sale_return('{"client_uuid": "11711711-0000-0000-0000-000000000011", "refund": "cash", "lines": [{"item_id": 11701, "packs": 1, "vat": 5}]}')$$,
                 'اتغيّرت', 'المرتجع: الضريبة اتغيّرت');
-- المرتجع من الفاتورة: علبة من الاتنين بنسبة البيعة (14 على 100)
select set_config('tst.r2', ph.post_sale_return(format('{"client_uuid": "11711711-0000-0000-0000-000000000012", "sale_id": %s, "refund": "cash",
  "lines": [{"sale_line_id": %s, "qty_units": 1}]}', current_setting('tst.sid'),
  (select min(l.id) from ph.sale_lines l where l.sale_id = current_setting('tst.sid')::bigint and l.item_id = 11701))::jsonb)::text, false);
select tst.eq((select concat_ws(' / ', round((v ->> 'total')::numeric, 2), round((v ->> 'vat')::numeric, 2)) from (select current_setting('tst.r2')::jsonb as v) x),
              '114.00 / 14.00', 'المرتجع من الفاتورة: ضريبة البيعة على الكمية اللي راجعة');
reset role;
select tst.eq((select string_agg(m.amount::text, ',' order by m.id) from ph.money_moves m join ph.sale_returns r on r.id = m.doc_id
               where m.doc_type = 'sale_return' and r.client_uuid::text like '11711711-%'), '-164.00,-114.00', 'الفلوس اللي رجعت فيها الضريبة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',') from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط' and ok), 'حساب فواتير البيع مظبوط',
              'فحص الدفتر: الإجمالي = السطور − الخصم + الضريبة، والضريبة = ضريبة السطور');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(concat_ws(' / ', ph.sale_follow_detail('sale', current_setting('tst.sid')::bigint) ->> 'vat',
                 ph.sale_follow_detail('return', (current_setting('tst.r1')::jsonb ->> 'return_id')::bigint) ->> 'vat',
                 ph.sale_follow_detail('sale', current_setting('tst.sid')::bigint) ->> 'total'), '28.00 / 14.00 / 278.00', '«متابعة المبيعات»: «ضريبة مضافة» في ملخص الفاتورة');
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'discount', x ->> 'vat', x ->> 'paid') from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x
               where x ->> 'no' = (select no from ph.sales where id = current_setting('tst.sid')::bigint)), '250.00 / 0.00 / 28.00 / 278.00', '«تقرير المبيعات»: عمود «الضريبة»');
select tst.eq((select concat_ws(' / ', x ->> 'total', x ->> 'discount', x ->> 'vat') from jsonb_array_elements(ph.report_sales('{}') -> 'rows') x
               where x ->> 'no' = (select no from ph.sale_returns where id = (current_setting('tst.r2')::jsonb ->> 'return_id')::bigint)), '-100.00 / 0.00 / -14.00',
              'المرتجع اللي عليه ضريبة: خصمه صفر مش الضريبة');
-- «تقرير ضريبة القيمة المضافة»: علبتين بتكلفة 60 (ضريبة شرا 16.80) وضريبة بيع 28: الفرق 11.20
select tst.eq((select concat_ws(' / ', x ->> 'packs', x ->> 'price', x ->> 'total', x ->> 'pct', x ->> 'purchase_vat', x ->> 'sales_vat', x ->> 'diff')
               from jsonb_array_elements(ph.report_vat('{}') -> 'rows') x
               where x ->> 'no' = (select no from ph.sales where id = current_setting('tst.sid')::bigint)), '2 / 100.00 / 200.00 / 14.00 / 16.80 / 28.00 / 11.20',
              'تقرير الضريبة: سطر الصنف بضريبة الشرا والبيع والفرق');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_vat('{}') -> 'rows') x where x ->> 'code' = '11702'), 0::bigint,
              'من الأول: الصنف اللي مالوش ضريبة مش ظاهر');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_vat('{"all": true}') -> 'rows') x where x ->> 'code' = '11702'), 2::bigint,
              '«كل الأصناف»: البيعة والمرتجع بتوعه ظاهرين زي فارما فلاي');
select tst.eq((select concat_ws(' / ', x ->> 'packs', x ->> 'sales_vat') from jsonb_array_elements(ph.report_vat('{}') -> 'rows') x
               where x ->> 'no' = (select no from ph.sale_returns where id = (current_setting('tst.r2')::jsonb ->> 'return_id')::bigint)), '-1 / -14.00',
              'المرتجع في التقرير بالسالب');
-- «متأكد من تطبيق الضريبة المضافة على هذا الصنف؟» من البيع
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.item_vat_on(11703)$$, 'مش مسموح', 'الكاشير مايغيّرش كارت الصنف');
select tst.fails($$select ph.report_vat('{}')$$, 'مش مسموح', 'ولا يشوف تقرير الضريبة');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select concat_ws(' / ', v ->> 'already', v ->> 'vat', v ->> 'name') from (select ph.item_vat_on(11703) as v) x), 'false / 14.00 / ضريبة بيع تجربة',
              'الصيدلي طبّق الضريبة على الصنف من البيع: أول نوع شغال');
select tst.eq(concat_ws(' / ', ph.item_vat_on(11703) ->> 'already', ph.pos_item('11703') ->> 'vat'), 'true / 14.00', 'المرة التانية: عليه أصلًا، وبقى بضريبة في البيع');
reset role;
update ph.vat_types set active = false;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.item_vat_on(11702)$$, 'لم تقم باعداد الضريبة المضافة', 'مفيش نوع ضريبة شغال (رسالة فارما فلاي)');
select tst.eq(ph.pos_item('11701') ->> 'vat', '0', 'النوع اتوقف: البيع من غير ضريبة');
reset role;
select tst.eq(concat_ws(' / ', has_function_privilege('authenticated', 'ph.pos_item_core(text)', 'execute'),
                 has_function_privilege('authenticated', 'ph.sale_follow_detail_core(text, bigint)', 'execute'),
                 has_function_privilege('authenticated', 'ph.sale_vat_pct(bigint)', 'execute')), 'f / f / f', 'الدوال الأصلية من غير الضريبة مش متاحة من البرنامج');
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs where path in ('rpc/item_vat_on', 'rpc/report_vat')),
              'rpc/item_vat_on={sales,returns,items} rpc/report_vat={rep-vat}', 'من البيع والمرتجع والأصناف، والتقرير من بنده');
rollback;
-- الدفعة 118: أعمدة فاتورة الشرا زي فارما فلاي: «أجزاء» (الكمية علب + أجزاء بالظبط، والمخزون بالجزء)، «رقم التشغيلة»،
-- «رقم المنشأة للفاتورة»، «خصم اضافى» و«تكاليف اضافية». في transaction بيترجع
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (11801, 'DEMO PARTS TAB', 3, 30, false), (11802, 'DEMO ONE BOX', 1, 10, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
select tst.eq(concat_ws(' / ', ph.packs_split(2.333333, 3)::text, ph.packs_split(2.5, 3)::text, ph.packs_split(4.00, 1)::text),
              '{"packs": 2, "units": 1} / {"packs": 2.5, "units": 0} / {"packs": 4.00, "units": 0}', 'الكمية للشاشة: علب + أجزاء لما الكسر أجزاء صحيحة');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- علبتين وجزء (2.333333 علبة) × 30 بخصم 10 = 63، و5 × 10 = 50؛ خصم اضافى 5 وتكاليف 2: الإجمالي 110
select set_config('tst.pp', ph.save_purchase(jsonb_build_object('client_uuid', '11811811-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-PARTS', 'net_total', 110,
  'ref2', ' R2-118 ', 'extra_discount', 5, 'extra_charge', 2,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 11801, 'packs', 2, 'units', 1, 'disc', 10, 'patch', ' L-118 '),
    jsonb_build_object('item_id', 11802, 'packs', 5))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'lines_total', v ->> 'header_adjust', v ->> 'total', v ->> 'ref2', v ->> 'extra_discount', v ->> 'extra_charge')
               from (select current_setting('tst.pp')::jsonb as v) x), '113.00 / -3.00 / 110.00 / R2-118 / 5.00 / 2.00',
              'الحفظ: الأجزاء في التكلفة، والخصم والتكاليف جوه الفرق والإجمالي زي ما اتكتب');
select set_config('tst.ppid', current_setting('tst.pp')::jsonb ->> 'purchase_id', false);
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '11811811-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
               'supplier_doc_no', 'T-PARTS', 'lines', '[]'::jsonb)) ->> 'ref2'), 'R2-118', 'نفس الفاتورة مرتين: رقم المنشأة زي ما هو');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000011", "supplier_id": %s, "supplier_doc_no": "T-P11",
                 "lines": [{"item_id": 11802, "packs": 1, "units": 1}]}')$$, current_setting('tst.sup')), 'جزء واحد', 'الأجزاء لصنف علبته جزء واحد: لأ');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000012", "supplier_id": %s, "supplier_doc_no": "T-P12",
                 "lines": [{"item_id": 11801, "packs": 1.5, "units": 1}]}')$$, current_setting('tst.sup')), 'علب صحيحة', 'الكمية مع الأجزاء علب صحيحة');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000013", "supplier_id": %s, "supplier_doc_no": "T-P13",
                 "lines": [{"item_id": 11801, "packs": 1, "units": 1.5}]}')$$, current_setting('tst.sup')), 'عدد صحيح', 'الأجزاء عدد صحيح');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000014", "supplier_id": %s, "supplier_doc_no": "T-P14",
                 "lines": [{"item_id": 11801, "packs": 1.333, "units": 0}]}')$$, current_setting('tst.sup')), 'كمية غلط', 'من غير أجزاء: الكمية لحد رقمين زي الأول');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000015", "supplier_id": %s, "supplier_doc_no": "T-P15",
                 "lines": [{"item_id": 11801, "packs": 1, "patch": "12345678901234567890123456"}]}')$$, current_setting('tst.sup')), 'أقصاه 25 حرف', 'رقم التشغيلة لحد 25 حرف (زي فارما فلاي)');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000016", "supplier_id": %s, "supplier_doc_no": "T-P16",
                 "ref2": "%s", "lines": [{"item_id": 11801, "packs": 1}]}')$$, current_setting('tst.sup'), repeat('x', 101)), 'أقصاه 100 حرف', 'رقم المنشأة لحد 100 حرف');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11811811-0000-0000-0000-000000000017", "supplier_id": %s, "supplier_doc_no": "T-P17",
                 "extra_discount": -1, "lines": [{"item_id": 11801, "packs": 1}]}')$$, current_setting('tst.sup')), 'بالسالب', 'الخصم الإضافي مايبقاش بالسالب');
select tst.eq((select concat_ws(' / ', v ->> 'ref2', v ->> 'extra_discount', v ->> 'extra_charge',
                 (select string_agg(concat_ws(':', x ->> 'packs', x ->> 'units', coalesce(x ->> 'patch', '-'), x ->> 'parts'), ',' order by o)
                  from jsonb_array_elements(v -> 'lines') with ordinality as t(x, o)))
               from (select ph.purchase_view('purchase', current_setting('tst.ppid')::bigint) as v) y), 'R2-118 / 5.00 / 2.00 / 2:1:L-118:3,5.00:0:-:1',
              'الفاتورة في «بحث»: علب + أجزاء ورقم التشغيلة، والمنشأة والخصم والتكاليف');
select tst.eq((select concat_ws(' / ', v ->> 'ref2', v ->> 'extra_charge', v #>> '{lines,0,packs}', v #>> '{lines,0,units}', v #>> '{lines,0,patch}', v #>> '{lines,1,packs}')
               from (select ph.purchase_edit_load(current_setting('tst.ppid')::bigint) as v) y), 'R2-118 / 2.00 / 2 / 1 / L-118 / 5.00',
              'التعديل بينزّل الأجزاء ورقم التشغيلة والإضافات');
reset role;
select tst.eq((select concat_ws(' / ', l.packs, (select sum(m.qty_units) from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = l.invoice_id and m.item_id = l.item_id))
               from ph.purchase_invoice_lines l where l.invoice_id = current_setting('tst.ppid')::bigint and l.item_id = 11801), '2.333333 / 7.00',
              'الكمية بالظبط، والمخزون دخل 7 أجزاء (مش 6.99)');
select set_config('tst.pl1', (select min(id) from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ppid')::bigint)::text, false);
select set_config('tst.pl2', (select max(id) from ph.purchase_invoice_lines where invoice_id = current_setting('tst.ppid')::bigint)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- رقم التشغيلة والمنشأة بس اتغيّروا: الفاتورة زي ما هي، والتغيير في السجل
select set_config('tst.pe', ph.edit_purchase(jsonb_build_object('client_uuid', '11811811-0000-0000-0000-000000000002',
  'purchase_id', current_setting('tst.ppid')::bigint, 'supplier_doc_no', 'T-PARTS', 'net_total', 110, 'ref2', 'R2-118B', 'extra_discount', 5, 'extra_charge', 2,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.pl1')::bigint, 'item_id', 11801, 'packs', 2, 'units', 1, 'disc', 10, 'price', 30, 'patch', 'L-118B'),
    jsonb_build_object('line_id', current_setting('tst.pl2')::bigint, 'item_id', 11802, 'packs', 5, 'price', 10))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'unchanged', v ->> 'changes', v ->> 'total', v ->> 'ref2') from (select current_setting('tst.pe')::jsonb as v) x),
              'false / 1 / 110.00 / R2-118B', 'رقم التشغيلة والمنشأة لوحدهم: بيتكتبوا والإجمالي زي ما هو');
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '11811811-0000-0000-0000-000000000002', 'purchase_id', current_setting('tst.ppid')::bigint)) ->> 'repeat'),
              'true', 'نفس التعديل مرتين مايتكتبش تاني');
-- الأجزاء بس (جزئين = 0.666667 علبة، 18) والتكاليف اتشالت: الإجمالي 63، والمخزون بيطلع 5 أجزاء
select set_config('tst.pe2', ph.edit_purchase(jsonb_build_object('client_uuid', '11811811-0000-0000-0000-000000000003',
  'purchase_id', current_setting('tst.ppid')::bigint, 'supplier_doc_no', 'T-PARTS', 'net_total', 63, 'extra_charge', 0,
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.pl1')::bigint, 'item_id', 11801, 'packs', 0, 'units', 2, 'disc', 10, 'price', 30, 'patch', 'L-118B'),
    jsonb_build_object('line_id', current_setting('tst.pl2')::bigint, 'item_id', 11802, 'packs', 5, 'price', 10))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'lines_total', v ->> 'total', v ->> 'changes', v ->> 'extra_discount', v ->> 'extra_charge') from (select current_setting('tst.pe2')::jsonb as v) x),
              '68.00 / 63.00 / 3 / 5.00 / 0.00', 'تعديل الأجزاء والتكاليف مع بعض: الفاتورة اتعدلت والتكاليف في سطر سجل لوحدها');
reset role;
select tst.eq((select concat_ws(' / ', l.packs, (select sum(m.qty_units) from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = l.invoice_id and m.item_id = l.item_id),
                 (select b.discount_pct from ph.v_item_buys b where b.item_id = 11801))
               from ph.purchase_invoice_lines l where l.invoice_id = current_setting('tst.ppid')::bigint and l.item_id = 11801), '0.666667 / 2.00 / 10.00',
              'بعد التعديل: جزئين في المخزون، والخصم الفعلي (الفيو) زي ما هو');
select tst.eq((select string_agg(e.changes #>> '{0,kind}', ',' order by e.id) from ph.purchase_edits e where e.purchase_id = current_setting('tst.ppid')::bigint),
              'extras,edit,extras', 'سجل التعديل: الإضافات لوحدها، وبعدين الأجزاء ومعاها التكاليف');
select tst.eq((select concat_ws(' / ', coalesce(x.ref2, '-'), x.extra_discount, x.extra_charge, (select string_agg(pp.patch_no, ',') from ph.purchase_line_patch pp
                 join ph.purchase_invoice_lines l on l.id = pp.line_id where l.invoice_id = x.invoice_id))
               from ph.purchase_extras x where x.invoice_id = current_setting('tst.ppid')::bigint), 'R2-118B / 5.00 / 0.00 / L-118B', 'المنشأة والخصم ورقم التشغيلة بعد التعديل');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',') from ph.health_check() where check_name = 'حساب فواتير الشرا مظبوط' and ok), 'حساب فواتير الشرا مظبوط',
              'فحص الدفتر: الإجمالي = السطور + الفرق زي الأول');
select tst.eq(concat_ws(' / ', has_function_privilege('authenticated', 'ph.write_purchase_extras(bigint, jsonb, bigint)', 'execute'),
                 has_function_privilege('authenticated', 'ph.purchase_extras_state(bigint)', 'execute'),
                 has_function_privilege('authenticated', 'ph.save_purchase_core(jsonb)', 'execute'),
                 has_function_privilege('authenticated', 'ph.edit_purchase(jsonb)', 'execute')), 'f / f / f / t', 'الكتابة جوه الحفظ والتعديل بس');
select tst.eq(concat_ws(' / ', (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'ph.purchase_invoice_lines'::regclass and attname = 'packs'),
                 (select count(*) from pg_trigger where tgname = 'purchase_invoice_lines_packs')), 'numeric / 1', 'الكمية لحد 6 أرقام، والعلب برقمين زي الأول (التريجر)');
rollback;
-- الدفعة 119: «نوع الفاتورة» زي فارما فلاي: «بحساب سعر التكلفة لكل صنف» (السطر بتكلفة العلبة والخصم بيتحسب منها، والإجمالي = العدد × التكلفة
-- بالظبط)، و«نسبة الخصم» في الكارت لـ«تعديل سعر البيع». في transaction بيترجع
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, buy_discount, buy_extra_discount) values
  (11901, 'DEMO COST TAB', 3, 30, false, 20, 5), (11902, 'DEMO COST BOX', 1, 12.35, false, 0, 0);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((select concat_ws(' / ', v ->> 'card_disc', v ->> 'card_disc2') from (select ph.purchase_item('11901') as v) x), '20.00 / 5.00',
              'الصنف في الشرا بنسبة الخصم والإضافى اللي في كارته');
-- 3 × 19.823 = 59.469 ← 59.47؛ علبتين وجزء × 9 = 20.999997 ← 21؛ 12.345 ← 12.35 (نص القرش لفوق)؛ والتكلفة = السعر (خصم صفر)
select set_config('tst.cp', ph.save_purchase(jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-COST', 'net_total', 105.17, 'cost_mode', true,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 11901, 'packs', 3, 'cost', 19.823, 'disc', 99),
    jsonb_build_object('item_id', 11901, 'packs', 2, 'units', 1, 'cost', 9),
    jsonb_build_object('item_id', 11902, 'packs', 1, 'cost', 12.345),
    jsonb_build_object('item_id', 11902, 'packs', 1, 'cost', 12.35))))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'lines_total', v ->> 'header_adjust', v ->> 'total', v ->> 'cost_mode') from (select current_setting('tst.cp')::jsonb as v) x),
              '105.17 / 0.00 / 105.17 / true', 'الحفظ بالتكلفة: السطور = العدد × التكلفة، والخصم اللي اتبعت جنبها مالوش دعوة');
select set_config('tst.cpid', current_setting('tst.cp')::jsonb ->> 'purchase_id', false);
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11911911-0000-0000-0000-000000000011", "supplier_id": %s, "supplier_doc_no": "T-C11",
                 "lines": [{"item_id": 11902, "packs": 1, "cost": 12.36}]}')$$, current_setting('tst.sup')), 'أعلى من سعر بيعه', 'التكلفة أعلى من سعر البيع: سعر البيع يتعدّل الأول');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11911911-0000-0000-0000-000000000012", "supplier_id": %s, "supplier_doc_no": "T-C12",
                 "lines": [{"item_id": 11902, "packs": 1, "cost": -1}]}')$$, current_setting('tst.sup')), 'تكلفة غلط', 'التكلفة بالسالب: لأ');
select tst.fails(format($$select ph.save_purchase('{"client_uuid": "11911911-0000-0000-0000-000000000013", "supplier_id": %s, "supplier_doc_no": "T-C13",
                 "lines": [{"item_id": 11902, "packs": 1, "cost": "x"}]}')$$, current_setting('tst.sup')), 'رقم بس', 'التكلفة أرقام بس');
select tst.eq((select concat_ws(' / ', v ->> 'cost_mode', v #>> '{lines,0,cost_exact}', v #>> '{lines,1,cost_exact}', v #>> '{lines,1,units}')
               from (select ph.purchase_edit_load(current_setting('tst.cpid')::bigint) as v) y), 'true / 19.823333333333 / 9.000001285714 / 1',
              'التعديل بينزّل نوع الفاتورة وتكلفة العلبة بالظبط');
select tst.eq((ph.purchase_view('purchase', current_setting('tst.cpid')::bigint) ->> 'cost_mode'), 'true', 'والفاتورة في «بحث» عليها نوعها');
reset role;
select tst.eq((select string_agg(l.cost_total::text, ',' order by l.id) from ph.purchase_invoice_lines l where l.invoice_id = current_setting('tst.cpid')::bigint),
              '59.47,21.00,12.35,12.35', 'تكلفة كل سطر بالقرش زي العدد × التكلفة');
select set_config('tst.c1', (select min(id) from ph.purchase_invoice_lines where invoice_id = current_setting('tst.cpid')::bigint)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- نفس الفاتورة بتكلفة العلبة اللي نزلت: مفيش حاجة اتغيرت
select tst.eq((ph.edit_purchase((select jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000002', 'purchase_id', current_setting('tst.cpid')::bigint,
                 'supplier_doc_no', 'T-COST', 'net_total', 105.17, 'cost_mode', true,
                 'lines', jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', x ->> 'packs', 'units', x ->> 'units',
                                                       'price', x ->> 'price', 'cost', x ->> 'cost_exact') order by o))
                from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.cpid')::bigint) -> 'lines') with ordinality as t(x, o))) ->> 'unchanged'),
              'true', 'التعديل بنفس التكلفة: مابيتكتبش حاجة');
-- أول سطر بقى بـ 20 (60) والفاتورة رجعت «بحساب نسبة الخصم»: الفاتورة اتعدلت والنوع اتشال من جنبها
select set_config('tst.ce', ph.edit_purchase((select jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000003', 'purchase_id', current_setting('tst.cpid')::bigint,
                 'supplier_doc_no', 'T-COST', 'net_total', 105.70, 'cost_mode', false,
                 'lines', jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', x ->> 'packs', 'units', x ->> 'units',
                                                       'price', x ->> 'price', 'cost', case when o = 1 then '20' else x ->> 'cost_exact' end) order by o))
                from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.cpid')::bigint) -> 'lines') with ordinality as t(x, o)))::text, false);
select tst.eq((select concat_ws(' / ', v ->> 'lines_total', v ->> 'total', v ->> 'cost_mode') from (select current_setting('tst.ce')::jsonb as v) x),
              '105.70 / 105.70 / false', 'تعديل التكلفة: السطر بالتكلفة الجديدة');
-- السعر الجديد (set_price) والتكلفة عليه: السعر في الكارت والتكلفة زي ما اتكتبت
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000004', 'supplier_id', current_setting('tst.sup')::int,
                 'supplier_doc_no', 'T-C4', 'net_total', 13, 'cost_mode', true,
                 'lines', jsonb_build_array(jsonb_build_object('item_id', 11902, 'packs', 1, 'cost', 13, 'price', 15, 'set_price', true)))) ->> 'lines_total'),
              '13.00', 'التكلفة على السعر الجديد');
reset role;
select tst.eq(concat_ws(' / ', (select public_price from ph.items where id = 11902),
                 (select l.cost_total from ph.purchase_invoice_lines l where l.id = current_setting('tst.c1')::bigint),
                 (select count(*) from ph.purchase_extras x where x.invoice_id = current_setting('tst.cpid')::bigint)), '15.00 / 60.00 / 0',
              'السعر الجديد في الكارت، والسطر اللي اتعدل، ومفيش صف جنب الفاتورة لما رجعت بالخصم');
select tst.eq((select string_agg(e.changes #>> '{0,kind}', ',' order by e.id) from ph.purchase_edits e where e.purchase_id = current_setting('tst.cpid')::bigint),
              'edit,extras', 'سجل التعديل: السطر، وبعده نوع الفاتورة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(check_name, ',') from ph.health_check() where check_name = 'حساب فواتير الشرا مظبوط' and ok), 'حساب فواتير الشرا مظبوط',
              'فحص الدفتر: الإجمالي = السطور + الفرق');
select tst.eq(has_function_privilege('authenticated', 'ph.purchase_line_costs(jsonb)', 'execute')::text, 'false', 'التحويل جوه الحفظ والتعديل بس');
-- 2026-12-15: سعر الكارت اتغيّر بعد الفاتورة بالتكلفة: تعديل الملاحظة بس مايغيّرش تكلفة السطر (الخصم بيتحسب على سعر السطر المحفوظ)
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (11903, 'DEMO COST EDIT', 1, 100, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.k', ph.save_purchase(jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000021', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-C21', 'net_total', 240, 'cost_mode', true,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 11903, 'packs', 3, 'cost', 80))))::text, false);
reset role;
update ph.items set public_price = 120 where id = 11903;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.k2', ph.edit_purchase((select jsonb_build_object('client_uuid', '11911911-0000-0000-0000-000000000022', 'purchase_id', (current_setting('tst.k')::jsonb ->> 'purchase_id')::bigint,
                 'supplier_doc_no', 'T-C21', 'net_total', 240, 'cost_mode', true, 'note', 'ملاحظة جديدة',
                 'lines', jsonb_agg(jsonb_build_object('line_id', x ->> 'line_id', 'item_id', x ->> 'item_id', 'packs', x ->> 'packs', 'units', x ->> 'units',
                                                       'price', x ->> 'price', 'cost', x ->> 'cost_exact') order by o))
                from jsonb_array_elements(ph.purchase_edit_load((current_setting('tst.k')::jsonb ->> 'purchase_id')::bigint) -> 'lines') with ordinality as t(x, o)))::text, false);
reset role;
select tst.eq(concat_ws(' / ', (select l.cost_total from ph.purchase_invoice_lines l where l.invoice_id = (current_setting('tst.k')::jsonb ->> 'purchase_id')::bigint),
                 (select l.public_price from ph.purchase_invoice_lines l where l.invoice_id = (current_setting('tst.k')::jsonb ->> 'purchase_id')::bigint)), '240.00 / 100.00',
              'تعديل الملاحظة بعد تغيير سعر الكارت: التكلفة بالظبط زي ما اتكتبت وسعر السطر زي ما هو');
rollback;
-- الدفعة 120: «جرد مؤجل» زي فارما فلاي (DefferedCountInventory): جرد الصيدلي والكاشير بيستنى موافقة المالك أو المشرف
-- («تعديلات للأصناف تحتاج لموافقة مشرف»)، والموافقة بتحط المعدود + اللي اتحرك بعد الجرد. في transaction بيترجع
begin;
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12001, 'DEMO DEFER A', 1, 10, true), (12002, 'DEMO DEFER B', 2, 8, true);
create temp table mv20 as select (select id from ph.locations where is_default_sale) as m;
grant select on mv20 to authenticated;
insert into ph.batches (item_id, expiry, public_price, source) values (12001, '2030-05-28', 10, 'opening'), (12002, '2030-06-28', 8, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select b.item_id, b.id, (select m from mv20), case b.item_id when 12001 then 10 else 6 end, 'adjust', 0 from ph.batches b where b.item_id in (12001, 12002);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.count_access() ->> 'mode', null, 'الإعداد مقفول: الصيدلي مايجردش');
select tst.fails($$select ph.count_sheet(null, null, 'DEMO DEFER A', 'DEMO DEFER B')$$, 'مش مسموح', 'ولا يشوف الجرد');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.save_settings(ph.settings_get() || '{"deferred_count": true}'::jsonb) ->> 'deferred_count', 'true', 'المالك فتح «جرد مؤجل» من «اعدادات فلاى»');
select tst.eq(ph.count_access() ->> 'mode', 'direct', 'المالك بيجرد على طول');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.count_access() ->> 'mode', 'deferred', 'والصيدلي بقى يجرد مؤجل');
select tst.eq(jsonb_array_length(ph.count_sheet(null, null, 'DEMO DEFER A', 'DEMO DEFER B', (select m from mv20))), 2, 'وبيشوف سطور الجرد');
select tst.eq((select concat_ws(' / ', v ->> 'deferred', v ->> 'pending', v ->> 'same', v ->> 'changed')
               from (select ph.save_stock_count(jsonb_build_object('client_uuid', '12012012-0000-0000-0000-000000000001', 'rows', jsonb_build_array(
                 jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 7),
                 jsonb_build_object('item_id', 12002, 'location_id', (select m from mv20), 'units', 6)))) as v) x),
              'true / 1 / 1 / 0', 'جرد الصيدلي: صنف فيه فرق راح للموافقة، والمطابق اتسجل جرده بس');
select tst.eq((ph.save_stock_count(jsonb_build_object('client_uuid', '12012012-0000-0000-0000-000000000001', 'rows', jsonb_build_array(
                 jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 7)))) ->> 'repeat'), 'true', 'نفس الحفظ تاني مابيتسجلش مرتين');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 8)))),
  'لم يتم الموافقة عليها بعد', 'جرد تاني على نفس الصنف قبل الموافقة مرفوض');
select tst.eq((select string_agg((x ->> 'name') || '=' || (x ->> 'pending'), ' | ' order by x ->> 'name') from jsonb_array_elements(ph.count_sheet(null, null, 'DEMO DEFER A', 'DEMO DEFER B', (select m from mv20))) x),
              'DEMO DEFER A=true | DEMO DEFER B=false', 'سطر الجرد عليه علامة «مستني موافقة»');
select tst.fails($$select ph.pending_counts_list()$$, 'مش مسموح', 'الصيدلي مايوافقش');
select tst.eq((select count(*) from ph.pending_counts), 0::bigint, 'ولا يشوف جدول التعديلات');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.count_access() ->> 'pending')::int, 1, 'المالك شايف إن فيه تعديل مستنيه');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 8)))),
  'لم يتم الموافقة عليها بعد', 'والمالك نفسه مايجردش عليه قبل ما يوافق أو يمسح');
reset role;
-- اتباع علبتين بعد الجرد
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 12001, b.id, (select m from mv20), -2, 'adjust', 0 from ph.batches b where b.item_id = 12001;
select tst.eq((select concat_ws(' / ', sum(qty_units), (select last_counted is not null from ph.items where id = 12002)) from ph.stock_balances where item_id = 12001),
              '8.00 / t', 'المخزون ماتغيرش من جرد الصيدلي، و«آخر جرد» للمطابق اتكتب');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'before', x ->> 'units', x ->> 'now', x ->> 'apply', x ->> 'by', x ->> 'stale')
               from jsonb_array_elements(ph.pending_counts_list()) x),
              'DEMO DEFER A / 10.00 / 7.00 / 8.00 / 5.00 / صيدلي / false', 'القايمة: قبل 10، اتعد 7، اتباع 2 بعده: هيبقى 5');
select tst.fails($$select ph.pending_count_approve('{"ids": []}')$$, 'لم يتم اختيار اى صنف', 'حفظ من غير اختيار');
select tst.eq((select concat_ws(' / ', v ->> 'approved', (v -> 'nos' ->> 0) like 'CNT-%')
               from (select ph.pending_count_approve(jsonb_build_object('client_uuid', '12012012-0000-0000-0000-000000000002',
                       'ids', (select jsonb_agg(x -> 'id') from jsonb_array_elements(ph.pending_counts_list()) x))) as v) y),
              '1 / t', 'الموافقة: مستند جرد');
select tst.eq((ph.pending_count_approve(jsonb_build_object('client_uuid', '12012012-0000-0000-0000-000000000002', 'ids', jsonb_build_array(1))) ->> 'repeat'), 'true',
              'نفس الموافقة تاني مابتتسجلش مرتين');
select tst.eq((select concat_ws(' / ', (select sum(qty_units) from ph.stock_balances where item_id = 12001), (select count(*) from ph.pending_counts),
                 (select scope from ph.stock_counts order by id desc limit 1))),
              '5.00 / 0 / موافقة المشرف: جرد المخزون', 'الرصيد 5 (البيع اللي بعد الجرد ماضاعش)، والقايمة فضيت');
-- بالتواريخ: لو الرصيد اتغير بعد الجرد مايتوافقش عليه
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 5,
                 'months', jsonb_build_array(jsonb_build_object('month', '2030-05', 'units', 3), jsonb_build_object('month', '2031-01', 'units', 2)))))) ->> 'pending'), '1',
              'جرد بالتواريخ بيروح للموافقة حتى لو المجموع زي الرصيد');
reset role;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
  select 12001, b.id, (select m from mv20), -1, 'adjust', 0 from ph.batches b where b.item_id = 12001;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select x ->> 'stale' from jsonb_array_elements(ph.pending_counts_list()) x), 'true', 'اتباع بعده: علامة «اتغير»');
select tst.fails(format('select ph.pending_count_approve(%L)', jsonb_build_object('ids', (select jsonb_agg(x -> 'id') from jsonb_array_elements(ph.pending_counts_list()) x))),
  'امسحه واجرده تاني', 'ومايتوافقش عليه');
select tst.eq((ph.pending_count_delete((select array_agg((x ->> 'id')::bigint) from jsonb_array_elements(ph.pending_counts_list()) x)) ->> 'deleted'), '1', '«حذف»: اتشال');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12001, 'location_id', (select m from mv20), 'units', 5,
                 'months', jsonb_build_array(jsonb_build_object('month', '2030-05', 'units', 2), jsonb_build_object('month', '2031-01', 'units', 3)))))) ->> 'pending'), '1',
              'اتجرد تاني بالتواريخ');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.pending_count_approve(jsonb_build_object('ids', (select jsonb_agg(x -> 'id') from jsonb_array_elements(ph.pending_counts_list()) x))) ->> 'approved'), '1', 'واتوافق عليه');
reset role;
select tst.eq((select string_agg(coalesce(to_char(b.expiry, 'YYYY-MM'), '-') || '=' || s.q, ' | ' order by b.expiry)
               from (select batch_id, sum(qty_units) as q from ph.stock_balances where item_id = 12001 group by 1 having sum(qty_units) <> 0) s join ph.batches b on b.id = s.batch_id),
              '2030-05=2.00 | 2031-01=3.00', 'كل تاريخ بكميته');
-- «هل تود ازالة هذه التعديلات للبدء من جديد؟» ← نعم، والكاشير بيجرد مؤجل كمان، والإعداد لو اتقفل
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.count_access() ->> 'mode', 'deferred', 'الكاشير بيجرد مؤجل كمان');
select tst.eq((ph.save_stock_count(jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12002, 'location_id', (select m from mv20), 'units', 4)))) ->> 'pending'), '1', 'الكاشير جرد');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.pending_count_clear(12002, (select m from mv20)), 1, '«ازالة هذه التعديلات للبدء من جديد»');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.save_settings(ph.settings_get() || '{"deferred_count": false}'::jsonb) ->> 'deferred_count', 'false', 'المالك قفل الإعداد');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format('select ph.save_stock_count(%L)', jsonb_build_object('rows', jsonb_build_array(jsonb_build_object('item_id', 12002, 'location_id', (select m from mv20), 'units', 4)))),
  'مش مسموح', 'والصيدلي رجع مايجردش');
reset role;
select tst.eq(concat_ws(' / ', has_function_privilege('authenticated', 'ph.apply_stock_count(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.count_mode()', 'execute'),
                 has_function_privilege('authenticated', 'ph.save_stock_count(jsonb)', 'execute')), 'f / f / t', 'التعديل على المخزون جوه الحفظ والموافقة بس');
rollback;

-- الدفعة 121: كلمة السر والإشراف زي فارما فلاي: «أقل عدد حروف لكلمة السر»، لازم يفضل مشرف، و«لتقوم بعملية الحذف يجب ان تكون مشرف»
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.settings_get() ->> 'password_min'), '8', 'أقل عدد حروف 8 من الأول');
select tst.fails($$select ph.save_user('{"username":"pin.user","name":"كاشير","password":"1234"}')$$, 'كلمة السر لازم 8 حروف على الأقل', '4 حروف مرفوضة على 8');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"password_min": 3}')$$, 'من 4 لـ 32', 'أقل من 4 لأ');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"password_min": "كتير"}')$$, 'من 4 لـ 32', 'رقم بس');
select tst.eq(ph.save_settings(ph.settings_get() || '{"password_min": 4}') ->> 'password_min', '4', 'المالك خلاها 4 (زي فارما فلاي: من غير حد كبير)');
select set_config('tst.pin', ph.save_user('{"username":"pin.user","name":"كاشير","password":"1234"}') ->> 'id', true);
select tst.eq((select count(*) from ph.staff where user_id = current_setting('tst.pin')::uuid and active), 1::bigint, 'اتعمل بكلمة سر 4 أرقام');
select tst.fails($$select ph.save_user('{"username":"pin.user2","name":"كاشير","password":"123"}')$$, 'كلمة السر لازم 4 حروف على الأقل', '3 لأ');
select tst.eq(ph.save_settings(ph.settings_get() || '{"password_min": 12}') ->> 'password_min', '12', 'ولو 12');
select tst.fails(format($$select ph.save_user(jsonb_build_object('id', %L, 'username', 'pin.user', 'name', 'كاشير', 'password', 'eleven-char'))$$, current_setting('tst.pin')), 'لازم 12 حرف على الأقل', 'كلمة جديدة 11 حرف لأ على 12');
select tst.eq(ph.save_user(jsonb_build_object('id', current_setting('tst.pin'), 'username', 'pin.user', 'name', 'كاشير متعدّل')) ->> 'id', current_setting('tst.pin'), 'تعديل من غير كلمة سر بيعدّي (القديمة زي ما هي)');
select tst.eq(ph.save_settings(ph.settings_get() - 'password_min') ->> 'password_min', '12', 'من غير المفتاح: زي ما هي');
-- «لتقوم بعملية الحذف يجب ان تكون مشرف»
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format('select ph.delete_user(%L)', current_setting('tst.pin')), 'لتقوم بعملية الحذف يجب ان تكون مشرف', 'الصيدلي مايحذفش مستخدم');
select tst.fails($$select ph.delete_exchange(1)$$, 'لتقوم بعملية الحذف يجب ان تكون مشرف', 'ولا عملية تبادل');
-- لازم يفضل مشرف: المالك الوحيد لو اتقفل حسابه (من الدفتر)، أو آخر مدير بقى صيدلي والمالك مقفول
reset role;
select tst.fails($$update auth.users set active = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
                 'لا يمكن اجراء هذه العملية حيث انه لا يوجد اى حساب للمستخدمين له حق الاشراف', 'المالك الوحيد مايتقفلش');
update ph.staff set role = 'manager' where user_id = '00000000-0000-0000-0000-0000000000b1';
update auth.users set active = false where id = '00000000-0000-0000-0000-0000000000a1';
select tst.fails($$update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1'$$,
                 'لا يوجد اى حساب للمستخدمين له حق الاشراف', 'آخر مشرف مايبقاش صيدلي');
select tst.fails($$update ph.staff set active = false where user_id = '00000000-0000-0000-0000-0000000000b1'$$,
                 'لا يوجد اى حساب للمستخدمين له حق الاشراف', 'ولا يتقفل');
update auth.users set active = true where id = '00000000-0000-0000-0000-0000000000a1';
update ph.staff set role = 'pharmacist' where user_id = '00000000-0000-0000-0000-0000000000b1';
select tst.eq((select role from ph.staff where user_id = '00000000-0000-0000-0000-0000000000b1'), 'pharmacist', 'والمالك شغال: عادي');
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.request_restore(text, text)', 'execute'),
                                       has_function_privilege('authenticated', 'ph.staff_keep_supervisor()', 'execute'),
                                       has_function_privilege('authenticated', 'ph.request_restore(text, text)', 'execute'))), 'f / f / t', 'الصلاحيات');
rollback;

-- الدفعة 122: «نهاية الشغل» (txtCloseHour) ونسخة بعد القفل، و«خيارات اللغة» (العملة)
begin;
delete from ph.refresh_requests where kind = 'backup';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(concat_ws(' / ', coalesce(ph.settings_get() ->> 'day_ends_at', '-'), ph.settings_get() ->> 'currency'), '- / EGP', 'من الأول: 24 ساعة وجنيه');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": 31}')$$, 'عدد ساعات العمل تعدت 24 ساعة يجب انقاصها', '25 ساعة لأ (نص فارما فلاي)');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": 5}')$$, 'لازم تبقى بعد «بداية الشغل»', 'النهاية قبل البداية لأ');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"day_ends_at": "x"}')$$, 'ساعة بس', 'ساعة بس');
select tst.eq(ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": 23}') ->> 'day_ends_at', '23', '11 بالليل');
select tst.eq(ph.save_settings((ph.settings_get() - 'day_ends_at') || '{"day_starts_at": 8}') ->> 'day_ends_at', '23', 'تغيير البداية من غير النهاية: النهاية زي ما هي');
select tst.fails($$select ph.save_settings((ph.settings_get() - 'day_ends_at') || '{"day_starts_at": 0, "day_ends_at": 26}')$$, 'تعدت 24 ساعة', 'من 12 بالليل لـ 2 الصبح اللي بعده = 26 ساعة لأ');
select tst.eq(ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": 26}') ->> 'day_ends_at', '26', '2 الصبح اليوم اللي بعده');
select tst.eq(coalesce(ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": null}') ->> 'day_ends_at', '-'), '-', 'فاضي = 24 ساعة');
select tst.eq(ph.save_settings(ph.settings_get() || '{"day_starts_at": 6, "day_ends_at": 23, "currency": "SAR"}') ->> 'currency', 'SAR', 'ريال سعودي');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"currency": "USD"}')$$, 'العملة مش معروفة', 'عملة مش في القايمة');
select tst.fails($$select ph.close_backup_due()$$, 'permission denied', 'نسخة القفل للجهاز بس');
reset role;
-- البيع لحد 11 بالليل: قبلها مفيش نسخة، وبعدها نسخة واحدة (ولحد بداية اليوم الجديد مفيش تاني)
select tst.eq(ph.close_backup_due('2026-12-10 22:00+02'), false, 'قبل نهاية الشغل: لأ');
select tst.eq((select count(*) from ph.refresh_requests where kind = 'backup'), 0::bigint, 'ومفيش طلب');
select tst.eq(ph.close_backup_due('2026-12-10 23:30+02'), true, 'بعد نهاية الشغل: نسخة');
select tst.eq((select count(*) from ph.refresh_requests where kind = 'backup' and done_at is null), 1::bigint, 'طلب نسخة للجهاز');
select tst.eq(ph.close_backup_due('2026-12-11 01:00+02'), false, 'بعد نص الليل (لسه نفس اليوم): مفيش تاني');
update ph.settings set day_ends_at = null where id = 1;
delete from ph.refresh_requests where kind = 'backup';
select tst.eq(ph.close_backup_due('2026-12-10 23:30+02'), false, 'من غير «نهاية الشغل»: مفيش نسخة قفل');
rollback;

-- الدفعة 123: تاب «أخرى» في كارت الصنف: «ملاحظات» و«صورة الصنف» (الصور جوه الدفتر، لحد 10، والأساسية)
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12301, 'DEMO PIC TAB', 1, 10, false), (12302, 'DEMO PIC SYRUP', 1, 20, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select coalesce(notes, '-') from ph.items where id = 12301), '-', 'من غير ملاحظات من الأول');
update ph.items set notes = 'DEMO: يتحفظ في التلاجة' where id = 12301;
select tst.eq((select notes from ph.items where id = 12301), 'DEMO: يتحفظ في التلاجة', 'الملاحظات بتتحفظ من الكارت');
select tst.fails($$update ph.items set notes = repeat('x', 4001) where id = 12301$$, 'violates check constraint', 'لحد 4000 حرف (زي xMemo)');
select set_config('tst.p1', ph.item_pic_add(12301, 'data:image/jpeg;base64,/9j/AAAA') ->> 'id', true);
select tst.eq((select concat_ws(' / ', count(*), bool_and(is_main)) from ph.item_pics where item_id = 12301), '1 / t', 'أول صورة بقت الأساسية لوحدها');
select set_config('tst.p2', ph.item_pic_add(12301, 'data:image/png;base64,iVBORw0KGgo=') ->> 'id', true);
select tst.eq((select string_agg(is_main::text, ',' order by id) from ph.item_pics where item_id = 12301), 'true,false', 'التانية مش أساسية');
select tst.fails($$select ph.item_pic_add(12301, 'data:text/html;base64,PGI+')$$, 'الملف ده مش صورة', 'ملف مش صورة');
select tst.fails($$select ph.item_pic_add(12301, 'not a picture')$$, 'الملف ده مش صورة', 'ولا كلام');
select tst.fails(format('select ph.item_pic_add(12301, %L)', 'data:image/jpeg;base64,' || repeat('A', 1500001)), 'الصورة كبيرة', 'أكبر من الحد');
select tst.fails($$select ph.item_pic_add(99999999, 'data:image/jpeg;base64,/9j/')$$, 'الصنف ده مش موجود', 'صنف مش موجود');
select count(ph.item_pic_add(12301, 'data:image/jpeg;base64,/9j/BBBB')) from generate_series(1, 8);
select tst.eq((select count(*) from ph.item_pics where item_id = 12301), 10::bigint, '10 صور');
select tst.fails($$select ph.item_pic_add(12301, 'data:image/jpeg;base64,/9j/CCCC')$$, 'للصنف 10 صور: احذف صورة الأول', 'الحادية عشر لأ');
-- «خليها الأساسية» و«حذف»
select tst.eq(ph.item_pic_main(current_setting('tst.p2')::bigint) ->> 'main', current_setting('tst.p2'), 'التانية بقت الأساسية');
select tst.eq((select string_agg(id::text, ',') from ph.item_pics where item_id = 12301 and is_main), current_setting('tst.p2'), 'أساسية واحدة بس');
select tst.eq(ph.item_pic_delete(current_setting('tst.p2')::bigint) ->> 'main', current_setting('tst.p1'), 'حذف الأساسية: الأقدم بقت الأساسية');
select tst.eq((select concat_ws(' / ', count(*), count(*) filter (where is_main)) from ph.item_pics where item_id = 12301), '9 / 1', '9 صور وأساسية واحدة');
select tst.fails(format('select ph.item_pic_delete(%s)', current_setting('tst.p2')), 'مش موجودة', 'الحذف مرتين');
select tst.eq(concat_ws(' / ', ph.item_pics_stats() ->> 'items', ph.item_pics_stats() ->> 'pics'), '1 / 9', 'المالك بيشوف عددها في الإعدادات');
-- الكاشير بيشوف بس، والصيدلي بيضيف
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select count(*) from ph.item_pics where item_id = 12301), 9::bigint, 'الكاشير بيشوف الصور');
select tst.fails($$select ph.item_pic_add(12302, 'data:image/jpeg;base64,/9j/')$$, 'مش مسموح', 'ومايضيفش');
select tst.eq(ph.item_pics_stats() is null, true, 'ومالوش الإحصائية');
select tst.fails($$insert into ph.item_pics (item_id, data) values (12302, 'data:image/jpeg;base64,/9j/')$$, 'permission denied', 'ولا كتابة مباشرة على الجدول');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.item_pic_add(12302, 'data:image/webp;base64,UklGRg==') ->> 'main', 'true', 'الصيدلي بيضيف صورة');
reset role;
-- «يمكنه تعديل الاصناف» مقفولة: الصور كمان مرفوضة من الدفتر
update ph.staff set perms = coalesce(perms, '{}') || '{"change_item": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
select set_config('request.method', 'POST', true);
select set_config('request.path', '/rpc/item_pic_add', true);
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'من غير «يمكنه تعديل الاصناف»: مفيش صور');
select set_config('request.path', '', true);
-- الصنف لو اتمسح صوره بتتمسح معاه
delete from ph.items where id = 12302;
select tst.eq((select count(*) from ph.item_pics where item_id = 12302), 0::bigint, 'الصنف اتمسح وصوره معاه');
select tst.eq(concat_ws(' / ', has_function_privilege('anon', 'ph.item_pic_add(bigint, text)', 'execute'), has_table_privilege('authenticated', 'ph.item_pics', 'insert'),
                 has_function_privilege('authenticated', 'ph.item_pic_delete(bigint)', 'execute')), 'f / f / t', 'الصلاحيات');
rollback;

-- الدفعة 124: «حساب الارباح» لكل صنف: أساس بيختاره صاحب الصيدلية. القانون (آخر شرا) مابيتغيرش، وتكلفة البيعة بطريقة الصنف
-- بتتسجل جنبه، و«تقرير أرباح المبيعات» بيحسب بيها لما يختار basis = 'item' بس
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (12401, 'DEMO PM LAW', 1, 20, false), (12402, 'DEMO PM FIXED', 2, 20, false), (12403, 'DEMO PM PCT', 1, 20, false), (12404, 'DEMO PM AVG', 1, 20, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- الأربعة بخصم 50 (العلبة 10)، وبعدها DEMO PM AVG تاني بخصم 20 (16): متوسطه 13 والقانون 16
select ph.save_purchase(jsonb_build_object('client_uuid', '12412412-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-PM-A', 'invoice_date', current_date - 2,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12401, 'packs', 5, 'disc', 50), jsonb_build_object('item_id', 12402, 'packs', 5, 'disc', 50),
                             jsonb_build_object('item_id', 12403, 'packs', 5, 'disc', 50), jsonb_build_object('item_id', 12404, 'packs', 5, 'disc', 50))));
select ph.save_purchase(jsonb_build_object('client_uuid', '12412412-0000-0000-0000-000000000002', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-PM-B', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12404, 'packs', 5, 'disc', 20))));
-- من الكارت (PATCH على الصنف): 3 في العلبة (العلبة جزئين)، 25%، المتوسط
update ph.items set profit_method = 'fixed', profit_value = 3 where id = 12402;
update ph.items set profit_method = 'pct', profit_value = 25 where id = 12403;
update ph.items set profit_method = 'avg' where id = 12404;
select tst.eq((select string_agg(id || ':' || coalesce(profit_method, '-'), ' ' order by id) from ph.items where id between 12401 and 12404),
              '12401:- 12402:fixed 12403:pct 12404:avg', 'المالك بيحفظ «حساب الارباح» من الكارت');
select tst.fails($$update ph.items set profit_method = 'pct', profit_value = 120 where id = 12401$$, 'items_profit_value_check', 'النسبة لحد 100');
select tst.fails($$update ph.items set profit_method = 'fixed', profit_value = null where id = 12401$$, 'items_profit_value_check', 'القيمة الثابتة لازم رقم');
select tst.fails($$update ph.items set profit_method = 'max' where id = 12401$$, 'violates check constraint', 'طريقة مش معروفة');
select tst.eq((select string_agg(x ->> 'item_id' || ':' || coalesce(x ->> 'method', '-') || ':' || coalesce(x ->> 'value', '-') || ':' || (x ->> 'parts'), ' ')
               from jsonb_array_elements(ph.bill_costs('{"items": [12401, 12402, 12403]}')) x),
              '12401:-:-:1 12402:fixed:3.00:2 12403:pct:25.00:1', '«ارباح الفاتورة» بيعرف طريقة كل صنف');
reset role;
select set_config('tst.pmv', (select sum(ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 1, 0), ph.offer_pct(i.id, now()))) from ph.items i
                              where i.id between 12401 and 12404)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.pms', ph.post_sale(jsonb_build_object('client_uuid', '12412412-0000-0000-0000-000000000011',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12401, 'packs', 1), jsonb_build_object('item_id', 12402, 'packs', 1),
                             jsonb_build_object('item_id', 12403, 'packs', 1), jsonb_build_object('item_id', 12404, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.pmv')::numeric)))) ->> 'sale_id', false);
select tst.fails($$select * from ph.sale_line_item_costs$$, 'permission denied', 'تكلفة «حساب الارباح» مش مقروءة مباشرة');
-- يوم الصيدلية (القاهرة)، مش current_date بتاع السيرفر: CI بعد 22:00 UTC كان بيدوّر في اليوم اللي فات
select set_config('tst.pmd', (now() at time zone 'Africa/Cairo')::date::text, false);
select set_config('tst.pml', (ph.report_profit(jsonb_build_object('from', current_setting('tst.pmd'), 'to', current_setting('tst.pmd'), 'by', 'item_sum'))) ::text, false);
select set_config('tst.pmi', (ph.report_profit(jsonb_build_object('from', current_setting('tst.pmd'), 'to', current_setting('tst.pmd'), 'by', 'item_sum', 'basis', 'item'))) ::text, false);
select tst.fails($$select ph.report_profit('{"basis": "card"}')$$, 'أساس التكلفة', 'أساس مش معروف');
reset role;
select tst.eq((select string_agg(sl.item_id || ':' || round(c.law_cost * sl.qty_units, 2), ' ' order by sl.item_id)
               from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.pms')::bigint),
              '12401:10.00 12402:10.00 12403:10.00 12404:16.00', 'القانون زي ما هو: آخر فاتورة شرا لكل الأصناف');
select tst.eq((select string_agg(sl.item_id || ':' || c.method || ' ' || round(c.item_cost * sl.qty_units, 2), ' ' order by sl.item_id)
               from ph.sale_line_item_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.pms')::bigint),
              '12402:fixed 17.00 12403:pct 15.00 12404:avg 13.00', 'طريقة الصنف جنبه: الثابتة 20 − 3 = 17، النسبة 20 − 25% = 15، المتوسط 13 (والصنف اللي مالوش طريقة مالوش سطر)');
select tst.eq((select string_agg(x ->> 'code' || ':' || (x ->> 'cost'), ' ' order by (x ->> 'code')::int) from jsonb_array_elements(current_setting('tst.pml')::jsonb -> 'rows') x
               where (x ->> 'code')::int between 12401 and 12404) || ' / ' || (current_setting('tst.pml')::jsonb ->> 'basis'),
              '12401:10.00 12402:10.00 12403:10.00 12404:16.00 / law', 'التقرير بيفتح على القانون');
select tst.eq((select string_agg(x ->> 'code' || ':' || (x ->> 'cost'), ' ' order by (x ->> 'code')::int) from jsonb_array_elements(current_setting('tst.pmi')::jsonb -> 'rows') x
               where (x ->> 'code')::int between 12401 and 12404) || ' / ' || (current_setting('tst.pmi')::jsonb ->> 'basis'),
              '12401:10.00 12402:17.00 12403:15.00 12404:13.00 / item', 'ولما يختار «حساب الارباح»: بطريقة كل صنف، واللي مالوش على القانون');
select tst.eq(round(ph.law_unit_cost(12404, ph.business_day()), 2), 16.00::numeric, 'والقانون للصنف ده لسه 16 (الشغل الأوتوماتيك عليه)');
rollback;

-- الدفعة 125: «صنف له رقم متسلسل» و«ارقام متسلسلة» و«صنف له ضمان»: الكارت بيضيف ويمسح، والبيع بيسجّل الرقم (واللي مش متسجل
-- بيتسجل)، والمباع مايتمسحش ومايتباعش تاني، والمرتجع بيرجّعه
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, has_serial, has_guaranty, guaranty_info) values
  (12501, 'DEMO SN DEVICE', 1, 100, false, true, true, 'DEMO: ضمان سنة');
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '12512512-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-SN-A', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12501, 'packs', 4, 'disc', 20))));
select tst.eq(ph.item_serial_add(12501, '  SN-A1 ') ->> 'serial', 'SN-A1', 'رقم جديد من الكارت من غير المسافات');
select ph.item_serial_add(12501, 'SN-A2');
select tst.fails($$select ph.item_serial_add(12501, 'sn-a1')$$, 'متسجل للصنف قبل كده', 'نفس الرقم بحروف تانية لأ');
select tst.fails($$select ph.item_serial_add(12501, '  ')$$, 'اكتب الرقم المتسلسل', 'فاضي لأ');
select tst.fails($$select ph.item_serial_add(12501, repeat('x', 26))$$, 'لحد 25 حرف', 'أطول من 25 لأ');
select tst.eq((select concat_ws(' / ', v ->> 'has_serial', v ->> 'guaranty') from (select ph.pos_item('12501') as v) x), 'true / DEMO: ضمان سنة',
              'شاشة البيع بتعرف الرقم والضمان');
reset role;
select set_config('tst.snv', (select ph.offer_value(ph.line_value(i.public_price, i.pack_parts, 1, 0), ph.offer_pct(i.id, now())) * 2 from ph.items i where i.id = 12501)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.item_serial_add(12501, 'SN-C')$$, 'مش مسموح', 'الكاشير مايضيفش أرقام');
select set_config('tst.sns', ph.post_sale(jsonb_build_object('client_uuid', '12512512-0000-0000-0000-000000000011',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12501, 'packs', 1), jsonb_build_object('item_id', 12501, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.snv')::numeric)))) ->> 'sale_id', false);
select set_config('tst.snp', jsonb_build_object('sale_id', current_setting('tst.sns')::bigint, 'serials', jsonb_build_array(
  jsonb_build_object('item_id', 12501, 'serial', 'sn-a1'), jsonb_build_object('item_id', 12501, 'serial', 'SN-NEW')))::text, false);
select tst.eq(ph.sale_serials(current_setting('tst.snp')::jsonb) ->> 'saved', '2', 'الكاشير بيسجّل رقمين مع البيعة: واحد من الكارت وواحد جديد');
select tst.eq(ph.sale_serials(current_setting('tst.snp')::jsonb) ->> 'saved', '0', 'تاني مرة لنفس الفاتورة: مفيش حاجة بتتكرر');
select tst.fails(format($$select ph.sale_serials('{"sale_id": %s, "serials": [{"item_id": 12501, "serial": "SN-A2"}]}')$$, current_setting('tst.sns')),
                 'مش في الفاتورة دي', 'سطور الصنف كلها ليها أرقام');
reset role;
select tst.eq((select string_agg(x.serial || ':' || x.sold || ':' || (x.sale_line_id is not null), ' | ' order by x.serial) from ph.item_serials x where x.item_id = 12501),
              'SN-A1:true:true | SN-A2:false:false | SN-NEW:true:true', 'المباع مربوط بسطر البيع، والتاني لسه');
select tst.eq((select count(distinct x.sale_line_id) from ph.item_serials x where x.sale_id = current_setting('tst.sns')::bigint), 2::bigint, 'كل رقم على سطر');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format($$select ph.item_serial_delete(%s)$$, (select id from ph.item_serials where serial = 'SN-NEW')), 'اتباع: مايتمسحش', 'المباع مايتمسحش');
select set_config('tst.sn2', ph.post_sale(jsonb_build_object('client_uuid', '12512512-0000-0000-0000-000000000012',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12501, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', current_setting('tst.snv')::numeric / 2)))) ->> 'sale_id', false);
select tst.fails(format($$select ph.sale_serials('{"sale_id": %s, "serials": [{"item_id": 12501, "serial": "SN-NEW"}]}')$$, current_setting('tst.sn2')),
                 'اتباع قبل كده', 'الرقم المباع مايتباعش تاني');
-- مرتجع السطر اللي عليه SN-A1: الرقم بيرجع «مش مباع»
select ph.post_sale_return(jsonb_build_object('client_uuid', '12512512-0000-0000-0000-000000000021', 'sale_id', current_setting('tst.sns')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select sale_line_id from ph.item_serials where serial = 'SN-A1'), 'qty_units', 1))));
reset role;
select tst.eq((select concat_ws(' / ', sold, sale_id is null, sale_line_id is null) from ph.item_serials where serial = 'SN-A1'), 'f / t / t', 'المرتجع رجّع الرقم');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.item_serial_delete((select id from ph.item_serials where serial = 'SN-A2')) ? 'deleted', true, 'اللي مااتباعش بيتمسح');
select tst.fails($$select * from ph.item_serials where false; insert into ph.item_serials (item_id, serial) values (12501, 'SN-Z')$$, 'permission denied', 'ولا كتابة مباشرة');
reset role;
-- «يمكنه تعديل الاصناف» مقفولة: الأرقام كمان مرفوضة من الدفتر، والبيع شغال
update ph.staff set role = 'pharmacist', perms = '{"change_item": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
select set_config('request.method', 'POST', true);
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('request.path', '/rpc/item_serial_add', true);
select tst.fails($$select ph.menu_gate()$$, 'لا تمكنك من اجراء اى تعديلات على الاصناف', 'من غير «يمكنه تعديل الاصناف»: مفيش أرقام');
select set_config('request.path', '/rpc/sale_serials', true);
select ph.menu_gate();
select set_config('request.path', '', true);
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.item_serial_add(bigint, text)', 'execute'),
                                has_function_privilege('authenticated', 'ph.sale_return_serial()', 'execute'),
                                has_function_privilege('authenticated', 'ph.sale_serials(jsonb)', 'execute'))), 'f / f / t', 'الصلاحيات');
rollback;

-- الدفعة 126: «ادخل رقم التعريف الخاص بك» مع كل بيعة (فارما فلاي UsePinNumberInSales): الفاتورة والمرتجع باسم الموظف، والرقم الغلط
-- = مفيش فاتورة، والموظف اللي ساب رقمه مايتقبلش؛ «متابعة المبيعات» بالموظف؛ و«الوزن» في كارت الصنف
begin;
update ph.employees set pin = null where pin is not null;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12601, 'DEMO PIN ITEM', 1, 50, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.settings_get() ->> 'pin_in_sales', 'false', 'من الأول مقفول');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"pin_in_sales": true}')$$, 'مفيش موظف ليه «رقم التعريف الشخصى»', 'مايتفتحش من غير ولا رقم');
select set_config('tst.e1', ph.emp_save('{"kind": "employee", "name": "موظف برقم", "pin": "4321"}') ->> 'id', false);
select set_config('tst.e2', ph.emp_save('{"kind": "employee", "name": "موظف ساب برقم", "pin": "8765", "left_on": "2020-01-01"}') ->> 'id', false);
select ph.emp_save('{"kind": "delivery", "name": "مندوب برقم", "pin": "5555"}');
select tst.eq(ph.save_settings(ph.settings_get() || '{"pin_in_sales": true}') ->> 'pin_in_sales', 'true', 'اتفتح');
select tst.eq(ph.receipt_info() ->> 'pin_in_sales', 'true', 'شاشة البيع بتعرف');
select ph.save_purchase(jsonb_build_object('client_uuid', '12612612-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-PIN-A', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12601, 'packs', 6, 'disc', 20))));
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.sale_pin_check(' 4321 ') ->> 'name', 'موظف برقم', 'الكاشير بيكتب رقمه والشاشة بتقول اسمه');
select tst.fails($$select ph.sale_pin_check('1111')$$, 'رقم التعريف غير صحيح', 'رقم مش موجود');
select tst.fails($$select ph.sale_pin_check('12a')$$, 'أرقام بس', 'حروف لأ');
select tst.fails($$select ph.sale_pin_check('8765')$$, 'ساب الشغل', 'الموظف اللي ساب رقمه مايتقبلش');
select tst.fails($$select ph.sale_pin_check('5555')$$, 'رقم التعريف غير صحيح', 'رقم المندوب مش رقم بياع');
select tst.fails($$select ph.post_sale_pin('{"client_uuid": "12612612-0000-0000-0000-000000000011", "pin": "1111", "lines": [{"item_id": 12601, "packs": 1}], "payments": [{"method": "cash", "amount": 50}]}')$$,
                 'رقم التعريف غير صحيح', 'الرقم الغلط: مفيش فاتورة');
reset role;
select tst.eq((select count(*) from ph.sales where client_uuid = '12612612-0000-0000-0000-000000000011'), 0::bigint, 'ماتحفظتش');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select set_config('tst.ps', ph.post_sale_pin('{"client_uuid": "12612612-0000-0000-0000-000000000012", "pin": "4321", "lines": [{"item_id": 12601, "packs": 2}], "payments": [{"method": "cash", "amount": 100}]}')::text, false);
select tst.eq(current_setting('tst.ps')::jsonb ->> 'employee', 'موظف برقم', 'اتحفظت والرد فيه اسم الموظف');
select tst.eq(ph.post_sale_pin('{"client_uuid": "12612612-0000-0000-0000-000000000012", "pin": "4321", "lines": [{"item_id": 12601, "packs": 2}], "payments": [{"method": "cash", "amount": 100}]}') ->> 'repeat',
              'true', 'نفس الفاتورة تاني (النت قطع): مابتتكررش');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');   -- المرتجع للصيدلي وفوق
select set_config('tst.pr', ph.post_sale_return_pin(jsonb_build_object('client_uuid', '12612612-0000-0000-0000-000000000021', 'pin', '4321',
  'sale_id', (current_setting('tst.ps')::jsonb ->> 'sale_id')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select min(id) from ph.sale_lines where sale_id = (current_setting('tst.ps')::jsonb ->> 'sale_id')::bigint), 'qty_units', 1)))) ::text, false);
select tst.eq(current_setting('tst.pr')::jsonb ->> 'employee', 'موظف برقم', 'المرتجع كمان باسم الموظف');
select ph.post_sale(jsonb_build_object('client_uuid', '12612612-0000-0000-0000-000000000013', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12601, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 50))));
reset role;
select tst.eq((select concat_ws(' / ', (select e.name from ph.sales s join ph.sale_employees se on se.sale_id = s.id join ph.employees e on e.id = se.employee_id where s.client_uuid = '12612612-0000-0000-0000-000000000012'),
                                (select e.name from ph.sale_returns r join ph.sale_return_employees re on re.return_id = r.id join ph.employees e on e.id = re.employee_id where r.client_uuid = '12612612-0000-0000-0000-000000000021'),
                                (select count(*) from ph.sales s where s.client_uuid = '12612612-0000-0000-0000-000000000013' and not exists (select 1 from ph.sale_employees se where se.sale_id = s.id)))),
              'موظف برقم / موظف برقم / 1', 'الفاتورة والمرتجع على الموظف، والبيع العادي من غير');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', x ->> 'sales_n', x ->> 'returns_n', x -> 'rows' -> 0 ->> 'emp')
               from (select ph.sales_follow(jsonb_build_object('kind', 'all', 'employee_id', current_setting('tst.e1')::integer)) as x) y),
              '1 / 1 / موظف برقم', '«كروت الموظفين ← متابعة المبيعات»: بيعته ومرتجعه بس');
select tst.eq(ph.sales_follow(jsonb_build_object('kind', 'all', 'employee_id', current_setting('tst.e2')::integer)) ->> 'n', '0', 'والموظف التاني مالوش');
-- «الوزن»
update ph.items set weight = 0.25 where id = 12601;
select tst.fails($$update ph.items set weight = -1 where id = 12601$$, 'check', 'الوزن مايبقاش بالسالب');
reset role;
select set_config('request.method', 'POST', true);
select set_config('request.path', '/rpc/post_sale_pin', true);
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select ph.menu_gate();
select set_config('request.path', '', true);
select tst.eq((select concat_ws(' / ', has_function_privilege('authenticated', 'ph.pin_employee(text)', 'execute'),
                                has_function_privilege('anon', 'ph.post_sale_pin(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.post_sale_pin(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.post_sale_return_pin(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.sale_pin_check(text)', 'execute'),
                                has_table_privilege('authenticated', 'ph.sale_employees', 'select'))), 'f / f / t / t / t / f', 'الصلاحيات');
rollback;

-- الدفعة 127: «اظهار الصنف بتقرير النواقص بعد بيعه» (فارما فلاي ReorderEnableViaSales): مقفول من الأول، ولما يتفتح البيع و«خروج بضائع»
-- بيرجّعوا الصنف لـ «نواقص كل الشركات»؛ اللي في «النواقص العامة» بيفضل فيها، والخروج بيمسح ملاحظة الطلب زي فارما فلاي
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (12701, 'DEMO REORDER A', 1, 20, false), (12702, 'DEMO REORDER B', 1, 20, false), (12703, 'DEMO REORDER GEN', 1, 20, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '12712712-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-REORDER-A', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12701, 'packs', 6), jsonb_build_object('item_id', 12702, 'packs', 6),
  jsonb_build_object('item_id', 12703, 'packs', 6))));
reset role;
update ph.items set reorder_visible = false, reorder_general = (id = 12703), reorder_note = case when id = 12702 then 'DEMO: اتطلب' end where id in (12701, 12702, 12703);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.settings_get() ->> 'reorder_via_sales', 'false', 'من الأول مقفول');
select ph.post_sale('{"client_uuid": "12712712-0000-0000-0000-000000000011", "lines": [{"item_id": 12701, "packs": 1}], "payments": [{"method": "cash", "amount": 20}]}');
reset role;
select tst.eq((select reorder_visible from ph.items where id = 12701), false, 'مقفول: البيع مابيلمسش النواقص');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.save_settings(ph.settings_get() || '{"reorder_via_sales": true}') ->> 'reorder_via_sales', 'true', 'اتفتح');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select ph.post_sale('{"client_uuid": "12712712-0000-0000-0000-000000000012", "lines": [{"item_id": 12701, "packs": 1}, {"item_id": 12702, "packs": 1}, {"item_id": 12703, "packs": 1}],
  "payments": [{"method": "cash", "amount": 60}]}');
reset role;
select tst.eq((select string_agg(id || ':' || reorder_visible || ':' || reorder_general || ':' || coalesce(reorder_note, '-'), ' | ' order by id) from ph.items where id in (12701, 12702, 12703)),
              '12701:true:false:- | 12702:true:false:DEMO: اتطلب | 12703:false:true:-', 'البيع: الصنف في نواقص كل الشركات وملاحظته زي ما هي، والعام فضل عام');
update ph.items set reorder_visible = false where id in (12701, 12702);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.ex', ph.save_exchange('{"name": "DEMO تبادل"}') ->> 'id', false);
select ph.save_exchange_doc(jsonb_build_object('client_uuid', '12712712-0000-0000-0000-000000000021', 'exchange_id', current_setting('tst.ex')::bigint, 'direction', 'in',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12701, 'packs', 1))));
select ph.save_exchange_doc(jsonb_build_object('client_uuid', '12712712-0000-0000-0000-000000000022', 'exchange_id', current_setting('tst.ex')::bigint, 'direction', 'out',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12702, 'packs', 1))));
reset role;
select tst.eq((select string_agg(id || ':' || reorder_visible || ':' || coalesce(reorder_note, '-'), ' | ' order by id) from ph.items where id in (12701, 12702)),
              '12701:false:- | 12702:true:-', '«دخول بضائع» مابيلمسش، و«خروج بضائع» بيرجّعه للنواقص ويمسح ملاحظة الطلب');
select tst.eq((select concat_ws(' / ', has_function_privilege('authenticated', 'ph.reorder_after_sale()', 'execute'),
                                has_function_privilege('authenticated', 'ph.reorder_after_exchange()', 'execute'))), 'f / f', 'الصلاحيات');
rollback;
-- الدفعة 128: «تقرير النواقص» زي فارما فلاي: «لكل الشركات الموردة لاخر …» (ناقص من = ReOrderDateRank)، و«تحويل الاصناف الناقصة منذ مدة كبيرة
-- الى النواقص العامة»، والأعمدة الزيادة (الحد الأقصى، حجم الطلب، آخر وقت طلب، الموجود فى المخزن الافتراضى)
begin;
insert into ph.categories (code, name_ar) values ('demo_period', 'DEMO فئة المدة');
select set_config('tst.cat', (select id from ph.categories where code = 'demo_period')::text, false);
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, max_stock, order_size, category_id) values
  (12801, 'DEMO PERIOD NEW', 1, 20, false, 10, 4, current_setting('tst.cat')::smallint),
  (12802, 'DEMO PERIOD OLD', 1, 20, false, 0, 0, current_setting('tst.cat')::smallint),
  (12803, 'DEMO PERIOD NONE', 1, 20, false, 0, 0, current_setting('tst.cat')::smallint);
update ph.items set reorder_visible = true, reorder_note = case when id = 12802 then 'DEMO: اتطلب' end where id in (12801, 12802, 12803);
select tst.eq((select count(*) from ph.items where id in (12801, 12802, 12803) and reorder_at = now())::int, 3, 'رجوع النواقص = «ناقص من» دلوقتي');
update ph.items set reorder_at = case id when 12801 then ph.shortage_cut(7) + interval '1 hour' when 12802 then ph.shortage_cut(7) - interval '1 hour' end
where id in (12801, 12802, 12803);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
update ph.items set bag_id = current_setting('tst.sup')::int where id = 12802;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.r', ph.shortages(jsonb_build_object('list', 'all', 'days', 7, 'category_id', current_setting('tst.cat')::int))::text, false);
select tst.eq((select string_agg(r ->> 'code', ',') from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') r), '12801', 'لاخر اسبوع: اللي «ناقص من» جوه المدة بس');
select tst.eq((current_setting('tst.r')::jsonb ->> 'days') || ' / ' || (current_setting('tst.r')::jsonb ->> 'old'), '7 / 1', 'والعدد الأقدم من المدة (الفاضي مش محسوب)');
select tst.eq((select concat_ws(' / ', r ->> 'max', r ->> 'order_size', r ->> 'in_default', (r ->> 'since') is not null, r ->> 'last_order')
               from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') r), '10.00 / 4.00 / 0.0 / t', 'الأعمدة الزيادة');
select tst.eq((select count(*) from jsonb_array_elements(ph.shortages(jsonb_build_object('list', 'all', 'category_id', current_setting('tst.cat')::int)) -> 'rows'))::int, 3, 'غير محدد: الكل');
select tst.eq(ph.shortages(jsonb_build_object('list', 'general', 'days', 7, 'category_id', current_setting('tst.cat')::int)) ->> 'days', null, 'المدة لـ «لكل الشركات الموردة» بس');
select tst.fails($$select ph.shortages('{"list": "all", "days": 0}')$$, 'المدة من 1 لـ 365', 'المدة صفر');
select tst.fails($$select ph.shortage_old_to_general('{}')$$, 'اختار المدة الأول', 'التحويل من غير مدة');
select tst.fails($$select ph.shortage_old_to_general('{"days": "x"}')$$, 'عدد أيام', 'المدة مش رقم');
select tst.eq(ph.shortage_old_to_general(jsonb_build_object('days', 7, 'category_id', current_setting('tst.cat')::int)) ->> 'n', '1', '«عدد الاصناف التى تم ارسالها الى النواقص العامة = 1»');
reset role;
select tst.eq((select string_agg(id || ':' || reorder_visible || ':' || reorder_general || ':' || coalesce(bag_id::text, '-') || ':' || coalesce(reorder_note, '-'), ' | ' order by id)
               from ph.items where id in (12801, 12802, 12803)),
              '12801:true:false:-:- | 12802:false:true:-:- | 12803:true:false:-:-', 'زي فارما فلاي: العامة، من غير حقيبة ولا ملاحظة؛ والجديد والفاضي فضلوا');
-- البيع بيسجل «ناقص من» (آخر بيع) حتى والاختيار مقفول، ومابيرجّعش الصنف للنواقص
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '12812812-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-PERIOD', 'lines', jsonb_build_array(jsonb_build_object('item_id', 12802, 'packs', 6))));
select ph.post_sale('{"client_uuid": "12812812-0000-0000-0000-000000000011", "lines": [{"item_id": 12802, "packs": 1}], "payments": [{"method": "cash", "amount": 20}]}');
reset role;
select tst.eq((select (i.reorder_at = s.at)::text || ':' || i.reorder_visible || ':' || i.reorder_general from ph.items i, ph.sales s where i.id = 12802 and s.client_uuid = '12812812-0000-0000-0000-000000000011'),
              'true:false:true', 'البيع: «ناقص من» = وقت البيعة، والصنف فضل في العامة');
-- أمر شراء من التقرير = «آخر وقت طلب»
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.shortage_po(jsonb_build_object('supplier_id', current_setting('tst.sup')::int, 'lines', jsonb_build_array(jsonb_build_object('id', 12801, 'packs', 2))));
select tst.eq((select (r ->> 'last_order') is not null from jsonb_array_elements(ph.shortages(jsonb_build_object('list', 'all', 'days', 7, 'category_id', current_setting('tst.cat')::int)) -> 'rows') r),
              true, '«آخر وقت طلب» بعد أمر الشراء');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.shortage_old_to_general('{"days": 7}')$$, 'مش مسموح', 'الكاشير لأ');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('authenticated', 'ph.shortage_old_to_general(jsonb)', 'execute'),
                                has_function_privilege('anon', 'ph.shortage_old_to_general(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.shortage_cut(integer)', 'execute'),
                                has_function_privilege('authenticated', 'ph.import_reorder_dates()', 'execute'),
                                has_function_privilege('authenticated', 'ph.items_reorder_at()', 'execute'),
                                has_function_privilege('authenticated', 'ph.po_lines_last_order()', 'execute'),
                                (select count(*) from ph.menu_rpcs where path = 'rpc/shortage_old_to_general'))), 't / f / f / f / f / f / 1', 'الصلاحيات');
rollback;

-- الدفعة 129: «تقرير اصناف احتمال إنتهاء صلاحيتها»: أقرب صلاحية قبل نهاية السنة، المتوقع بيعه = متوسط 90 يوم × الأيام لحد الصلاحية،
-- والمطلوب تصريفه = رصيد أقرب صلاحية ناقص المتوقع بيعه
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (12901, 'DEMO RISK A', 1, 10, true), (12902, 'DEMO RISK B', 2, 40, true), (12903, 'DEMO RISK NOEXP', 1, 10, false), (12904, 'DEMO RISK FAST', 1, 5, true);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 12901, 'packs', 40, 'expiry', ph.business_day() + 30, 'unit_cost', 5),
  jsonb_build_object('item_id', 12901, 'packs', 5, 'expiry', ph.business_day() + 400, 'unit_cost', 5),
  jsonb_build_object('item_id', 12902, 'packs', 4, 'expiry', ph.business_day() + 60, 'unit_cost', 20),
  jsonb_build_object('item_id', 12903, 'packs', 3, 'expiry', ph.business_day() + 20, 'unit_cost', 5),
  jsonb_build_object('item_id', 12904, 'packs', 32, 'expiry', ph.business_day() + 30, 'unit_cost', 2)));
select ph.post_sale('{"client_uuid": "12912912-0000-0000-0000-000000000001", "lines": [{"item_id": 12901, "packs": 9}, {"item_id": 12904, "packs": 30}], "payments": [{"method": "cash", "amount": 240}]}');
select set_config('tst.y', extract(year from ph.business_day() + 60)::text, false);
select set_config('tst.r', ph.report_expiry_risk(jsonb_build_object('year', current_setting('tst.y')::int))::text, false);
select tst.eq((select string_agg(concat_ws(':', r ->> 'code', r ->> 'balance', r ->> 'near', r ->> 'expected', r ->> 'to_sell', r ->> 'value'), ' | ' order by (r ->> 'expiry'), r ->> 'code')
               from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') r where (r ->> 'code')::bigint between 12901 and 12904),
              '12901:36.00:31.00:3.0:28.0:280.00 | 12902:4.00:4.00:0.0:4.0:160.00', 'المتوقع بيعه والمطلوب تصريفه (اللي بيتباع بسرعة واللي مالوش صلاحية برّه)');
select tst.eq((select string_agg(concat_ws(':', r ->> 'code', r ->> 'to_sell'), ' | ' order by r ->> 'code')
               from jsonb_array_elements(ph.report_expiry_risk(jsonb_build_object('year', current_setting('tst.y')::int, 'all', true)) -> 'rows') r
               where (r ->> 'code')::bigint between 12901 and 12904), '12901:28.0 | 12902:4.0 | 12904:0.0', '«كل الأصناف»: اللي هيخلص قبل صلاحيته كمان');
select tst.fails($$select ph.report_expiry_risk(jsonb_build_object('year', extract(year from ph.business_day())::int - 1))$$, 'السنة من', 'سنة عدّت');
select tst.fails($$select ph.report_expiry_risk('{"year": "x"}')$$, 'ادخل السنة', 'السنة مش رقم');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.report_expiry_risk('{}')$$, 'مش مسموح', 'الكاشير لأ');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.report_expiry_risk(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.report_expiry_risk(jsonb)', 'execute'),
                                (select count(*) from ph.menu_rpcs where path = 'rpc/report_expiry_risk'))), 'f / t / 1', 'الصلاحيات');
rollback;

-- الدفعة 130: «تعديل سعر بيع الاصناف حسب القرار»: معاينة القرار (النسبة أو أقل زيادة، الأكبر)، المنشور (باركود / اسم / سعر قديم / أقرب اسم)،
-- التنفيذ كعملية في سجل الأسعار، و«رجوع» بيرجّع اللي لسه زي ما هو بس
begin;
insert into ph.main_categories (no, name) values (13001, 'demo decree');
select set_config('tst.mc', (select id from ph.main_categories where no = 13001)::text, false);
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, variable_price, main_category_id) values
  (13001, 'DEMO DECREE A', 1, 5, false, false, current_setting('tst.mc')::smallint),
  (13002, 'DEMO DECREE B', 2, 25, true, false, current_setting('tst.mc')::smallint),
  (13003, 'DEMO DECREE C', 1, 30, false, false, current_setting('tst.mc')::smallint),
  (13004, 'DEMO DECREE D', 1, 31, false, false, current_setting('tst.mc')::smallint),
  (13005, 'DEMO DECREE E', 1, 10, false, true, current_setting('tst.mc')::smallint),
  (13006, 'DEMO DECREE F', 1, 12.10, false, false, current_setting('tst.mc')::smallint),
  (13007, 'DEMO TWIN', 1, 10, false, false, null), (13008, 'DEMO TWIN', 1, 20, false, false, null);
insert into ph.item_barcodes values ('6221300100013', 13003);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 13002, 'packs', 3, 'expiry', ph.business_day() + 300, 'unit_cost', 10)));
select set_config('tst.r', ph.price_decree_preview(jsonb_build_object('main_category_id', current_setting('tst.mc')::int))::text, false);
select tst.eq((select string_agg(concat(r ->> 'id', ':', r ->> 'old', '>', r ->> 'new'), ' | ') from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') r),
              '13001:5.00>7.00 | 13002:25.00>30.00 | 13003:30.00>36.00 | 13006:12.10>14.52', 'القرار: 30 جنيه، 20% أو 2 جنيه (الأكبر)، من غير اللي فوق 30 والسعر المتغير');
select tst.eq((select string_agg(concat(r ->> 'id', ':', r ->> 'new'), ' | ') from jsonb_array_elements(ph.price_decree_preview(jsonb_build_object(
                 'main_category_id', current_setting('tst.mc')::int, 'round', 0.25, 'stock_only', false, 'pct', 10, 'min_inc', 0, 'limit', 13)) -> 'rows') r),
              '13001:5.50 | 13006:13.50', 'نسبة تانية وحد تاني والتقريب لأقرب 25 قرش لفوق');
select tst.eq((select string_agg(concat(r ->> 'id', ':', r ->> 'stock'), ' | ') from jsonb_array_elements(ph.price_decree_preview(jsonb_build_object(
                 'main_category_id', current_setting('tst.mc')::int, 'stock_only', true)) -> 'rows') r), '13002:3.00', 'اللي ليه رصيد بس');
select tst.fails($$select ph.price_decree_preview('{"pct": 0, "min_inc": 0}')$$, 'اكتب النسبة', 'من غير زيادة');
select tst.fails($$select ph.price_decree_preview('{"round": 0.3}')$$, 'التقريب', 'تقريب مش من الاختيارات');
select tst.fails($$select ph.price_decree_preview('{"limit": "x"}')$$, 'الأرقام مش مظبوطة', 'حد السعر مش رقم');
select set_config('tst.run1', (ph.price_apply(jsonb_build_object('kind', 'decree', 'note', 'قرار تجربة',
  'rows', (select jsonb_agg(jsonb_build_object('id', (r ->> 'id')::bigint, 'price', (r ->> 'new')::numeric)) from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') r))) ->> 'run'), false);
-- المنشور
select set_config('tst.m', ph.price_list_match(jsonb_build_object('rows', jsonb_build_array(
  jsonb_build_object('name', 'demo  decree-a', 'price', '8'),
  jsonb_build_object('name', 'DEMO DECREE B.', 'price', 30),
  jsonb_build_object('name', 'OTHER NAME', 'barcode', '6221300100013', 'price', 40),
  jsonb_build_object('name', 'DEMO TWIN', 'old_price', 20, 'price', 22),
  jsonb_build_object('name', 'DEMO DECREE FF', 'price', 15),
  jsonb_build_object('name', 'QWXYZ PLMK', 'price', 9),
  jsonb_build_object('name', 'DEMO DECREE G', 'price', 'abc'))))::text, false);
select tst.eq((select string_agg(concat(r ->> 'n', ':', r ->> 'status', ':', coalesce(r ->> 'id', '-')), ' | ') from jsonb_array_elements(current_setting('tst.m')::jsonb -> 'rows') r),
              '1:change:13001 | 2:same:13002 | 3:change:13003 | 4:change:13008 | 5:guess:13006 | 6:none:- | 7:bad:-', 'المنشور: الاسم من غير علامات، الباركود، السعر القديم، أقرب اسم');
select tst.eq((select concat_ws(' / ', m ->> 'change', m ->> 'same', m ->> 'guess', m ->> 'none', m ->> 'bad') from (select current_setting('tst.m')::jsonb m) x), '3 / 1 / 1 / 1 / 1', 'العدد');
select set_config('tst.run2', (ph.price_apply(jsonb_build_object('kind', 'list',
  'rows', (select jsonb_agg(jsonb_build_object('id', (r ->> 'id')::bigint, 'price', (r ->> 'new')::numeric)) from jsonb_array_elements(current_setting('tst.m')::jsonb -> 'rows') r where r ->> 'status' = 'change'))) ->> 'run'), false);
select tst.fails($$select ph.price_apply('{"kind": "list", "rows": [{"id": 13001, "price": 8}]}')$$, 'مفيش صنف سعره اتغير', 'الأسعار زي ما هي');
select tst.fails($$select ph.price_apply('{"kind": "list", "rows": [{"id": 13001, "price": 0}]}')$$, 'فيه سعر مش مظبوط', 'سعر صفر');
select tst.fails($$select ph.price_apply('{"kind": "list", "rows": [{"id": 13001, "price": 9}, {"id": 13001, "price": 10}]}')$$, 'متكرر', 'صنف مرتين');
reset role;
select tst.eq((select string_agg(id || ':' || public_price, ' | ' order by id) from ph.items where id between 13001 and 13008),
              '13001:8.00 | 13002:30.00 | 13003:40.00 | 13004:31.00 | 13005:10.00 | 13006:14.52 | 13007:10.00 | 13008:22.00', 'الأسعار بعد القرار والمنشور');
select tst.eq((select string_agg(source || ':' || count, ' | ' order by source) from (select source, count(*) from ph.price_changes where item_id between 13001 and 13008 group by 1) x),
              'decree:4 | list:3', 'سجل الأسعار: المصدر');
select tst.eq((select count(*) from ph.price_changes where run_id = current_setting('tst.run1')::bigint)::int, 4, 'وكل سطر برقم عمليته');
-- «رجوع»: المنشور كله، وبعدين القرار (والصنف اللي اتغير بإيده بعده بيفضل)
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.price_run_undo(jsonb_build_object('id', current_setting('tst.run2')::bigint)) - 'run')::text, '{"n": 3, "skipped": 0}', 'رجوع عن المنشور');
reset role;
update ph.items set public_price = 33 where id = 13002;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.u', ph.price_run_undo(jsonb_build_object('id', current_setting('tst.run1')::bigint))::text, false);
select tst.eq((current_setting('tst.u')::jsonb - 'run')::text, '{"n": 3, "skipped": 1}', 'رجوع عن القرار: اللي اتغير بعده بيفضل');
select tst.fails(format($$select ph.price_run_undo('{"id": %s}')$$, current_setting('tst.run1')), 'اترجع فيها قبل كده', 'رجوع مرتين');
select tst.fails(format($$select ph.price_run_undo('{"id": %s}')$$, current_setting('tst.u')::jsonb ->> 'run'), 'مفيش رجوع عن الرجوع', 'رجوع عن الرجوع');
select tst.eq((select string_agg(concat(r ->> 'kind', ':', r ->> 'items', ':', r ->> 'undone'), ' | ') from jsonb_array_elements(ph.price_runs()) r),
              'undo:3:false | undo:3:false | list:3:true | decree:4:true', 'العمليات: الأحدث فوق');
reset role;
select tst.eq((select string_agg(id || ':' || public_price, ' | ' order by id) from ph.items where id in (13001, 13002, 13003, 13006, 13008)),
              '13001:5.00 | 13002:33.00 | 13003:30.00 | 13006:12.10 | 13008:20.00', 'الأسعار رجعت');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.price_decree_preview('{}')$$, 'مش مسموح', 'الكاشير لأ (معاينة)');
select tst.fails($$select ph.price_apply('{"kind": "decree", "rows": [{"id": 13001, "price": 9}]}')$$, 'مش مسموح', 'الكاشير لأ (تنفيذ)');
select tst.eq(ph.price_runs(), '[]'::jsonb, 'والعمليات مش ليه');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.price_apply(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.price_apply(jsonb)', 'execute'),
                                has_table_privilege('authenticated', 'ph.price_runs', 'select'), (select count(*) from ph.menu_rpcs where keys = '{pricedecree}'))), 'f / t / f / 5', 'الصلاحيات');
rollback;

-- الدفعة 131: «تنفيذ أمر تصنيع» و«صنف (له رصيد) يصنع من المكونات التالية»: الوصفة في الكارت بتكلفتها بالقانون، المكونات بتطلع بأقرب صلاحية،
-- الصنف بيدخل بتكلفتها وأقرب صلاحية فيها، «تعديل امر تصنيع» بيرجّع الحركة القديمة، والبيع بياخد تكلفة الأمر
begin;
update ph.settings set allow_negative_stock = false where id = 1;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values
  (13101, 'DEMO MADE CREAM', 1, 50, true, true), (13102, 'DEMO BASE', 10, 30, true, true), (13103, 'DEMO OIL', 1, 8, true, true),
  (13104, 'DEMO KIT', 1, 9, false, false), (13105, 'DEMO SERVICE', 1, 5, false, false);
insert into ph.item_contents (master_item_id, item_id, qty_units) values (13104, 13103, 1);
insert into ph.item_cost_points (item_id, day, unit_cost) values (13103, ph.business_day() - 1, 3);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 13102, 'packs', 5, 'expiry', ph.business_day() + 200, 'unit_cost', 2),
  jsonb_build_object('item_id', 13102, 'packs', 2, 'expiry', ph.business_day() + 100, 'unit_cost', 2),
  jsonb_build_object('item_id', 13103, 'packs', 10, 'expiry', ph.business_day() + 300, 'unit_cost', 4)));
-- الكارت: الصنف اللي هيتصنع لسه مالوش علامة، فمكونات البيع لسه مسموحة؛ بعد العلامة لأ
select tst.fails($$select ph.item_recipe_set('{"item_id": 13101, "lines": [{"item_id": 13101, "qty_units": 1}]}')$$, 'مايبقاش مكوّن لنفسه', 'الوصفة: الصنف مش مكوّن لنفسه');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13101, "lines": [{"item_id": 13105, "qty_units": 1}]}')$$, 'مالوش رصيد في المخزن', 'المكوّن لازم له رصيد');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13101, "lines": [{"item_id": 13102, "qty_units": 0}]}')$$, 'كمية «DEMO BASE» مش مظبوطة', 'الكمية أكبر من صفر');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13104, "lines": [{"item_id": 13102, "qty_units": 1}]}')$$, 'له مكونات بتتخصم', 'الكارت اللي مكوناته بتتخصم مع البيع مايتصنعش');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13101, "manufactured": false, "lines": [{"item_id": 13102, "qty_units": 1}]}')$$, 'علّم «صنف (له رصيد)', 'الوصفة من غير العلامة');
select set_config('tst.r', ph.item_recipe_set('{"item_id": 13101, "manufactured": true, "lines": [{"item_id": 13102, "qty_units": 15}, {"item_id": 13103, "qty_units": 1}]}')::text, false);
select tst.eq((select concat_ws(' / ', r ->> 'manufactured', r ->> 'total_cost', (select string_agg(concat(x ->> 'item_id', ':', x ->> 'qty_units', ':', x ->> 'cost'), ' ' order by x ->> 'item_id')
               from jsonb_array_elements(r -> 'lines') x)) from (select current_setting('tst.r')::jsonb r) y),
              'true / 33.00 / 13102:15.0000:30.00 13103:1.0000:3.00', '«اجمالى تكلفة الاصناف» لعبوة: المكوّن بآخر فاتورة شرا، واللي مالوش بآخر تكلفة');
select tst.fails($$select ph.item_contents_set('{"item_id": 13101, "lines": [{"item_id": 13103, "qty_units": 1}]}')$$, 'الصنف ده بيتصنع', 'الصنف المصنّع مايبقاش له مكونات بتتخصم مع البيع');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13102, "lines": [{"item_id": 13101, "qty_units": 1}]}')$$, 'بيتصنع من الصنف ده', 'مفيش لف: المكوّن مايتصنعش من الصنف بتاعه');
-- «المطلوب والموجود» قبل الحفظ
select set_config('tst.n', ph.manufacture_need('{"lines": [{"item_id": 13101, "packs": 4}]}')::text, false);
select tst.eq((select concat_ws(' / ', n ->> 'total_cost', n ->> 'short', (select string_agg(concat(x ->> 'item_id', ':', x ->> 'need', ':', x ->> 'have', ':', x ->> 'short'), ' ' order by x ->> 'item_id')
               from jsonb_array_elements(n -> 'parts') x)) from (select current_setting('tst.n')::jsonb n) y),
              '132.00 / 0 / 13102:60.00:70.00:false 13103:4.00:10.00:false', 'المطلوب من كل مكوّن والموجود');
select tst.eq((ph.manufacture_need('{"lines": [{"item_id": 13101, "packs": 5}]}') ->> 'short')::int, 1, 'والناقص');
-- الحفظ
select set_config('tst.o', ph.save_manufacture(jsonb_build_object('client_uuid', '13113113-0000-0000-0000-000000000001', 'no', '1', 'memo', ' DEMO تشغيلة ',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 13101, 'packs', 4, 'memo', 'DEMO سطر'))))::text, false);
select tst.eq((current_setting('tst.o')::jsonb - 'id')::text, '{"no": "1", "lines": 1, "edited": false, "repeat": false, "total_cost": 132.00}', 'أمر التشغيل اتحفظ بتكلفة المكونات');
select tst.eq((ph.save_manufacture(jsonb_build_object('client_uuid', '13113113-0000-0000-0000-000000000001', 'no', '1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 13101, 'packs', 4)))) ->> 'repeat')::boolean, true, 'الطلب مرتين مابيتكررش');
reset role;
select tst.eq((select string_agg(item_id || ':' || units, ' ' order by item_id) from (select s.item_id, sum(s.qty_units) as units from ph.stock_balances s where s.item_id between 13101 and 13103 group by 1) x),
              '13101:4.00 13102:10.00 13103:6.00', 'المكونات طلعت والصنف دخل');
select tst.eq((select string_agg(to_char(b.expiry - ph.business_day(), 'FM999') || '=' || s.qty_units, ' ' order by b.expiry) from ph.stock_balances s join ph.batches b on b.id = s.batch_id where s.item_id = 13102),
              '100=0.00 200=10.00', 'بأقرب صلاحية الأول');
select tst.eq((select concat_ws(' / ', b.source, b.unit_cost, b.expiry - ph.business_day(), (select c.unit_cost from ph.item_cost_points c where c.manufacture_id is not null and c.item_id = 13101))
               from ph.batches b where b.item_id = 13101), 'manufacture / 33.0000 / 100 / 33.0000', 'تشغيلة الصنف: تكلفة المكونات وأقرب صلاحية فيها، ونقطة في قانون التكلفة');
select tst.eq((select concat_ws(' / ', o.no, o.memo, o.total_cost, l.packs, l.memo, l.price) from ph.manufacture_orders o join ph.manufacture_lines l on l.order_id = o.id where o.no = '1'),
              '1 / DEMO تشغيلة / 132.00 / 4 / DEMO سطر / 50.00', 'الأمر وسطره');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(x ->> 'op', ' | ') from jsonb_array_elements(ph.item_moves(13101)) x), 'امر تصنيع', 'حركة الصنف: «امر تصنيع»');
select tst.eq((select string_agg(distinct x ->> 'op', ' | ') from jsonb_array_elements(ph.item_moves(13102)) x where (x ->> 'qty')::numeric < 0),
              'صنف مستخدم كمكون فى عملية تصنيع', 'والمكوّن «صنف مستخدم كمكون فى عملية تصنيع»');
select tst.eq((select x ->> 'no' from jsonb_array_elements(ph.item_moves(13101)) x limit 1), '1', 'برقم أمر التشغيل');
select tst.fails($$select ph.save_manufacture('{"no": "1", "lines": [{"item_id": 13101, "packs": 1}]}')$$, 'متسجل قبل كده', 'الرقم مايتكررش');
select tst.fails($$select ph.save_manufacture('{"no": "2", "lines": [{"item_id": 13103, "packs": 1}]}')$$, 'مش صنف بيتصنع', 'الصنف لازم عليه العلامة');
select tst.fails($$select ph.save_manufacture('{"no": "2", "lines": [{"item_id": 13101, "packs": 1.5}]}')$$, 'عدد عبوات صحيح', 'العبوات عدد صحيح');
select tst.fails($$select ph.save_manufacture(jsonb_build_object('no', '2', 'day', ph.business_day() + 1, 'lines', jsonb_build_array(jsonb_build_object('item_id', 13101, 'packs', 1))))$$,
                 'بعد النهارده', 'التاريخ مش بعد النهارده');
select tst.fails($$select ph.save_manufacture('{"no": " ", "lines": [{"item_id": 13101, "packs": 1}]}')$$, 'اكتب رقم أمر التشغيل', 'من غير رقم');
select tst.fails($$select ph.save_manufacture('{"no": "2", "lines": [{"item_id": 13101, "packs": 1}]}')$$, 'الرصيد مايكفيش', 'المكونات مش مكفية');
-- «تعديل امر تصنيع»: الحركة القديمة بترجع والجديدة بتتسجل
select ph.save_manufacture(jsonb_build_object('id', (current_setting('tst.o')::jsonb ->> 'id')::bigint, 'no', '1', 'memo', 'DEMO بعد التعديل',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 13101, 'packs', 2))));
reset role;
select tst.eq((select string_agg(item_id || ':' || units, ' ' order by item_id) from (select s.item_id, sum(s.qty_units) as units from ph.stock_balances s where s.item_id between 13101 and 13103 group by 1) x),
              '13101:2.00 13102:40.00 13103:8.00', 'بعد التعديل: المكونات رجعت وطلعت بالكمية الجديدة');
select tst.eq((select count(*) from ph.item_cost_points c where c.item_id = 13101)::int, 1, 'ونقطة التكلفة اتكتبت تاني');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(x ->> 'op', ' | ') from jsonb_array_elements(ph.item_moves(13101)) x), 'تعديل امر تصنيع | تعديل امر تصنيع | امر تصنيع', '«تعديل امر تصنيع»');
select set_config('tst.d', ph.manufacture_order((current_setting('tst.o')::jsonb ->> 'id')::bigint)::text, false);
select tst.eq((select concat_ws(' / ', d ->> 'memo', d ->> 'edits', d ->> 'total_cost', (select string_agg(concat(x ->> 'item_id', ':', x ->> 'units'), ' ' order by x ->> 'item_id') from jsonb_array_elements(d -> 'parts') x))
               from (select current_setting('tst.d')::jsonb d) y), 'DEMO بعد التعديل / 1 / 66.00 / 13102:30.00 13103:2.00', 'الأمر: الملاحظات والمكونات اللي اتصرفت فعلًا');
-- بيع الصنف المصنّع: تكلفته بالقانون = تكلفة أمر التصنيع
select ph.post_sale('{"client_uuid": "13113113-0000-0000-0000-000000000011", "lines": [{"item_id": 13101, "packs": 1}], "payments": [{"method": "cash", "amount": 50}]}');
select tst.fails(format($$select ph.save_manufacture('{"id": %s, "no": "1", "lines": [{"item_id": 13101, "packs": 3}]}')$$, current_setting('tst.o')::jsonb ->> 'id'),
                 'الرصيد مايكفيش', 'التعديل مايرجّعش أكتر من الموجود من الصنف (اتباع منه)');
select tst.eq((select concat_ws(' / ', r ->> 'next_no', jsonb_array_length(r -> 'rows'), r -> 'rows' -> 0 ->> 'items', r -> 'rows' -> 0 ->> 'edited')
               from (select ph.manufacture_list('{}') r) y), '2 / 1 / DEMO MADE CREAM / true', '«بحث»: الأوامر والرقم اللي بعده');
select tst.eq(jsonb_array_length(ph.manufacture_list('{"q": "مش موجود"}') -> 'rows'), 0, 'والبحث بالرقم أو الملاحظة أو الصنف');
reset role;
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id join ph.sales s on s.id = l.sale_id
               where s.client_uuid = '13113113-0000-0000-0000-000000000011'), 33.0000::numeric, 'البيع: تكلفة الصنف المصنّع بالقانون = أمر التصنيع');
select tst.fails($$update ph.items set track_stock = false where id = 13101$$, 'لازم له رصيد', 'الصنف المصنّع مايبقاش «ليس له رصيد» من الكارت');
select tst.fails($$update ph.items set manufactured = true where id = 13104$$, 'له مكونات بتتخصم', 'ولا الكارت اللي مكوناته بتتخصم يتعلّم من غير الوصفة');
-- الكاشير: الوصفة من غير تكلفة، ومن غير أوامر
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.item_recipe(13101) ->> 'total_cost', null, 'الكاشير بيشوف الوصفة من غير تكلفة');
select tst.fails($$select ph.save_manufacture('{"no": "9", "lines": [{"item_id": 13101, "packs": 1}]}')$$, 'مش مسموح', 'الكاشير لأ');
select tst.fails($$select ph.item_recipe_set('{"item_id": 13101, "lines": []}')$$, 'مش مسموح', 'ولا يعدّل الوصفة');
-- شيل العلامة: الوصفة بتتمسح والصنف بيفضل برصيده
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.item_recipe_set('{"item_id": 13101, "manufactured": false, "lines": []}') -> 'lines', '[]'::jsonb, 'شيل العلامة = الوصفة فاضية');
reset role;
select tst.eq((select manufactured::text || ' / ' || (select sum(qty_units) from ph.stock_balances where item_id = 13101) from ph.items where id = 13101), 'false / 1.00', 'والرصيد زي ما هو');
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.save_manufacture(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.save_manufacture(jsonb)', 'execute'),
                                has_function_privilege('authenticated', 'ph.import_manufacture()', 'execute'), has_table_privilege('authenticated', 'ph.manufacture_orders', 'select'),
                                has_table_privilege('authenticated', 'ph.item_recipes', 'insert'),
                                (select count(*) from ph.menu_rpcs where keys = '{manufacture}'), (select count(*) from ph.menu_rpcs where path in ('rpc/item_recipe', 'rpc/item_recipe_set')))),
              'f / t / f / f / f / 4 / 2', 'الصلاحيات');
rollback;

-- الدفعة 132: «بحث عن مستند» (فارما فلاي TicketFinderForm): الفاتورة بكود البيع أو اليوم و«فيها صنف»، وتفاصيلها باللي رجع من كل صنف،
-- والمرتجع المربوط بيها بنصيبه من خصمها، ومايترجعش أكتر من اللي فاضل
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit) values
  (13201, 'DEMO FIND TAB', 10, 50, false, true, true), (13202, 'DEMO FIND SYRUP', 1, 30, false, true, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 13201, 'packs', 5, 'unit_cost', 30), jsonb_build_object('item_id', 13202, 'packs', 5, 'unit_cost', 20)));
-- علبة و5 شرايط (75) + 2 شراب (60) = 135، وخصم 13.50 = 10%
select set_config('tst.fs', ph.post_sale('{"client_uuid": "13213213-0000-0000-0000-000000000001", "lines": [{"item_id": 13201, "packs": 1, "units": 5}, {"item_id": 13202, "packs": 2}],
  "discount": 13.50, "payments": [{"method": "cash", "amount": 121.50}]}')::text, false);
select set_config('tst.fsid', current_setting('tst.fs')::jsonb ->> 'sale_id', false);
select set_config('tst.fsno', (select no from ph.sales where id = current_setting('tst.fsid')::bigint), false);
select tst.eq((select string_agg(x ->> 'no', ',') from jsonb_array_elements(ph.find_sale_doc(jsonb_build_object('q', current_setting('tst.fsno')))) x),
              current_setting('tst.fsno'), 'بحث عن مستند: بكود البيع كامل');
select tst.eq((select count(*)::text from jsonb_array_elements(ph.find_sale_doc(jsonb_build_object('q', ltrim(split_part(current_setting('tst.fsno'), '-', 3), '0')))) x
               where x ->> 'no' = current_setting('tst.fsno')), '1', 'وبالرقم بس');
select tst.eq(jsonb_array_length(ph.find_sale_doc('{"q": "S-1999-999999"}'))::text, '0', 'كود مش موجود: مفيش');
select tst.eq((select concat_ws(' / ', x ->> 'lines', x ->> 'items', x ->> 'total', x ->> 'returned')
               from jsonb_array_elements(ph.find_sale_doc(jsonb_build_object('day', ph.business_day(), 'item', 'demo find sy'))) x where x ->> 'no' = current_setting('tst.fsno')),
              '2 / DEMO FIND TAB · DEMO FIND SYRUP / 121.50 / 0', 'باليوم و«فيها صنف» (أول الاسم)');
select tst.eq((select count(*)::text from jsonb_array_elements(ph.find_sale_doc(jsonb_build_object('day', ph.business_day(), 'item', '13202'))) x
               where x ->> 'no' = current_setting('tst.fsno')), '1', 'و«فيها صنف» بالكود');
select tst.eq(jsonb_array_length(ph.find_sale_doc(jsonb_build_object('day', ph.business_day(), 'item', 'DEMO NOTHING')))::text, '0', 'صنف مش فيها: مفيش');
select tst.fails($$select ph.find_sale_doc('{}')$$, 'اكتب كود البيع أو اختار التاريخ', 'من غير كود ولا تاريخ');
select tst.fails($$select ph.find_sale_doc('{"day": "11-12-2026"}')$$, 'التاريخ غلط', 'تاريخ بشكل غلط');
-- التفاصيل: نسبة اللي بيرجع من كل جنيه بعد خصم الفاتورة (0.9)، والسطور باللي اتباع واللي رجع
select tst.eq((select concat_ws(' / ', round((d ->> 'factor')::numeric, 4), d ->> 'refund',
                 (select string_agg(concat_ws(':', l ->> 'item_id', l ->> 'qty_units', l ->> 'line_total', l ->> 'returned'), ' ' order by (l ->> 'line_id')::bigint) from jsonb_array_elements(d -> 'lines') l))
               from (select ph.sale_doc(current_setting('tst.fsid')::bigint) d) x),
              '0.9000 / cash / 13201:15.00:75.00:0 13202:2.00:60.00:0', 'تفاصيل الفاتورة: نسبة الخصم والسطور');
select tst.fails($$select ph.sale_doc(-1)$$, 'الفاتورة مش موجودة', 'فاتورة مش موجودة');
-- مرتجع مربوط: 5 شرايط (75 × 5/15 × 0.9 = 22.50) + شراب (60 × 1/2 × 0.9 = 27) = 49.50
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select set_config('tst.fr', ph.post_sale_return(format('{"client_uuid": "13213213-0000-0000-0000-000000000002", "sale_id": %s, "refund": "cash", "lines": [%s]}',
  current_setting('tst.fsid'), (select string_agg(format('{"sale_line_id": %s, "qty_units": %s}', l.id, case l.item_id when 13201 then 5 else 1 end), ',' order by l.id)
                                from ph.sale_lines l where l.sale_id = current_setting('tst.fsid')::bigint))::jsonb)::text, false);
select tst.eq(round((current_setting('tst.fr')::jsonb ->> 'total')::numeric, 2)::text, '49.50', 'المرتجع من الفاتورة بنصيبه من خصمها');
select tst.eq((select concat_ws(' / ', (select string_agg(concat_ws(':', l ->> 'item_id', l ->> 'returned'), ' ' order by (l ->> 'line_id')::bigint) from jsonb_array_elements(d -> 'lines') l),
                                jsonb_array_length(d -> 'returns'), d -> 'returns' -> 0 ->> 'total')
               from (select ph.sale_doc(current_setting('tst.fsid')::bigint) d) x), '13201:5.00 13202:1.00 / 1 / 49.50', 'التفاصيل بعد المرتجع: اللي رجع من كل صنف والمرتجع');
select tst.eq((select x ->> 'returned' from jsonb_array_elements(ph.find_sale_doc(jsonb_build_object('q', current_setting('tst.fsno')))) x), '49.50', 'والبحث بيقول رجع منها كام');
select tst.fails(format($$select ph.post_sale_return('{"client_uuid": "13213213-0000-0000-0000-000000000003", "sale_id": %s, "refund": "cash", "lines": [{"sale_line_id": %s, "qty_units": 11}]}')$$,
                        current_setting('tst.fsid'), (select min(id) from ph.sale_lines where sale_id = current_setting('tst.fsid')::bigint and item_id = 13201)),
                 'مايتنفعش ترجّع', 'مايترجعش أكتر من اللي فاضل (10 شرايط)');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.find_sale_doc('{"q": "1"}')$$, 'مش مسموح', 'الكاشير لأ');
select tst.fails(format($$select ph.sale_doc(%s)$$, current_setting('tst.fsid')), 'مش مسموح', 'ولا يفتح الفاتورة');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.find_sale_doc(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.sale_doc(bigint)', 'execute'),
                                (select string_agg(keys::text, ' ' order by path) from ph.menu_rpcs where path in ('rpc/find_sale_doc', 'rpc/sale_doc')))),
              'f / t / {sales,returns,salesfollow} {sales,returns,salesfollow}', 'الصلاحيات');
rollback;

-- الدفعة 134: «مبيعات آجلة مع الاستبدال» و«مديونية عميل تبادل» (فارما فلاي PosCreditExchange / PosCreditExchangeBalance): عملية تبادل خاصة
-- بالعميل الآجل، ومديونيتها = المنصرف − المستلم في المفتوحة، لوحدها بعيد عن مديونية الآجل
begin;
insert into ph.customers (id, name, phone, credit_limit) values (13401, 'عميل تبادل تجربة', '201000013401', 500), (13402, 'عميل موقوف تجربة', '201000013402', 0);
update ph.customers set active = false where id = 13402;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit) values (13401, 'DEMO XC TAB', 1, 20, false, true, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 13401, 'packs', 10, 'unit_cost', 12)));
select set_config('tst.xc', ph.customer_exchange('{"customer_id": 13401}')::text, false);
select set_config('tst.xcid', current_setting('tst.xc')::jsonb ->> 'id', false);
select tst.eq((select concat_ws(' / ', x ->> 'name', x ->> 'customer', x ->> 'out_total', x ->> 'debt') from (select current_setting('tst.xc')::jsonb x) q),
              'آجل مع الاستبدال: عميل تبادل تجربة / عميل تبادل تجربة / 0 / 0', 'أول مرة: عملية تبادل باسم العميل');
select tst.eq(ph.customer_exchange('{"customer_id": 13401}') ->> 'id', current_setting('tst.xcid'), 'تاني مرة: نفس العملية المفتوحة');
select ph.save_exchange_doc(format('{"client_uuid": "13413413-0000-0000-0000-000000000001", "exchange_id": %s, "direction": "out", "lines": [{"item_id": 13401, "packs": 3}]}',
                                   current_setting('tst.xcid'))::jsonb);
select ph.save_exchange_doc(format('{"client_uuid": "13413413-0000-0000-0000-000000000002", "exchange_id": %s, "direction": "in", "lines": [{"item_id": 13401, "packs": 1}]}',
                                   current_setting('tst.xcid'))::jsonb);
select tst.eq(ph.customer_exchange('{"customer_id": 13401}') ->> 'debt', '40.00', 'مديونية التبادل = المنصرف (60) − المستلم (20)');
select tst.eq((select concat_ws(' / ', d ->> 'debt', jsonb_array_length(d -> 'ops'), d -> 'ops' -> 0 ->> 'out_total', d -> 'ops' -> 0 ->> 'in_total', d -> 'ops' -> 0 ->> 'settled')
               from (select ph.customer_exchange_debt(13401) d) q), '40.00 / 1 / 60.00 / 20.00 / false', '«مديونية عميل تبادل»');
select tst.eq((select x ->> 'customer' from jsonb_array_elements(ph.exchange_list()) x where x ->> 'id' = current_setting('tst.xcid')), 'عميل تبادل تجربة',
              '«عمليات تبادل البضائع» بتقول العميل');
select tst.eq((select sum(qty_units)::text from ph.stock_balances where item_id = 13401), '8.00', 'الرصيد: 10 − 3 + 1');
select ph.finish_exchange(format('{"id": %s, "out_discount": 0, "in_discount": 0}', current_setting('tst.xcid'))::jsonb);
select tst.eq(ph.customer_exchange_debt(13401) ->> 'debt', '0', 'بعد «انهاء عملية التبادل»: مفيش مديونية مفتوحة');
select tst.eq(((ph.customer_exchange('{"customer_id": 13401}') ->> 'id') <> current_setting('tst.xcid'))::text, 'true', 'وأول حركة بعدها: عملية جديدة له');
select tst.eq(jsonb_array_length(ph.customer_exchange_debt(13401) -> 'ops')::text, '2', 'والقديمة فاضلة في «مديونية عميل تبادل»');
select tst.fails($$select ph.customer_exchange('{"customer_id": 13402}')$$, 'موقوف', 'عميل موقوف لأ');
select tst.fails($$select ph.customer_exchange('{}')$$, 'اختار العميل', 'من غير عميل');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.customer_exchange('{"customer_id": 13401}')$$, 'مش مسموح', 'الصيدلي لأ');
select tst.fails($$select ph.customer_exchange_debt(13401)$$, 'مش مسموح', 'ولا يشوف مديونية التبادل');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.customer_exchange(jsonb)', 'execute'), has_function_privilege('authenticated', 'ph.customer_exchange_debt(bigint)', 'execute'),
                                (select count(*) from ph.menu_rpcs where path in ('rpc/customer_exchange', 'rpc/customer_exchange_debt')))),
              'f / t / 2', 'الصلاحيات');
rollback;

-- الدفعة 135: «فاتورة مبيعات غير مرصدة» و«متابعتها» (فارما فلاي frmPosFakeSales): فاتورة باسم العميل وتاريخ ووقت، بالأصناف وخصم،
-- مابتأثرش على الأرصدة ولا الخزنة، ومربوطة بفاتورة البيع الأصلية لو اتكتبت. للمالك والمدير، والحذف للمالك بس
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit) values
  (13501, 'DEMO UNP TAB', 2, 30, false, true, true), (13502, 'DEMO UNP SYRUP', 1, 10, false, true, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 13501, 'packs', 10, 'unit_cost', 20), jsonb_build_object('item_id', 13502, 'packs', 5, 'unit_cost', 6)));
select set_config('tst.uss', ph.post_sale(jsonb_build_object('client_uuid', '13513513-0000-0000-0000-000000000001',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 13501, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 30)))) ->> 'sale_id', false);
reset role;
select set_config('tst.usno', (select coalesce(legacy_no, no) from ph.sales where id = current_setting('tst.uss')::bigint), false);
select set_config('tst.usmm', (select count(*) from ph.money_moves)::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.us', ph.save_unposted_sale(jsonb_build_object('client_uuid', '13513513-0000-0000-0000-000000000011', 'customer_name', '  عميل   فاتورة ',
  'doc_at', '2026-11-01T10:30:00+02:00', 'discount', 5, 'sale_no', current_setting('tst.usno'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 13501, 'packs', 1, 'units', 1, 'price', 30), jsonb_build_object('item_id', 13502, 'packs', 2))))::text, false);
select tst.eq((select concat_ws(' / ', left(x ->> 'no', 3), x ->> 'gross', x ->> 'discount', x ->> 'net', x ->> 'repeat') from (select current_setting('tst.us')::jsonb x) q),
              'US- / 65.00 / 5.00 / 60.00 / false', 'الإجمالي (علبة وشريط 30 + 15 وشرابين 20) والخصم وبعد الخصم');
select tst.eq((ph.save_unposted_sale(jsonb_build_object('client_uuid', '13513513-0000-0000-0000-000000000011', 'customer_name', 'x', 'doc_at', now(), 'lines', '[{"item_id": 13502, "packs": 1}]'))
               ->> 'no') || ' ' || (current_setting('tst.us')::jsonb ->> 'no'), (current_setting('tst.us')::jsonb ->> 'no') || ' ' || (current_setting('tst.us')::jsonb ->> 'no'),
              'نفس الطلب مرتين: نفس الفاتورة');
reset role;
select tst.eq((select concat_ws(' / ', (select sum(qty_units) from ph.stock_balances where item_id = 13501), (select sum(qty_units) from ph.stock_balances where item_id = 13502),
                                (select count(*) from ph.money_moves)::text = current_setting('tst.usmm'))),
              '18.00 / 5.00 / t', 'غير مرصدة: الأرصدة زي ما هي بعد البيعة الأصلية، ومفيش حركة خزنة');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', x ->> 'customer', x ->> 'day', x ->> 'time', x ->> 'net', x ->> 'lines', x ->> 'sale_no' = current_setting('tst.usno'), x ->> 'by')
               from jsonb_array_elements(ph.unposted_sales_list('{"from": "2026-11-01", "to": "2026-11-01"}')) x),
              'عميل فاتورة / 2026-11-01 / 10:30 / 60.00 / 2 / t / المالك', '«متابعة فواتير المبيعات الغير مرصدة»: بالتاريخ المطبوع وفاتورة البيع ومين عملها');
select tst.eq(jsonb_array_length(ph.unposted_sales_list('{"from": "2026-11-02", "to": "2026-11-30"}'))::text, '0', 'بره الفترة مابتطلعش');
select tst.eq(jsonb_array_length(ph.unposted_sales_list('{"from": "2026-11-01", "to": "2026-11-01", "q": "فاتورة"}'))::text, '1', 'بحث بالاسم');
select tst.eq((select concat_ws(' / ', d ->> 'at', jsonb_array_length(d -> 'lines'), d -> 'lines' -> 0 ->> 'name', d -> 'lines' -> 0 ->> 'value', d -> 'lines' -> 1 ->> 'price')
               from (select ph.unposted_sale((current_setting('tst.us')::jsonb ->> 'id')::bigint) d) q),
              '2026-11-01T10:30:00 / 2 / DEMO UNP TAB / 45.00 / 10.00', 'الفاتورة للطباعة تاني (السعر الفاضي = سعر الصنف)');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": " ", "doc_at": "2026-11-01T10:00:00+02:00", "lines": [{"item_id": 13502, "packs": 1}]}')$$, 'اكتب اسم العميل', 'من غير اسم');
select tst.fails($$select ph.save_unposted_sale(jsonb_build_object('customer_name', 'أ', 'doc_at', now() + interval '1 day', 'lines', '[{"item_id": 13502, "packs": 1}]'::jsonb))$$, 'لسه ماجاش', 'تاريخ بعدين');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": "أ", "doc_at": "2026-11-01T10:00:00+02:00", "discount": 11, "lines": [{"item_id": 13502, "packs": 1}]}')$$, 'الخصم أكبر من الفاتورة', 'خصم أكبر من الفاتورة');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": "أ", "doc_at": "2026-11-01T10:00:00+02:00", "sale_no": "NO-SUCH-1", "lines": [{"item_id": 13502, "packs": 1}]}')$$, 'مفيش فاتورة بيع بالرقم ده', 'رقم بيع مش موجود');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": "أ", "doc_at": "2026-11-01T10:00:00+02:00", "lines": []}')$$, 'مفيش أصناف', 'من غير أصناف');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": "أ", "doc_at": "2026-11-01T10:00:00+02:00", "lines": [{"item_id": 13502, "packs": 0}]}')$$, 'الكمية لازم أكبر من صفر', 'كمية صفر');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.save_unposted_sale('{"customer_name": "أ", "doc_at": "2026-11-01T10:00:00+02:00", "lines": [{"item_id": 13502, "packs": 1}]}')$$, 'مش مسموح', 'الصيدلي لأ');
select tst.fails($$select ph.unposted_sales_list('{}')$$, 'مش مسموح', 'ولا يشوف المتابعة');
reset role;
update ph.staff set role = 'manager' where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(left(ph.save_unposted_sale('{"customer_name": "عميل المدير", "doc_at": "2026-11-01T11:00:00+02:00", "lines": [{"item_id": 13502, "packs": 1}]}') ->> 'no', 3), 'US-', 'المدير يعمل فاتورة');
select tst.fails(format('select ph.delete_unposted_sale(%s)', current_setting('tst.us')::jsonb ->> 'id'), 'مش مسموح', 'والحذف للمالك بس');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.delete_unposted_sale((current_setting('tst.us')::jsonb ->> 'id')::bigint);
select tst.eq(jsonb_array_length(ph.unposted_sales_list('{"from": "2026-11-01", "to": "2026-11-01"}'))::text || ' / ' ||
              (select x ->> 'deleted' from jsonb_array_elements(ph.unposted_sales_list('{"from": "2026-11-01", "to": "2026-11-01", "deleted": true}')) x where x ->> 'customer' = 'عميل فاتورة'),
              '1 / true', 'المحذوفة بتختفي من المتابعة وبتفضل متعلّم عليها');
select tst.fails(format('select ph.delete_unposted_sale(%s)', current_setting('tst.us')::jsonb ->> 'id'), 'اتحذفت قبل كده', 'مرتين لأ');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.save_unposted_sale(jsonb)', 'execute'), has_table_privilege('authenticated', 'ph.unposted_sales', 'select'),
                                (select count(*) from ph.menu_rpcs where path like 'rpc/%unposted_sale%'))),
              'f / f / 4', 'الصلاحيات');
rollback;

-- الدفعة 136: «بيانات عميل مستشفى» (فارما فلاي PatientData، Cards.IsPatient): اللقب، الاسم، سنة الميلاد، الجنسية، العنوان، المدينة،
-- والاسم المكرر بين المرضى مرفوض. «تمكين العميل من الشراء نقدا» زي كارت التوصيل
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.pat', (ph.save_customer('{"patient": true, "name": "  مريض تجربة ", "title": "أستاذ", "birth_year": "1985", "nationality": " جنسية تجربة ",
  "city": "مدينة تجربة", "address": "عنوان تجربة", "phones": ["01001360001"], "cash_ok": true}') ->> 'id'), false);
select tst.eq((select concat_ws(':', name, is_patient, is_cash, is_credit, is_delivery, birth_year, nationality, city, title, address) from ph.customers where id = current_setting('tst.pat')::bigint),
              'مريض تجربة:t:t:f:f:1985:جنسية تجربة:مدينة تجربة:أستاذ:عنوان تجربة', 'كارت المريض: مش آجل ولا توصيل، ومسموح له يشتري نقدي');
select tst.eq((select concat_ws(':', c ->> 'is_patient', c ->> 'birth_year', c ->> 'nationality') from (select ph.customer_card(current_setting('tst.pat')::bigint) c) q),
              'true:1985:جنسية تجربة', 'الكارت بيرجع سنة الميلاد والجنسية');
select tst.fails($$select ph.save_customer('{"patient": true, "name": "مريض تجربة ", "phones": []}')$$, 'يوجد عميل مسجل بنفس الأسم من قبل', 'اسم مريض مكرر مرفوض (زي فارما فلاي)');
select tst.eq((ph.save_customer('{"name": "مريض تجربة", "phones": []}') ->> 'name'), 'مريض تجربة', 'عميل آجل بنفس الاسم عادي');
select tst.fails($$select ph.save_customer('{"patient": true, "name": "مريض قديم", "birth_year": "1850", "phones": []}')$$, 'سنة الميلاد مش مظبوطة', 'سنة قبل 1900');
select tst.fails($$select ph.save_customer('{"patient": true, "name": "مريض بكرة", "birth_year": "2999", "phones": []}')$$, 'سنة الميلاد مش مظبوطة', 'سنة لسه ماجتش');
select tst.fails($$select ph.save_customer('{"patient": true, "name": "مريض جنسية", "nationality": "جنسية طويلة جدا جدا جدا جدا جدا", "phones": []}')$$, 'الجنسية: 25 حرف', 'جنسية طويلة');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select ph.save_customer(jsonb_build_object('id', current_setting('tst.pat')::bigint, 'patient', true, 'name', 'مريض تجربة', 'title', '', 'birth_year', '',
  'nationality', 'جنسية تجربة', 'city', 'مدينة تجربة', 'address', 'عنوان تجربة', 'phones', jsonb_build_array('01001360001'), 'cash_ok', false));
select tst.eq((select concat_ws(':', is_patient, is_cash, coalesce(birth_year::text, '-'), coalesce(title, '-'), phone) from ph.customers where id = current_setting('tst.pat')::bigint),
              't:f:-:-:201001360001', 'الصيدلي يعدّل: بنفس الاسم عادي، وسنة الميلاد اتشالت، و«الشراء نقدا» اتشال');
reset role;
select tst.eq((select concat_ws(' / ', (select 'patientcards' = any (keys) from ph.menu_rpcs where path = 'rpc/save_customer'),
                                       (select 'patientcards' = any (keys) from ph.menu_rpcs where path = 'rpc/card_set_active'),
                                       has_function_privilege('authenticated', 'ph.import_patient_customers()', 'execute'))),
              't / t / f', 'الشاشة في القوايم، والنقل من فارما فلاي مش للمستخدمين');
rollback;

-- الدفعة 137: «بيانات عميل» الجملة (فارما فلاي CustomersWholeSalesData، Cards.IsCustomer): نوع التسعير وطريقة الدفع لازم، والاسم المكرر مرفوض،
-- والمندوبين من كروت الموظفين، والخصومات ونوع التسعير والضريبة للمالك والمدير بس
begin;
insert into ph.employees (id, no, name) values (13701, 13701, 'مندوب جملة تجربة'), (13702, 13702, 'مندوب موقوف تجربة');
update ph.employees set active = false where id = 13702;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', jsonb_array_length(l -> 'pay_methods') = (select count(*) from ph.payment_methods), l -> 'pay_methods' -> 0 ->> 'code', (select count(*) from jsonb_array_elements(l -> 'reps') r where r ->> 'name' like 'مندوب%تجربة'))
               from (select ph.wholesale_lists() l) q), 't / credit / 1', 'القوايم: طرق الدفع (آجل الأول) والموظفين الشغالين بس');
select tst.fails($$select ph.save_customer('{"wholesale": true, "name": "عميل جملة تجربة", "pay_method": "credit", "phones": []}')$$, 'لم يتم اختيار نوع التسعير', 'من غير نوع تسعير');
select tst.fails($$select ph.save_customer('{"wholesale": true, "name": "عميل جملة تجربة", "pricing_type": 2, "phones": []}')$$, 'لم يتم اختيار طريقة الدفع', 'من غير طريقة دفع');
select tst.fails($$select ph.save_customer('{"wholesale": true, "name": "عميل جملة تجربة", "pricing_type": 2, "pay_method": "credit", "line_discount": 120, "phones": []}')$$, 'من 0 لـ 100', 'خصم سطر 120%');
select tst.fails($$select ph.save_customer('{"wholesale": true, "name": "عميل جملة تجربة", "pricing_type": 2, "pay_method": "credit", "sales_rep_id": 13702, "phones": []}')$$, 'المندوب مش موجود أو موقوف', 'مندوب موقوف');
select set_config('tst.ws', (ph.save_customer('{"wholesale": true, "name": " عميل جملة تجربة ", "pricing_type": 2, "pay_method": "credit", "sales_rep_id": 13701,
  "credit_limit": 5000, "line_discount": 4.5, "extra_discount": 2, "extra_charge": 1, "fixed_fee": 3, "tax_enabled": true, "prefer_last_price": true,
  "address": "عنوان جملة", "city": "مدينة جملة", "area": "منطقة جملة", "phones": ["01001370001"]}') ->> 'id'), false);
select tst.eq((select concat_ws(':', name, is_wholesale, is_credit, is_cash, pricing_type, pay_method, sales_rep_id, dist_rep_id is null, credit_limit, line_discount, extra_discount, extra_charge, fixed_fee, tax_enabled, prefer_last_price, area, city)
               from ph.customers where id = current_setting('tst.ws')::bigint),
              'عميل جملة تجربة:t:f:f:2:credit:13701:t:5000.00:4.50:2.00:1.00:3.00:t:t:منطقة جملة:مدينة جملة', 'كارت الجملة: مش آجل ولا نقدي، بكل بياناته');
select tst.eq((select concat_ws(':', c ->> 'is_wholesale', c ->> 'pricing_type', c ->> 'pay_method', c ->> 'sales_rep_id', c ->> 'line_discount', c ->> 'tax_enabled') from (select ph.customer_card(current_setting('tst.ws')::bigint) c) q),
              'true:2:credit:13701:4.50:true', 'الكارت بيرجع بيانات الجملة');
select tst.fails($$select ph.save_customer('{"wholesale": true, "name": "عميل جملة تجربة", "pricing_type": 1, "pay_method": "credit", "phones": []}')$$, 'تم تسجيل اسم هذا العميل من قبل', 'اسم مكرر (زي فارما فلاي)');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
-- الصيدلي: يعدّل العنوان والمندوب (والباقي مبعوت زي ما هو أو مش مبعوت) لكن مايغيّرش الخصومات ولا نوع التسعير
select ph.save_customer(jsonb_build_object('id', current_setting('tst.ws')::bigint, 'wholesale', true, 'name', 'عميل جملة تجربة', 'pay_method', 'cash', 'sales_rep_id', null,
  'credit_limit', 5000, 'address', 'عنوان جديد', 'city', 'مدينة جملة', 'area', 'منطقة جملة', 'phones', jsonb_build_array('01001370001')));
select tst.eq((select concat_ws(':', pricing_type, pay_method, coalesce(sales_rep_id::text, '-'), line_discount, extra_discount, fixed_fee, tax_enabled, address) from ph.customers where id = current_setting('tst.ws')::bigint),
              '2:cash:-:4.50:2.00:3.00:t:عنوان جديد', 'الصيدلي غيّر العنوان وطريقة الدفع والمندوب، والخصومات زي ما هي');
select tst.fails(format('select ph.save_customer(%L::jsonb)', jsonb_build_object('id', current_setting('tst.ws')::bigint, 'wholesale', true, 'name', 'عميل جملة تجربة',
  'pricing_type', 3, 'pay_method', 'cash', 'phones', '[]'::jsonb)), 'للمالك والمدير بس', 'والصيدلي مايغيّرش نوع التسعير');
select tst.fails(format('select ph.save_customer(%L::jsonb)', jsonb_build_object('id', current_setting('tst.ws')::bigint, 'wholesale', true, 'name', 'عميل جملة تجربة',
  'line_discount', 10, 'pay_method', 'cash', 'phones', '[]'::jsonb)), 'للمالك والمدير بس', 'ولا خصم السطر');
reset role;
select tst.eq((select concat_ws(' / ', (select 'wholesalecards' = any (keys) from ph.menu_rpcs where path = 'rpc/save_customer'),
                                       (select keys::text from ph.menu_rpcs where path = 'rpc/wholesale_lists'),
                                       has_function_privilege('authenticated', 'ph.import_wholesale_customers()', 'execute'),
                                       has_function_privilege('anon', 'ph.wholesale_lists()', 'execute'))),
              't / {wholesalecards} / f / f', 'الصلاحيات');
rollback;

-- الدفعة 138: «مبيعات الجملة» (فارما فلاي wholeSales2): سعر الصنف من خصم الجملة / الموزع (أو «خصم السطر» أو آخر خصم للعميل)، من غير عروض،
-- و«خصم اضافى» و«اضافة» و«قيمة مضافة» و«ضريبة المبيعات» في الإجمالي، والدفع بطريقة الفاتورة
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit, wholesale_disc, dist_disc) values
  (13801, 'DEMO WS TAB', 1, 100, false, true, false, 10, 20), (13802, 'DEMO WS SYRUP', 10, 50, false, true, true, 0, 0);
insert into ph.employees (id, no, name) values (13801, 13801, 'مندوب جملة 138');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 13801, 'packs', 10, 'unit_cost', 60), jsonb_build_object('item_id', 13802, 'packs', 10, 'unit_cost', 30)));
-- عرض 30٪ على الشراب: البيع العادي بس
select ph.save_offer(jsonb_build_object('client_uuid', '13813813-0000-0000-0000-000000000009', 'name', 'عرض 138', 'pct', 30,
  'from', to_char(now() at time zone 'Africa/Cairo' - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI'),
  'to', to_char(now() at time zone 'Africa/Cairo' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI'), 'items', '[13802]'::jsonb));
select set_config('tst.wc', (ph.save_customer('{"wholesale": true, "name": "عميل جملة 138", "pricing_type": 2, "pay_method": "credit", "sales_rep_id": 13801,
  "credit_limit": 0, "line_discount": 5, "extra_discount": 2, "extra_charge": 1, "fixed_fee": 3, "tax_enabled": true, "prefer_last_price": true, "phones": []}') ->> 'id'), false);
select set_config('tst.nc', (ph.save_customer('{"name": "عميل آجل 138", "phones": []}') ->> 'id'), false);
select tst.eq((select concat_ws(' / ', s ->> 'tax_pct', s ->> 'next_code', s -> 'pay_methods' -> 0 ->> 'code',
                                (select count(*) from jsonb_array_elements(s -> 'reps') r where r ->> 'name' = 'مندوب جملة 138'))
               from (select ph.wholesale_setup() s) q), '14.00 / 1 / credit / 1', 'الشاشة: ضريبة المبيعات 14٪ والكود 1 وآجل الأول والمندوب');
select tst.eq((select concat_ws(' / ', ph.wholesale_line('13801', current_setting('tst.wc')::bigint, 2::smallint) ->> 'disc',
                                       ph.wholesale_line('13801', current_setting('tst.wc')::bigint, 3::smallint) ->> 'disc',
                                       ph.wholesale_line('13802', current_setting('tst.wc')::bigint, 2::smallint) ->> 'disc',
                                       ph.wholesale_line('13801', current_setting('tst.wc')::bigint, 1::smallint) ->> 'disc')),
              '10.00 / 20.00 / 5.00 / 5.00', 'خصم الصنف: الجملة 10 والموزع 20، ومن غير خصم = «خصم السطر» 5');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.set_wholesale_tax(10)$$, 'مش مسموح', 'نسبة الضريبة للمالك والمدير');
-- علبتين 13801 (200 − 10٪ = 180) + علبة و5 شرايط 13802 (75 − 5٪ = 71.25، من غير العرض) = 251.25؛ خصم اضافى 2٪ = 5.03؛ اضافة 1٪ = 2.46؛
-- ضريبة 14٪ على 248.68 = 34.82؛ قيمة مضافة 3 ← الإجمالي 286.50 آجل
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000001", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1}],
  "wholesale": {"total": 1}}')$$, current_setting('tst.nc')), 'مش عميل جملة', 'عميل مش جملة');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000001", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1}],
  "wholesale": {"pricing_type": 3}}')$$, current_setting('tst.wc')), 'للمالك والمدير بس', 'الصيدلي مايغيّرش نوع التسعير في الفاتورة');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000001", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1}],
  "wholesale": {"date": "2999-01-01"}}')$$, current_setting('tst.wc')), 'تاريخ الفاتورة مش مظبوط', 'تاريخ قدام');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000001", "customer_id": %s,
  "lines": [{"item_id": 13801, "packs": 2}, {"item_id": 13802, "packs": 1, "units": 5}], "wholesale": {"total": 280}}')$$, current_setting('tst.wc')),
  'حساب الفاتورة اتغيّر (الاجمالي 286.50', 'الإجمالي اللي الشاشة حسبته غلط');
select set_config('tst.ws1', ph.post_sale(format('{"client_uuid": "13813813-0000-0000-0000-000000000001", "customer_id": %s,
  "lines": [{"item_id": 13801, "packs": 2}, {"item_id": 13802, "packs": 1, "units": 5}], "wholesale": {"total": 286.50}}', current_setting('tst.wc'))::jsonb)::text, false);
select set_config('tst.ws1id', current_setting('tst.ws1')::jsonb ->> 'sale_id', false);
select tst.eq((select concat_ws(' / ', r ->> 'total', r ->> 'on_credit', r ->> 'paid', r ->> 'invoice_code') from (select current_setting('tst.ws1')::jsonb r) q),
              '286.50 / 286.50 / 0 / 1', 'فاتورة الجملة: 286.50 على الحساب، والكود 1');
reset role;
select tst.eq((select concat_ws(' / ', s.subtotal, s.discount, s.fee, s.vat, w.pricing_type, w.pay_method, w.sales_rep_id, w.charge, w.tax_pct, w.tax, w.fixed_fee)
               from ph.sales s join ph.sale_wholesale w on w.sale_id = s.id where s.id = current_setting('tst.ws1id')::bigint),
              '251.25 / 5.03 / 40.28 / 0.00 / 2 / credit / 13801 / 2.46 / 14.00 / 34.82 / 3.00', 'الرأس: الخصم والاضافة والضريبة والدمغة (من كارت العميل)');
select tst.eq((select string_agg(concat_ws(':', n, item_id, packs, units, public_price, disc_pct, value), ' ' order by n) from ph.sale_wholesale_lines where sale_id = current_setting('tst.ws1id')::bigint),
              '1:13801:2.00:0.00:100.00:10.00:180.00 2:13802:1.00:5.00:50.00:5.00:71.25', 'السطور: سعر الجمهور والخصم والقيمة');
select tst.eq((select count(*)::text from ph.sale_lines where sale_id = current_setting('tst.ws1id')::bigint and (offer_pct is not null or hand_disc)), '0', 'مفيش عرض ولا خصم بالإيد');
select tst.eq((select balance::text from ph.party_balances where party_type = 'customer' and party_id = current_setting('tst.wc')::bigint), '286.50', 'رصيد العميل');
set role authenticated;
select tst.eq((select concat_ws(':', count(*), max(x ->> 'balance')) from jsonb_array_elements(ph.rep_debts()) x where x ->> 'name' = 'عميل جملة 138'), '1:286.50', 'مديونيات المندوب: العميل برصيده');
select tst.eq((select count(*)::int from jsonb_array_elements(ph.rep_debts(999999)) x), 0, 'ومندوب تاني مالوش عملاء');
select tst.eq((select concat_ws(' / ', g ->> 'code', g ->> 'customer', g ->> 'rep', g ->> 'pay_name', jsonb_array_length(g -> 'lines'), g #>> '{lines,1,public_value}', g ->> 'total')
               from (select ph.wholesale_get(current_setting('tst.ws1id')::bigint) g) q),
              '1 / عميل جملة 138 / مندوب جملة 138 / آجل / 2 / 75.00 / 286.50', 'الفاتورة للطباعة');
select tst.eq((select bool_and(x ? 'expiry') from jsonb_array_elements(ph.wholesale_get(current_setting('tst.ws1id')::bigint) -> 'lines') x), true, 'وكل سطر فيه خانة الصلاحية');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000002", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1}],
  "wholesale": {"code": "1"}}')$$, current_setting('tst.wc')), 'مسجل على فاتورة تانية', 'الكود مايتكررش');
reset role;
update ph.staff set perms = coalesce(perms, '{}') || '{"sales_discount": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.fails(format($$select ph.post_sale('{"client_uuid": "13813813-0000-0000-0000-000000000002", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1, "disc": 15}],
  "wholesale": {}}')$$, current_setting('tst.wc')), 'غير مصرح لك بعمل خصم', 'خصم غير خصم الجملة: «يمكنه اجراء خصم»');
-- المالك: خصم 15٪ بالإيد، كود 7، كاش، من غير ضريبة: 85 − 1.70 + 0.83 + 3 = 87.13
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.ws2', ph.post_sale(format('{"client_uuid": "13813813-0000-0000-0000-000000000003", "customer_id": %s, "lines": [{"item_id": 13801, "packs": 1, "disc": 15}],
  "wholesale": {"code": "7", "pay_method": "cash", "tax": false, "sales_rep_id": null, "total": 87.13}}', current_setting('tst.wc'))::jsonb)::text, false);
reset role;
select tst.eq((select concat_ws(' / ', r ->> 'total', r ->> 'paid', r ->> 'on_credit', w.tax, w.sales_rep_id is null, (select bool_and(hand_disc) from ph.sale_lines x where x.sale_id = w.sale_id))
               from (select current_setting('tst.ws2')::jsonb r) q join ph.sale_wholesale w on w.sale_id = (r ->> 'sale_id')::bigint),
              '87.13 / 87.13 / 0.00 / 0.00 / t / t', 'كاش من غير ضريبة ولا مندوب، والخصم بالإيد متعلّم');
set role authenticated;
select tst.eq((select concat_ws(' / ', ph.wholesale_line('13801', current_setting('tst.wc')::bigint, 2::smallint) ->> 'disc', ph.wholesale_setup() ->> 'next_code')),
              '15.00 / 8', '«تفضيل اخر سعر»: آخر خصم للعميل (15)، والكود اللي جاي 8');
select tst.eq((select string_agg(concat_ws(':', x ->> 'code', x ->> 'lines', x ->> 'total'), ' ' order by x ->> 'code') from jsonb_array_elements(ph.wholesale_list('{"q": "عميل جملة 138"}')) x),
              '1:2:286.50 7:1:87.13', 'بحث بالاسم');
select tst.eq(jsonb_array_length(ph.wholesale_list('{"q": "7"}'))::text, '1', 'وبالكود');
select tst.eq((select ok::text from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط'), 'true', 'فحص الحساب سليم (الدمغة + الاضافة + الضريبة في fee)');
select tst.eq(ph.set_wholesale_tax(10)::text, '10.00', 'المالك غيّر نسبة الضريبة');
select tst.eq((ph.sales_follow('{"kind":"wholesale","from":"2000-01-01","to":"2999-01-01"}') ->> 'sales_n')::int, jsonb_array_length(ph.wholesale_list('{}')),
              'متابعة المبيعات «مبيعات الجملة»: فواتير الجملة بس');
reset role;
select tst.eq((select concat_ws(' / ', (select keys::text from ph.menu_rpcs where path = 'rpc/post_sale'), (select keys::text from ph.menu_rpcs where path = 'rpc/wholesale_get'),
                                       has_function_privilege('authenticated', 'ph.import_item_wholesale()', 'execute'),
                                       has_function_privilege('anon', 'ph.wholesale_get(bigint)', 'execute'),
                                       has_table_privilege('authenticated', 'ph.sale_wholesale', 'select'))),
              '{sales,wholesale} / {wholesale} / f / f / f', 'الصلاحيات');
rollback;

-- الدفعة 139: «تعديل» فاتورة الجملة (الفاتورة القديمة بترجع كلها بإجماليها والجديدة بنفس الكود)، والمرتجع بنصيب الاضافة والضريبة
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit, wholesale_disc, dist_disc) values
  (13901, 'DEMO WE TAB', 1, 100, false, true, false, 10, 20), (13902, 'DEMO WE SYRUP', 10, 50, false, true, true, 0, 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 13901, 'packs', 10, 'unit_cost', 60), jsonb_build_object('item_id', 13902, 'packs', 10, 'unit_cost', 30)));
select set_config('tst.wc', (ph.save_customer('{"wholesale": true, "name": "عميل جملة 139", "pricing_type": 2, "pay_method": "credit",
  "credit_limit": 0, "line_discount": 5, "extra_discount": 2, "extra_charge": 1, "fixed_fee": 3, "tax_enabled": true, "phones": []}') ->> 'id'), false);
-- فاتورة A آجل: علبتين 13901 = 180؛ خصم 3.60؛ اضافة 1.76؛ ضريبة 24.94؛ دمغة 3 ← 206.10
select set_config('tst.wa', ph.post_sale(format('{"client_uuid": "13913913-0000-0000-0000-000000000001", "customer_id": %s,
  "lines": [{"item_id": 13901, "packs": 2}], "wholesale": {"code": "A139", "total": 206.10}}', current_setting('tst.wc'))::jsonb) ->> 'sale_id', false);
-- مرتجع علبة منها: 90 × (1 − 2٪) × 1.01 × 1.14 = 101.55، وشاشة المرتجع بنفس النسبة
select tst.eq((select round((ph.sale_doc(current_setting('tst.wa')::bigint) ->> 'factor')::numeric, 6)::text), '1.128372', 'نسبة المرتجع: الخصم الاضافى والاضافة والضريبة');
select tst.eq((select ph.sale_doc(current_setting('tst.wa')::bigint) ->> 'wholesale_code'), 'A139', 'وكود فاتورة الجملة');
select tst.eq((ph.post_sale_return(format('{"client_uuid": "13913913-0000-0000-0000-000000000002", "sale_id": %s, "lines": [{"sale_line_id": %s, "qty_units": 1}]}',
  current_setting('tst.wa'), (select min(id) from ph.sale_lines where sale_id = current_setting('tst.wa')::bigint))::jsonb) ->> 'total'), '101.55',
  'المرتجع من فاتورة الجملة بنصيبه من الاضافة والضريبة');
-- فاتورة B كاش: علبة 13902 بخصم السطر 5٪ = 47.50؛ خصم 0.95؛ اضافة 0.47؛ ضريبة 6.58؛ دمغة 3 ← 56.60
select set_config('tst.wb', ph.post_sale(format('{"client_uuid": "13913913-0000-0000-0000-000000000003", "customer_id": %s,
  "lines": [{"item_id": 13902, "packs": 1}], "wholesale": {"code": "B139", "pay_method": "cash", "total": 56.60}}', current_setting('tst.wc'))::jsonb) ->> 'sale_id', false);
select set_config('tst.bal', (select balance::text from ph.party_balances where party_type = 'customer' and party_id = current_setting('tst.wc')::bigint), false);
-- الصيدلي من غير «يمكنه تعديل مبيعات الجملة»
reset role;
update ph.staff set perms = coalesce(perms, '{}') || '{"edit_wholesales": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.wholesale_edit('{"client_uuid": "13913913-0000-0000-0000-000000000004", "sale_id": %s, "customer_id": %s,
  "lines": [{"item_id": 13902, "packs": 2}], "wholesale": {"pay_method": "cash"}}')$$, current_setting('tst.wb'), current_setting('tst.wc')),
  'غير مسموح لك تعديل مبيعات الجملة', 'التعديل محتاج «يمكنه تعديل مبيعات الجملة»');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format($$select ph.wholesale_edit('{"client_uuid": "13913913-0000-0000-0000-000000000004", "sale_id": %s, "customer_id": %s,
  "lines": [{"item_id": 13901, "packs": 1}], "wholesale": {}}')$$, current_setting('tst.wa'), current_setting('tst.wc')),
  'اترجع منها قبل كده', 'فاتورة اترجع منها مابتتعدّلش');
-- تعديل B: علبتين 13902 = 95؛ خصم 1.90؛ اضافة 0.93؛ ضريبة 13.16؛ دمغة 3 ← 110.19 كاش، بنفس الكود
select set_config('tst.we', ph.wholesale_edit(format('{"client_uuid": "13913913-0000-0000-0000-000000000004", "sale_id": %s, "customer_id": %s,
  "lines": [{"item_id": 13902, "packs": 2}], "wholesale": {"pay_method": "cash", "total": 110.19}}', current_setting('tst.wb'), current_setting('tst.wc'))::jsonb)::text, false);
select set_config('tst.wn', current_setting('tst.we')::jsonb ->> 'sale_id', false);
select tst.eq((select concat_ws(' / ', r ->> 'total', r ->> 'invoice_code', r ->> 'edit_of' = (select no from ph.sales where id = current_setting('tst.wb')::bigint))
               from (select current_setting('tst.we')::jsonb r) q), '110.19 / B139 / t', 'التعديل: الجديدة بنفس الكود ومربوطة بالقديمة');
reset role;
select tst.eq((select concat_ws(' / ', w.replaced_at is not null, w.replaced_by = current_setting('tst.wn')::bigint, r.total, r.refund,
                                (select sum(value) from ph.sale_return_lines x where x.return_id = r.id),
                                (select edit_of = current_setting('tst.wb')::bigint from ph.sale_wholesale where sale_id = current_setting('tst.wn')::bigint))
               from ph.sale_wholesale w join ph.sale_returns r on r.id = w.return_id where w.sale_id = current_setting('tst.wb')::bigint),
              't / t / 56.60 / credit / 56.60 / t', 'القديمة رجعت كلها بإجماليها (بالدمغة) ومتعلّمة «اتعدّلت»');
select tst.eq((select sum(amount)::text from ph.money_moves m where (m.doc_type = 'sale' and m.doc_id in (current_setting('tst.wb')::bigint, current_setting('tst.wn')::bigint))
                 or (m.doc_type = 'sale_return' and m.doc_id = (select return_id from ph.sale_wholesale where sale_id = current_setting('tst.wb')::bigint))), '110.19',
              'الكاش: القديمة رجعت من نفس الحساب والجديدة دخلت');
select tst.eq((select balance::text from ph.party_balances where party_type = 'customer' and party_id = current_setting('tst.wc')::bigint), current_setting('tst.bal'),
              'حساب العميل ماتغيّرش (الفاتورتين كاش)');
select tst.eq((select sum(qty_units)::text from ph.stock_moves where item_id = 13902), '80.00', 'المخزون: رجعت 10 وطلعت 20');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(':', x ->> 'code', x ->> 'total', x ->> 'edited'), ' ' order by x ->> 'code') from jsonb_array_elements(ph.wholesale_list('{"q": "عميل جملة 139"}')) x),
              'A139:206.10:false B139:110.19:true', 'البحث: الفاتورة اللي اتعدّلت مش بتظهر، والجديدة متعلّمة');
select tst.eq((select concat_ws(' / ', g ->> 'replaced', g ->> 'replaced_by' = (select no from ph.sales where id = current_setting('tst.wn')::bigint))
               from (select ph.wholesale_get(current_setting('tst.wb')::bigint) g) q), 'true / t', 'القديمة بتقول اتعدّلت لمين');
select tst.fails(format($$select ph.wholesale_edit('{"client_uuid": "13913913-0000-0000-0000-000000000005", "sale_id": %s, "customer_id": %s,
  "lines": [{"item_id": 13902, "packs": 1}], "wholesale": {}}')$$, current_setting('tst.wb'), current_setting('tst.wc')),
  'اتعدّلت قبل كده', 'القديمة مابتتعدّلش تاني');
select tst.eq((ph.wholesale_edit(format('{"client_uuid": "13913913-0000-0000-0000-000000000004", "sale_id": %s, "customer_id": %s,
  "lines": [{"item_id": 13902, "packs": 2}], "wholesale": {"pay_method": "cash", "total": 110.19}}', current_setting('tst.wb'), current_setting('tst.wc'))::jsonb) ->> 'repeat'),
  'true', 'نفس الطلب تاني (النت قطع): نفس الرد من غير تكرار');
select tst.eq((select ok::text from ph.health_check() where check_name = 'حساب فواتير البيع مظبوط'), 'true', 'فحص الحساب سليم بعد التعديل');
reset role;
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/wholesale_edit'), '{wholesale}', 'التعديل من قايمة «مبيعات الجملة»');
rollback;

-- الدفعة 140: «عرض أسعار جملة» (فارما فلاي Quotation): نفس حساب فاتورة الجملة، من غير رصيد ولا فلوس، و«تحويل الى فاتورة»
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock, sell_by_unit, wholesale_disc, dist_disc) values
  (14001, 'DEMO WQ TAB', 1, 100, false, true, false, 10, 20), (14002, 'DEMO WQ SYRUP', 10, 50, false, true, true, 0, 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 14001, 'packs', 10, 'unit_cost', 60), jsonb_build_object('item_id', 14002, 'packs', 10, 'unit_cost', 30)));
select set_config('tst.qc', (ph.save_customer('{"wholesale": true, "name": "عميل جملة 140", "pricing_type": 2, "pay_method": "credit",
  "credit_limit": 0, "line_discount": 5, "extra_discount": 2, "extra_charge": 1, "fixed_fee": 3, "tax_enabled": true, "phones": []}') ->> 'id'), false);
select set_config('tst.qp', (ph.save_customer('{"name": "عميل عادي 140", "phones": []}') ->> 'id'), false);
-- العرض: 14001 علبتين بخصم الجملة 10٪ = 180؛ 14002 علبة و5 بـ«خصم السطر» 5٪ = 71.25؛ خصم 5.03؛ اضافة 2.46؛ ضريبة 34.82؛ دمغة 3 ← 286.50
select set_config('tst.q1', ph.save_wholesale_quote(format('{"client_uuid": "14014014-0000-0000-0000-000000000001", "customer_id": %s,
  "lines": [{"item_id": 14001, "packs": 2}, {"item_id": 14002, "packs": 1, "units": 5}]}', current_setting('tst.qc'))::jsonb)::text, false);
select tst.eq((current_setting('tst.q1')::jsonb ->> 'total'), '286.50', 'عرض أسعار جملة بنفس حساب فاتورة الجملة');
select set_config('tst.qid', current_setting('tst.q1')::jsonb ->> 'id', false);
select tst.eq((select concat_ws(' / ', g ->> 'subtotal', g ->> 'discount', g ->> 'charge', g ->> 'tax', g ->> 'fixed_fee', g ->> 'pricing_type', g ->> 'pay_method', g ->> 'tax_enabled')
               from (select ph.wholesale_quote_get(current_setting('tst.qid')::bigint) g) x), '251.25 / 5.03 / 2.46 / 34.82 / 3.00 / 2 / credit / true',
              'العرض: نوع التسعير وطريقة الدفع والضريبة من كارت العميل');
select tst.eq((select string_agg(concat_ws(':', l ->> 'n', l ->> 'item_id', l ->> 'packs', l ->> 'units', l ->> 'price', l ->> 'disc', l ->> 'value', l ->> 'hand'), ' ' order by (l ->> 'n')::int)
               from jsonb_array_elements(ph.wholesale_quote_get(current_setting('tst.qid')::bigint) -> 'lines') l),
              '1:14001:2.00:0.00:100.00:10.00:180.00:false 2:14002:1.00:5.00:50.00:5.00:71.25:false', 'سطور العرض بسعر الجمهور والخصم');
select tst.eq((ph.save_wholesale_quote(format('{"client_uuid": "14014014-0000-0000-0000-000000000001", "customer_id": %s, "lines": [{"item_id": 14001, "packs": 9}]}',
  current_setting('tst.qc'))::jsonb) ->> 'repeat'), 'true', 'نفس الطلب تاني: نفس العرض');
-- تعديل العرض: خصم 15٪ بالإيد على 14002 ← 63.75؛ الاجمالي 243.75؛ خصم 4.88؛ اضافة 2.39؛ ضريبة 33.78؛ دمغة 3 ← 278.04
select tst.eq((ph.save_wholesale_quote(format('{"id": %s, "client_uuid": "14014014-0000-0000-0000-000000000002", "customer_id": %s,
  "lines": [{"item_id": 14001, "packs": 2}, {"item_id": 14002, "packs": 1, "units": 5, "disc": 15}], "wholesale": {"date": "2026-12-30"}}',
  current_setting('tst.qid'), current_setting('tst.qc'))::jsonb) ->> 'total'), '278.04', 'تعديل العرض وخصم بالإيد');
select tst.eq((select concat_ws(' / ', g ->> 'date', (g -> 'lines' -> 1) ->> 'hand', g ->> 'no' like 'QT%') from (select ph.wholesale_quote_get(current_setting('tst.qid')::bigint) g) x),
              '2026-12-30 / true / t', 'تاريخ العرض والخصم بالإيد متعلّم');
reset role;
select tst.eq((select concat_ws(' / ', (select sum(qty_units) from ph.stock_moves where item_id in (14001, 14002))::text,
                                (select count(*) from ph.party_ledger where party_type = 'customer' and party_id = current_setting('tst.qc')::bigint)::text)),
              '110.00 / 0', 'العرض مابيحرّكش رصيد ولا حساب العميل');
-- الصيدلي: من غير «يمكنه اجراء خصم» الخصم بالإيد مرفوض، ونوع التسعير مايتغيّرش
update ph.staff set perms = coalesce(perms, '{}') || '{"sales_discount": false}' where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format($$select ph.save_wholesale_quote('{"customer_id": %s, "lines": [{"item_id": 14001, "packs": 1, "disc": 50}]}')$$, current_setting('tst.qc')),
  'غير مصرح لك بعمل خصم', 'الخصم بالإيد محتاج «يمكنه اجراء خصم»');
select tst.fails(format($$select ph.save_wholesale_quote('{"customer_id": %s, "lines": [{"item_id": 14001, "packs": 1}], "wholesale": {"pricing_type": 3}}')$$, current_setting('tst.qc')),
  'للمالك والمدير بس', 'نوع التسعير للمالك والمدير');
select tst.fails(format($$select ph.save_wholesale_quote('{"customer_id": %s, "lines": [{"item_id": 14001, "packs": 1}]}')$$, current_setting('tst.qp')),
  'مش عميل جملة', 'العرض لعميل جملة بس');
select tst.eq((select string_agg(concat_ws(':', x ->> 'total', x ->> 'lines'), ' ') from jsonb_array_elements(ph.quote_list('{"q": "عميل جملة 140", "kind": "wholesale"}')) x),
              '278.04:2', 'بحث عروض الجملة');
select tst.eq((select count(*)::text from jsonb_array_elements(ph.quote_list('{"q": "عميل جملة 140"}')) x), '0', '«عرض أسعار» العادي مابيجيبش عروض الجملة');
-- «تحويل الى فاتورة»: فاتورة الجملة بنفس السطور (والخصم اللي بالإيد بيفضل)، والعرض بيتعلّم عليه كودها
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.qs', ph.post_sale(format('{"client_uuid": "14014014-0000-0000-0000-000000000003", "customer_id": %s,
  "lines": [{"item_id": 14001, "packs": 2}, {"item_id": 14002, "packs": 1, "units": 5, "disc": 15}], "wholesale": {"code": "Q140", "total": 278.04}}',
  current_setting('tst.qc'))::jsonb) ->> 'sale_id', false);
select tst.fails(format($$select ph.wholesale_quote_done(%s, %s)$$, current_setting('tst.qid'),
  (ph.post_sale(format('{"client_uuid": "14014014-0000-0000-0000-000000000004", "customer_id": %s, "lines": [{"item_id": 14001, "packs": 1}]}', current_setting('tst.qp'))::jsonb) ->> 'sale_id')),
  'مش فاتورة جملة', 'العرض بيتعلّم بفاتورة جملة بس');
select tst.eq((ph.wholesale_quote_done(current_setting('tst.qid')::bigint, current_setting('tst.qs')::bigint) ->> 'code'), 'Q140', 'العرض اتحوّل لفاتورة');
select tst.eq((select concat_ws(' / ', g ->> 'sale_code', (select x ->> 'sale_code' from jsonb_array_elements(ph.quote_list('{"q": "عميل جملة 140", "kind": "wholesale"}')) x))
               from (select ph.wholesale_quote_get(current_setting('tst.qid')::bigint) g) y), 'Q140 / Q140', 'العرض والبحث بيقولوا اتحوّل لفاتورة إيه');
select tst.fails(format($$select ph.save_wholesale_quote('{"id": %s, "customer_id": %s, "lines": [{"item_id": 14001, "packs": 1}]}')$$, current_setting('tst.qid'), current_setting('tst.qc')),
  'اتحوّل لفاتورة جملة', 'العرض اللي اتحوّل مايتعدّلش');
reset role;
select tst.eq((select string_agg(path || '=' || keys::text, ' ' order by path) from ph.menu_rpcs
               where path in ('rpc/save_wholesale_quote', 'rpc/wholesale_quote_get', 'rpc/wholesale_quote_done', 'rpc/quote_list', 'rpc/wholesale_line')),
              'rpc/quote_list={quotes,wsquote} rpc/save_wholesale_quote={wsquote} rpc/wholesale_line={wholesale,wsquote} rpc/wholesale_quote_done={wholesale} rpc/wholesale_quote_get={wsquote,wholesale}',
              'القوايم: «عرض أسعار جملة»');
rollback;

-- الدفعة 146: «قائمة المهام» بـ«تاريخ الاستحقاق» و«المخزن» (فارما فلاي TaskData: «كل المخازن / مخزن واحد»)، وتعديل المهمة
begin;
insert into ph.locations (branch_id, name, kind) values (1, 'مخزن مهام 146', 'main');
select set_config('tst.tl', (select id::text from ph.locations where name = 'مخزن مهام 146'), false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select set_config('tst.t1', ph.task_add('مهمة من غير ميعاد 146') ->> 'id', false);
select tst.eq((select concat_ws(' / ', x ->> 'body', coalesce(x ->> 'due', '-'), coalesce(x ->> 'loc_name', 'كل المخازن'))
               from (select ph.task_add('مهمة بعد بكره 146', ph.business_day() + 2, current_setting('tst.tl')::int) x) y),
              'مهمة بعد بكره 146 / ' || (ph.business_day() + 2)::text || ' / مخزن مهام 146', 'الكاشير بيضيف مهمة بميعاد ومخزن');
select tst.eq(ph.task_add('مهمة متأخرة 146', ph.business_day() - 1) ->> 'due', (ph.business_day() - 1)::text, 'ومهمة ميعادها عدّى');
select tst.eq((select string_agg(x ->> 'body', ' | ' order by n) from jsonb_array_elements(ph.task_list()) with ordinality a (x, n) where x ->> 'body' like '% 146'),
              'مهمة متأخرة 146 | مهمة بعد بكره 146 | مهمة من غير ميعاد 146', 'اللي ليها ميعاد فوق بالأقرب، وبعدها اللي من غير ميعاد');
select tst.fails($$select ph.task_add('مهمة', null, 32000)$$, 'المخزن مش موجود', 'مخزن مش موجود مرفوض');
select tst.fails(format($$select ph.task_edit(%s, 'تعديل كاشير')$$, current_setting('tst.t1')), 'مش مسموح', 'الكاشير مايعدّلش المهمة');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', x ->> 'body', x ->> 'due', x ->> 'loc_name')
               from (select ph.task_edit(current_setting('tst.t1')::bigint, ' مهمة اتعدّلت 146 ', ph.business_day(), current_setting('tst.tl')::int) x) y),
              'مهمة اتعدّلت 146 / ' || ph.business_day()::text || ' / مخزن مهام 146', 'المالك بيعدّل الكلام والميعاد والمخزن');
select tst.eq((select concat_ws(' / ', x ->> 'body', coalesce(x ->> 'due', '-'), coalesce(x ->> 'loc', '-'))
               from (select ph.task_edit(current_setting('tst.t1')::bigint, 'مهمة اتعدّلت 146', null, null) x) y),
              'مهمة اتعدّلت 146 / - / -', 'ويشيل الميعاد والمخزن');
select tst.fails($$select ph.task_edit(99999999, 'مفيش')$$, 'المهمة مش موجودة', 'مهمة مش موجودة');
select tst.fails(format($$select ph.task_edit(%s, '  ')$$, current_setting('tst.t1')), 'اكتب المهمة', 'المهمة الفاضية مرفوضة');
reset role;
select tst.eq((select keys::text from ph.menu_rpcs where path = 'rpc/task_edit'), '{tasks}', 'القوايم: «تعديل» المهمة من «قائمة المهام»');
rollback;

-- الدفعة 147: «معاملة الاصناف اللتى طلبت ولم تصل» في «خيارات تقرير النواقص» (فارما فلاي chkOldReordered)
begin;
insert into ph.categories (code, name_ar) values ('demo_late', 'DEMO فئة اتطلب ولم يصل');
select set_config('tst.cat', (select id from ph.categories where code = 'demo_late')::text, false);
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, min_stock, category_id) values
  (14701, 'DEMO LATE B', 1, 20, false, 0, current_setting('tst.cat')::smallint),
  (14702, 'DEMO LATE A', 1, 20, false, 10, current_setting('tst.cat')::smallint),
  (14703, 'DEMO LATE C', 1, 20, false, 0, current_setting('tst.cat')::smallint),
  (14704, 'DEMO LATE D', 1, 20, false, 0, current_setting('tst.cat')::smallint);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '14714714-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.sup')::int,
  'supplier_doc_no', 'T-LATE', 'lines', jsonb_build_array(jsonb_build_object('item_id', 14702, 'packs', 2))));
select ph.post_sale('{"client_uuid": "14714714-0000-0000-0000-000000000011", "lines": [{"item_id": 14702, "packs": 1}], "payments": [{"method": "cash", "amount": 20}]}');
reset role;
-- اتطلبوا من 5 أيام (14701 ماوصلش، 14702 وصلته فاتورة النهارده)، و14703 من يومين، و14704 من 40 يوم (قبل أيام دراسة المبيعات)
update ph.items set reorder_visible = true,
                    last_order_at = now() - case id when 14703 then interval '2 days' when 14704 then interval '40 days' else interval '5 days' end
where id between 14701 and 14704;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.r', ph.shortages(jsonb_build_object('list', 'all', 'category_id', current_setting('tst.cat')::int))::text, false);
select tst.eq((select string_agg((r ->> 'code') || ':' || (r ->> 'late'), ' | ' order by n) from jsonb_array_elements(current_setting('tst.r')::jsonb -> 'rows') with ordinality a (r, n)),
              '14701:true | 14702:false | 14703:false | 14704:false', 'اتطلب من 5 أيام وماوصلش = فوق؛ اللي وصلته فاتورة واللي اتطلب من يومين واللي طلبه قديم = لأ');
select tst.eq(concat_ws(' / ', current_setting('tst.r')::jsonb ->> 'late_on', current_setting('tst.r')::jsonb ->> 'late_days', current_setting('tst.r')::jsonb ->> 'late_n'),
              'true / 3 / 1', 'المربع مفتوح من الأول على 3 أيام، والعدد');
select tst.eq(concat_ws(' / ', ph.shortage_options() ->> 'late_on', ph.shortage_options() ->> 'late_days'), 'true / 3', 'الخيارات فيها المربع والأيام');
select tst.eq(ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15,"late_on":true,"late_days":1}') ->> 'late_days', '1', 'المالك بيغيّر الأيام');
select tst.eq((select string_agg(r ->> 'code', ',' order by n) from jsonb_array_elements(ph.shortages(jsonb_build_object('list', 'all', 'category_id', current_setting('tst.cat')::int)) -> 'rows') with ordinality a (r, n)
               where (r ->> 'late')::boolean), '14701,14703', 'على يوم واحد: اللي اتطلب من يومين كمان');
select tst.eq(ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15}') ->> 'late_days', '1', 'الحفظ من غير الخانات الجديدة سايبها زي ما هي');
select ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15,"late_on":false}');
select tst.eq((select concat_ws(' / ', x ->> 'late_n', (select count(*) from jsonb_array_elements(x -> 'rows') r where (r ->> 'late')::boolean))
               from (select ph.shortages(jsonb_build_object('list', 'all', 'category_id', current_setting('tst.cat')::int)) x) y), '0 / 0', 'المربع مقفول: ولا صنف متعلّم');
select tst.fails($$select ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15,"late_days":0}')$$, 'من 1 لـ 60', 'صفر يوم مرفوض');
select tst.fails($$select ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15,"late_on":"x"}')$$, 'يا مفتوح يا مقفول', 'المربع لازم مفتوح أو مقفول');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.shortage_options_save('{"sales_days":30,"shelf_days":15,"stock_days":15,"late_on":true}')$$, 'مش مسموح', 'الصيدلي مايغيّرهاش');
reset role;
rollback;

-- الدفعة 148: بعد «تحديث البرنامج» اللي غيّر في الدفتر: «بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية / هل تود عمل نسخة احتياطية الان؟»
begin;
delete from ph.refresh_requests where kind = 'backup';   -- نسخ اتطلبت في أجزاء قبله (الفحص كله بيشتغل في نفس الدقايق)
insert into ph.refresh_requests (kind, asked_at, done_at, result, book_changed) values
  ('program', now() - interval '10 days', now() - interval '10 days', 'تم: النسخة قديمة', true),
  ('program', now() - interval '2 hours', now() - interval '2 hours', 'تم: النسخة 148a', true),
  ('program', now() - interval '1 hour', now() - interval '1 hour', 'فشل: git pull', true),
  ('program', now() - interval '30 minutes', now() - interval '30 minutes', 'تم: النسخة من غير دفتر', false);
select set_config('tst.p1', (select id::text from ph.refresh_requests where result = 'تم: النسخة 148a'), false);
select set_config('tst.p0', (select id::text from ph.refresh_requests where result = 'تم: النسخة قديمة'), false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.update_backup_due() ->> 'id', current_setting('tst.p1'), 'التحديث اللي غيّر الدفتر بيسأل (مش الفاشل، ولا اللي من غير دفتر، ولا اللي عدّى عليه أسبوع)');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq(ph.update_backup_due(), null::jsonb, 'الصيدلي مابيتسألش');
select tst.fails(format($$select ph.update_backup_answer(%s, true)$$, current_setting('tst.p1')), 'مش مسموح', 'ولا يرد');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.update_backup_answer(current_setting('tst.p1')::bigint, false) ->> 'answer', 'no', '«لا»');
select tst.eq(ph.update_backup_due(), null::jsonb, 'بعد «لا» مايسألش تاني على التحديث ده');
reset role;
select tst.eq((select string_agg(coalesce(backup_answer, '-'), ',' order by id) from ph.refresh_requests where id in (current_setting('tst.p0')::bigint, current_setting('tst.p1')::bigint)),
              'no,no', 'والرد بيتسجل على اللي قبله كمان');
select tst.eq((select count(*) from ph.refresh_requests where kind = 'backup' and asked_at = now())::int, 0, '«لا» مابتطلبش نسخة');
-- تحديث تاني، ونسخة اتطلبت بعده (بالطلب أو كل كام ساعة) = مفيش سؤال؛ و«نعم» مابتطلبش نسخة تانية جنب اللي مستنية
insert into ph.refresh_requests (kind, asked_at, done_at, result, book_changed) values ('program', now() - interval '10 minutes', now() - interval '10 minutes', 'تم: النسخة 148b', true);
select set_config('tst.p2', (select id::text from ph.refresh_requests where result = 'تم: النسخة 148b'), false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.update_backup_due() ->> 'id', current_setting('tst.p2'), 'التحديث الجديد بيسأل');
reset role;
insert into ph.refresh_requests (kind) values ('backup');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.update_backup_due(), null::jsonb, 'نسخة اتطلبت بعد التحديث = مايسألش');
select tst.eq((select concat_ws(' / ', x ->> 'answer', x ->> 'new', (x ->> 'backup_id') = (select max(id)::text from ph.refresh_requests where kind = 'backup'))
               from (select ph.update_backup_answer(current_setting('tst.p2')::bigint, true) x) y), 'yes / false / t', '«نعم» والنسخة مستنية: نفس الطلب');
reset role;
update ph.refresh_requests set done_at = now(), result = 'تم: نسخة تجربة' where kind = 'backup' and done_at is null;
insert into ph.refresh_requests (kind, asked_at, done_at, result, book_changed) values ('program', now() + interval '1 minute', now() + interval '1 minute', 'تم: النسخة 148c', true);
select set_config('tst.p3', (select id::text from ph.refresh_requests where result = 'تم: النسخة 148c'), false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.update_backup_answer(current_setting('tst.p3')::bigint, true) ->> 'new', 'true', '«نعم» = طلب نسخة احتياطية كاملة');
select tst.eq((select count(*) from ph.refresh_requests where kind = 'backup' and done_at is null)::int, 1, 'والطلب مستني الجهاز');
select tst.fails($$select ph.update_backup_answer(99999999, true)$$, 'التحديث ده مش موجود', 'تحديث مش موجود');
select tst.fails(format($$select ph.update_backup_answer(%s, null)$$, current_setting('tst.p3')), 'يا نعم يا لا', 'من غير رد');
reset role;
select tst.eq((select concat_ws(' / ', has_function_privilege('authenticated', 'ph.update_backup_due()', 'execute'), has_function_privilege('anon', 'ph.update_backup_due()', 'execute'),
                                has_function_privilege('anon', 'ph.update_backup_answer(bigint, boolean)', 'execute'))), 't / f / f', 'الصلاحيات');
rollback;
-- الدفعة 154: «تحويل بين المخازن» بيشيل من النواقص زي فارما فلاي (RemoveFromReorder + R): السطر المعلّم بس، وللمالك بس
begin;
insert into ph.locations (branch_id, name, kind) values (1, 'انتظار 154', 'main'), (1, 'هالك 154', 'damaged');
insert into ph.items (id, name_en, pack_parts, public_price) values (7541, 'DEMO EXPIRED CAP', 1, 30), (7542, 'DEMO KEEP CAP', 1, 30), (7543, 'DEMO OFFLIST CAP', 1, 30);
update ph.items set reorder_visible = true, reorder_note = 'طلب من DEMO' where id = 7541;
update ph.items set reorder_general = true where id = 7542;
create temp table t154 as select (select id from ph.locations where name = 'انتظار 154') as w, (select id from ph.locations where name = 'هالك 154') as d;
grant select on t154 to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock((select w from t154), jsonb_build_array(
  jsonb_build_object('item_id', 7541, 'packs', 3, 'expiry', current_date - 40, 'unit_cost', 10),
  jsonb_build_object('item_id', 7542, 'packs', 3, 'expiry', current_date - 40, 'unit_cost', 10),
  jsonb_build_object('item_id', 7543, 'packs', 3, 'expiry', current_date - 40, 'unit_cost', 10)));
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from t154), 'to', (select d from t154),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7541, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 1, 'drop', true)))),
  'للمالك بس', 'الصيدلي يحوّل للهالك بس مايشيلش من النواقص');
select tst.eq((ph.save_transfer(jsonb_build_object('from', (select w from t154), 'to', (select d from t154),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7541, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 1)))) ->> 'dropped')::int, 0,
  'ومن غير علامة التحويل بيتحفظ والصنف مكانه');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format('select ph.save_transfer(%L)', jsonb_build_object('from', (select w from t154), 'to', (select d from t154),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7541, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 1, 'drop', 'yes')))),
  'يا اه يا لا', 'العلامة اه أو لا بس');
select set_config('tst.tr154', ph.save_transfer(jsonb_build_object('client_uuid', '15400000-0000-0000-0000-000000000001', 'from', (select w from t154), 'to', (select d from t154),
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', 7541, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 1, 'drop', true),
    jsonb_build_object('item_id', 7541, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 1, 'drop', true),
    jsonb_build_object('item_id', 7542, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 3, 'drop', false),
    jsonb_build_object('item_id', 7543, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 3, 'drop', true))))::text, false);
select tst.eq((current_setting('tst.tr154')::jsonb ->> 'dropped')::int, 1, 'المالك: اتشال صنف واحد (اللي كان في النواقص، مرة واحدة حتى لو في سطرين)');
select tst.eq((select string_agg(concat_ws(':', id, reorder_visible, reorder_general, coalesce(reorder_note, '-')), ' | ' order by id) from ph.items where id in (7541, 7542, 7543)),
  '7541:f:f:- | 7542:f:t:- | 7543:f:f:-', 'المعلّم اتشال من النواقص وملاحظة الطلب اتمسحت؛ اللي R لغت علامته فضل في النواقص العامة');
select tst.eq((select string_agg((x ->> 'drop'), ',' order by n)
               from jsonb_array_elements(ph.transfer_view((select id from ph.transfers where client_uuid = '15400000-0000-0000-0000-000000000001')) -> 'lines') with ordinality y (x, n)),
  'true,true,false,true', 'ورقة التحويل بتقول مين اتشال من النواقص');
select tst.eq((ph.save_transfer(jsonb_build_object('client_uuid', '15400000-0000-0000-0000-000000000001', 'from', (select w from t154), 'to', (select d from t154),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7542, 'expiry', to_char(current_date - 40, 'YYYY-MM'), 'units', 3, 'drop', true)))) ->> 'dropped')::int, 0,
  'نفس الحفظ تاني مابيشيلش حاجة');
select tst.eq((select reorder_general from ph.items where id = 7542), true, 'والصنف فضل مكانه');
reset role;
rollback;
-- الدفعة 155: «تقرير المخزون» «حسب اخر فواتير» و«حسب المتوسط»: السطر اللي رجع للمورد (مرتجع مربوط بالفاتورة) مش شرا (قانون التكلفة)
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (7551, 'DEMO BACK TAB', 1, 10, false), (7552, 'DEMO BACK GEL', 1, 20, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- الفاتورة الأقدم: 5 علب × 10 بخصم 20 = 40 (8 للعلبة)
select ph.save_purchase(jsonb_build_object('client_uuid', '15500000-0000-0000-0000-000000000001',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-BACK-1', 'net_total', 40,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7551, 'packs', 5, 'disc', 20))));
-- الأحدث: علبتين من غير خصم (10 للعلبة) رجعوا للمورد على نفس الفاتورة («−»)، وعلبة جل عادية
select ph.save_purchase(jsonb_build_object('client_uuid', '15500000-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-BACK-2', 'net_total', 40,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 7552, 'packs', 1),
                             jsonb_build_object('item_id', 7551, 'packs', 2, 'returned', true))));
-- قبل كده: «حسب اخر فواتير» = 2 × 10 + 3 × 8 = 44، و«حسب المتوسط» = (40 + 20) ÷ 7 × 5 = 42.86
select tst.eq((select string_agg(m || '=' || (x ->> 'packs') || ':' || (x ->> 'cost'), ' | ' order by m)
               from unnest(array['average', 'invoices']) m, jsonb_array_elements(ph.report_stock(m) -> 'rows') x where (x ->> 'code')::bigint = 7551),
              'average=5:40.00 | invoices=5:40.00', 'تقرير المخزون: العلبتين اللي رجعوا للمورد مش شرا (5 × 8)');
select tst.eq((select string_agg(m || '=' || (x ->> 'cost'), ' | ' order by m)
               from unnest(array['average', 'invoices']) m, jsonb_array_elements(ph.report_stock(m) -> 'rows') x where (x ->> 'code')::bigint = 7552),
              'average=20.00 | invoices=20.00', 'والسطر اللي مارجعش من نفس الفاتورة بيتحسب عادي');
reset role;
rollback;
-- «استخدام الأدوية» من فاتورة البيع (2026-12-14): اللي اتطبع بيتحفظ للصنف وبيطلع اقتراح له (الأكتر الأول)، والمالك بيشيل الاقتراح الغلط
begin;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (7561, 'DEMO USE TAB', 1, 10, false), (7562, 'DEMO USE SYR', 1, 20, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');   -- الكاشير بيطبع ويحفظ
select tst.eq((ph.usage_save('{"lines": [{"item_id": 7561, "text": "  قرص   مرة يوميا  "}, {"item_id": 7561, "text": "قرص مرة يوميا"},
  {"item_id": 7562, "text": "معلقة صغيرة 3 مرات"}, {"item_id": 7562, "text": "   "}, {"item_id": 99999999, "text": "صنف مش موجود"}]}'::jsonb) ->> 'saved')::int, 2,
  'الاستخدام: المسافات الزيادة بتتشال، نفس الجملة مرتين = مرة، والفاضي والصنف اللي مش في الدفتر بيتعدّوا');
select ph.usage_save('{"lines": [{"item_id": 7561, "text": "قرص مرتين يوميا"}]}');
select ph.usage_save('{"lines": [{"item_id": 7561, "text": "قرص مرة يوميا"}]}');
select tst.eq(ph.usage_list(array[7561, 7562, 7563]::bigint[]),
  '{"7561": [{"text": "قرص مرة يوميا", "uses": 2}, {"text": "قرص مرتين يوميا", "uses": 1}], "7562": [{"text": "معلقة صغيرة 3 مرات", "uses": 1}]}'::jsonb,
  'الاقتراحات لكل صنف: الأكتر استخدامًا الأول، والصنف اللي ماتكتبلوش حاجة مش موجود');
select tst.eq(ph.usage_list(null), '{}'::jsonb, 'من غير أصناف: فاضي');
select tst.fails('select ph.usage_drop(7561, ''قرص مرتين يوميا'')', 'مش مسموح', 'الكاشير مايشيلش اقتراح');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.usage_drop(7561, ' قرص  مرتين يوميا') ->> 'removed')::int, 1, 'المالك بيشيل الاقتراح الغلط (بنفس تنضيف المسافات)');
select tst.eq(jsonb_array_length(ph.usage_list(array[7561]::bigint[]) -> '7561'), 1, 'وماطلعش تاني');
select tst.as_user('00000000-0000-0000-0000-0000000000ff');
select tst.fails('select ph.usage_list(array[7561]::bigint[])', 'مش مسموح', 'اللي مش موظف مايشوفش الاقتراحات');
reset role;
rollback;

-- 2026-12-15: «دفع حساب عميل من فاتورة المبيعات» زي فارما فلاي: «/» بصفر، ثم «مبيعات آجلة» والعميل، والمبلغ في «المدفوع بواسطة العميل».
-- الزيادة عن الفاتورة = تحصيل من حسابه (سند RC)، بنفس قاعدة نقل فارما فلاي
begin;
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false) on conflict (id) do nothing;
insert into ph.items (id, name_en, pack_parts, public_price) values (15151, 'PAY ACCT TAB', 1, 100);
insert into ph.customers (name, phone, credit_limit) values ('عميل دفعة تجربة', '201000015151', 0);
insert into ph.customers (name, phone, credit_limit, is_credit) values ('عميل نقدي دفعة', '201000015152', 0, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 15151, 'packs', 5, 'unit_cost', 60)));
-- عليه 100 آجل
select ph.post_sale(jsonb_build_object('client_uuid', '15151515-0000-0000-0000-000000000001', 'customer_id', (select id from ph.customers where phone = '201000015151'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 15151, 'packs', 1)), 'payments', '[]'::jsonb));
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015151')),
  100::numeric, 'عليه 100 من بيعة آجلة');
-- الدفعة: «/» بصفر و60 كاش على حسابه
select set_config('tst.pay', ph.post_sale(jsonb_build_object('client_uuid', '15151515-0000-0000-0000-000000000002',
  'customer_id', (select id from ph.customers where phone = '201000015151'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 0, 'no_stock', true)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 60))))::text, false);
select tst.eq(array[(current_setting('tst.pay')::jsonb ->> 'total')::numeric, (current_setting('tst.pay')::jsonb ->> 'paid')::numeric,
                    (current_setting('tst.pay')::jsonb ->> 'on_credit')::numeric, (current_setting('tst.pay')::jsonb ->> 'collected')::numeric,
                    ((current_setting('tst.pay')::jsonb ->> 'collect_no') like 'RC-%')::int],
  array[0, 0, 0, 60, 1]::numeric[], 'فاتورة الدفعة: إجماليها صفر، ومفيش آجل، والـ60 تحصيل بسند');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015151')),
  40::numeric, 'حسابه نزل من 100 لـ 40');
reset role;   -- السند والخزنة: قراية الجداول نفسها
select tst.eq((select concat_ws(' ', kind, amount = 60, note like 'تحصيل مع فاتورة المبيعات S-%') from ph.payments where no = current_setting('tst.pay')::jsonb ->> 'collect_no'),
  'from_customer t t', 'التحصيل اتسجل سند من العميل، وملاحظته رقم الفاتورة');
select tst.eq((select concat_ws(' ', count(*) filter (where doc_type = 'payment'), sum(amount) filter (where doc_type = 'payment') = 60, count(*) filter (where doc_type = 'sale'))
               from ph.money_moves where (doc_type = 'payment' and doc_id = (select id from ph.payments where no = current_setting('tst.pay')::jsonb ->> 'collect_no'))
                  or (doc_type = 'sale' and doc_id = (current_setting('tst.pay')::jsonb ->> 'sale_id')::bigint)),
  '1 t 0', 'الـ60 دخلت الخزنة مرة واحدة كتحصيل، مش مبيعات');
set role authenticated;
-- بيعة فيها صنف ودفع زيادة: الفاتورة 100 والمدفوع 150، فالبيعة مدفوعة 100 والـ50 تحصيل (حسابه من 40 لـ -10 = له فلوس)
select set_config('tst.pay2', ph.post_sale(jsonb_build_object('client_uuid', '15151515-0000-0000-0000-000000000003',
  'customer_id', (select id from ph.customers where phone = '201000015151'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 15151, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 150))))::text, false);
select tst.eq(array[(current_setting('tst.pay2')::jsonb ->> 'paid')::numeric, (current_setting('tst.pay2')::jsonb ->> 'on_credit')::numeric,
                    (current_setting('tst.pay2')::jsonb ->> 'collected')::numeric],
  array[100, 0, 50]::numeric[], 'بيعة ودفع زيادة: البيعة مدفوعة والزيادة تحصيل');
reset role;
select tst.eq((select sum(amount) from ph.money_moves where doc_type = 'sale' and doc_id = (current_setting('tst.pay2')::jsonb ->> 'sale_id')::bigint),
  100::numeric, 'ومبيعات الدرج 100 بس');
set role authenticated;
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015151')),
  -10::numeric, 'وحسابه بقى -10');
-- نفس الفاتورة تاني (الشبكة وقعت): مفيش تحصيل تاني
select ph.post_sale(jsonb_build_object('client_uuid', '15151515-0000-0000-0000-000000000003',
  'customer_id', (select id from ph.customers where phone = '201000015151'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 15151, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 150))));
reset role;
select tst.eq((select count(*) from ph.payments where party_id = (select id from ph.customers where phone = '201000015151')), 2::bigint, 'الحفظ المكرر مايعملش تحصيل زيادة');
set role authenticated;
-- اللي زي ما هو: من غير عميل، أو عميل نقدي مش آجل، المدفوع مايعدّيش الفاتورة
select tst.fails($$select ph.post_sale('{"client_uuid": "15151515-0000-0000-0000-000000000004", "lines": [{"item_id": 1, "packs": 1, "price": 0, "no_stock": true}],
  "payments": [{"method": "cash", "amount": 10}]}')$$, 'أكتر من الإجمالي', 'من غير عميل: المدفوع مايعدّيش الفاتورة');
select tst.fails(format($$select ph.post_sale('{"client_uuid": "15151515-0000-0000-0000-000000000005", "customer_id": %s,
  "lines": [{"item_id": 1, "packs": 1, "price": 0, "no_stock": true}], "payments": [{"method": "cash", "amount": 10}]}')$$,
  (select id from ph.customers where phone = '201000015152')), 'أكتر من الإجمالي', 'عميل نقدي (مش آجل): مايتدفعش على حسابه');
reset role;
rollback;

-- 2026-12-15: «المدفوع للعميل» في «مرتجعات آجلة» زي فارما فلاي: العميل اللي ليه فلوس على الحساب بياخدها بمرتجع على الحساب
-- («/» بصفر) والمبلغ في «المدفوع للعميل»: حسابه بينزل والفلوس بتطلع من الدرج (سند RF)
begin;
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false) on conflict (id) do nothing;
insert into ph.items (id, name_en, pack_parts, public_price) values (15252, 'PAY OUT TAB', 1, 100);
insert into ph.customers (name, phone, credit_limit) values ('عميل رد فلوس تجربة', '201000015252', 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- ليه 300: دفع 300 على حسابه وهو مش عليه حاجة
select ph.post_sale(jsonb_build_object('client_uuid', '15252525-0000-0000-0000-000000000001', 'customer_id', (select id from ph.customers where phone = '201000015252'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 0, 'no_stock', true)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 300))));
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015252')),
  -300::numeric, 'ليه 300 على الحساب');
-- بياخدهم: مرتجع آجل «/» بصفر، والمدفوع للعميل 300
select set_config('tst.out', ph.post_sale_return(jsonb_build_object('client_uuid', '15252525-0000-0000-0000-000000000002', 'refund', 'credit',
  'customer_id', (select id from ph.customers where phone = '201000015252'), 'paid_out', 300,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 0, 'no_stock', true))))::text, false);
select tst.eq(array[(current_setting('tst.out')::jsonb ->> 'total')::numeric, (current_setting('tst.out')::jsonb ->> 'paid_out')::numeric,
                    ((current_setting('tst.out')::jsonb ->> 'pay_no') like 'RF-%')::int],
  array[0, 300, 1]::numeric[], 'المرتجع إجماليه صفر، والـ300 اتدفعت بسند رد فلوس');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015252')),
  0::numeric, 'حسابه بقى صفر');
reset role;   -- السند والخزنة: قراية الجداول نفسها
select tst.eq((select concat_ws(' ', kind, amount = 300, note like 'رد فلوس مع المرتجع SR-%') from ph.payments where no = current_setting('tst.out')::jsonb ->> 'pay_no'),
  'to_customer t t', 'سند رد فلوس لعميل، وملاحظته رقم المرتجع');
select tst.eq((select concat_ws(' ', count(*), sum(m.amount), bool_and(m.account_id = (select pm.account_id from ph.payment_methods pm where pm.code = 'cash')))
               from ph.money_moves m where m.doc_type = 'payment' and m.doc_id = (select id from ph.payments where no = current_setting('tst.out')::jsonb ->> 'pay_no')),
  '1 -300.00 t', 'الـ300 طلعت من حساب «نقدي» مرة واحدة');
set role authenticated;
-- نفس المرتجع تاني (الشبكة وقعت): مفيش دفع تاني
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '15252525-0000-0000-0000-000000000002', 'refund', 'credit',
  'customer_id', (select id from ph.customers where phone = '201000015252'), 'paid_out', 300,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 0, 'no_stock', true)))) ->> 'repeat')::boolean, true, 'الحفظ المكرر بيرجع نفس المرتجع');
reset role;
select tst.eq((select count(*) from ph.payments where kind = 'to_customer' and party_id = (select id from ph.customers where phone = '201000015252')), 1::bigint,
  'ومابيدفعش تاني');
set role authenticated;
-- مرتجع صنف بـ100 على حسابه وخد منهم 30 كاش: حسابه -100 +30 = -70 (ليه 70)
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 15252, 'packs', 2, 'unit_cost', 60)));
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '15252525-0000-0000-0000-000000000003', 'refund', 'credit',
  'customer_id', (select id from ph.customers where phone = '201000015252'), 'paid_out', '30',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 15252, 'packs', 1)))) ->> 'paid_out')::numeric, 30::numeric, 'مرتجع صنف وجزء منه كاش');
select tst.eq((select balance from ph.party_balances where party_type = 'customer' and party_id = (select id from ph.customers where phone = '201000015252')),
  -70::numeric, 'حسابه -70: المرتجع كله على الحساب، والـ30 رد فلوس');
-- المرفوض: مع المرتجع النقدي، بالسالب، حروف
select tst.fails($$select ph.post_sale_return('{"client_uuid": "15252525-0000-0000-0000-000000000004", "refund": "cash", "paid_out": 10,
  "lines": [{"item_id": 1, "packs": 1, "price": 0, "no_stock": true}]}')$$, 'مرتجعات آجلة', 'المدفوع للعميل مع المرتجع النقدي: مرفوض');
select tst.fails(format($$select ph.post_sale_return('{"client_uuid": "15252525-0000-0000-0000-000000000005", "refund": "credit", "customer_id": %s, "paid_out": -5,
  "lines": [{"item_id": 1, "packs": 1, "price": 0, "no_stock": true}]}')$$, (select id from ph.customers where phone = '201000015252')),
  'بالسالب', 'المدفوع للعميل بالسالب: مرفوض');
select tst.fails(format($$select ph.post_sale_return('{"client_uuid": "15252525-0000-0000-0000-000000000006", "refund": "credit", "customer_id": %s, "paid_out": "x",
  "lines": [{"item_id": 1, "packs": 1, "price": 0, "no_stock": true}]}')$$, (select id from ph.customers where phone = '201000015252')),
  'أرقام بس', 'المدفوع للعميل حروف: مرفوض');
-- الكاشير مايردّش فلوس لعميل من post_payment مباشرة
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails(format($$select ph.post_payment('{"kind": "to_customer", "party_id": %s, "amount": 5, "account_id": 1}')$$,
  (select id from ph.customers where phone = '201000015252')), '', 'الكاشير مايردش فلوس لعميل');
reset role;
rollback;

-- 2026-12-17: «فاتورة بالقيمة» زي فارما فلاي: الصنف اللي مالوش مخزون (كود 1 «أصناف متنوعة») سطر في فاتورة واشعار مرتجع المشتريات:
-- قيمته (الكمية × السعر × (1 − الخصم)) في الإجمالي وحساب المورد، من غير تشغيلة ولا صلاحية ولا حركة مخزون، ومالوش نقطة في قانون التكلفة.
-- والتعديل والحذف بنفس القاعدة، وتكلفة بيع كود 1 (سعره) مابتتمسحش مع تعديل أو حذف الفاتورة
begin;
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false) on conflict (id) do nothing;
update ph.items set public_price = 1 where id = 1;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (17171, 'DEMO VALUE TAB', 1, 10, false);
select set_config('tst.sup', (select id from ph.suppliers where legacy_id = '9001')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- بيعة «/» على كود 1 بـ 50 قبل الفاتورة: تكلفتها بالقانون = سعرها
select set_config('tst.vs', ph.post_sale(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000021',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 50, 'no_stock', true)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 50)))) ->> 'sale_id', false);
-- الفاتورة: كود 1 بالقيمة 1500 بخصم 2.5 (1462.50، والصلاحية اللي اتبعتت بتتساب) وصنف عادي 4 علب × 10 (40) = 1502.50
select set_config('tst.vpi', ph.save_purchase(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000001',
  'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VALUE-1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1500, 'disc', 2.5, 'price', 1, 'expiry', '2030-01-28'),
                             jsonb_build_object('item_id', 17171, 'packs', 4)))) ->> 'purchase_id', false);
reset role;
select tst.eq((select concat_ws(' / ', i.total, (select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = i.id))
               from ph.purchase_invoices i where i.id = current_setting('tst.vpi')::bigint),
  '1502.50 / 1502.50', 'فاتورة بالقيمة: سطر كود 1 بقيمته في إجمالي الفاتورة وحساب المورد');
select tst.eq((select concat_ws(' / ', l.batch_id is null, l.expiry is null, l.cost_total) from ph.purchase_invoice_lines l
               where l.invoice_id = current_setting('tst.vpi')::bigint and l.item_id = 1),
  't / t / 1462.50', 'سطر كود 1 من غير تشغيلة ولا صلاحية');
select tst.eq((select string_agg(x.item_id || '=' || x.q, ',' order by x.item_id)
               from (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase' and doc_id = current_setting('tst.vpi')::bigint group by 1) x),
  '17171=4.00', 'المخزون: الصنف العادي بس دخل، وكود 1 مالوش حركة');
select tst.eq((select string_agg(item_id::text, ',') from ph.item_cost_points where purchase_id = current_setting('tst.vpi')::bigint), '17171',
  'قانون التكلفة: نقطة للصنف العادي بس');
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات', 'حساب فواتير الشرا مظبوط') and ok),
  3::bigint, 'فحص الدفاتر سليم بعد الفاتورة بالقيمة');
select set_config('tst.vl1', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpi')::bigint and item_id = 1)::text, false);
select set_config('tst.vl2', (select id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpi')::bigint and item_id = 17171)::text, false);
select set_config('tst.vb', (select batch_id from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpi')::bigint and item_id = 17171)::text, false);

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg((x ->> 'item_id') || ':' || (x ->> 'stockless'), ',' order by (x ->> 'item_id')::bigint)
               from jsonb_array_elements(ph.purchase_edit_load(current_setting('tst.vpi')::bigint) -> 'lines') x),
  '1:true,17171:false', '«تعديل»: سطر كود 1 جاي للشاشة «بالقيمة»');
-- التعديل: كود 1 بقى 2000 بخصم 2.5 (1950)، وسطر كود 1 جديد بـ 100، والصنف العادي زي ما هو (40) = 2090
select set_config('tst.ve', ph.edit_purchase(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000003',
  'purchase_id', current_setting('tst.vpi')::bigint, 'supplier_id', current_setting('tst.sup')::int, 'supplier_doc_no', 'T-VALUE-1',
  'lines', jsonb_build_array(
    jsonb_build_object('line_id', current_setting('tst.vl1')::bigint, 'item_id', 1, 'packs', 2000, 'disc', 2.5, 'price', 1),
    jsonb_build_object('line_id', current_setting('tst.vl2')::bigint, 'item_id', 17171, 'packs', 4, 'price', 10),
    jsonb_build_object('item_id', 1, 'packs', 100, 'price', 1))))::text, false);
reset role;
select tst.eq((select concat_ws(' / ', i.total, (select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = i.id))
               from ph.purchase_invoices i where i.id = current_setting('tst.vpi')::bigint),
  '2090.00 / 2090.00', 'التعديل: الإجمالي وحساب المورد بالفرق');
select tst.eq((select concat_ws(' / ', count(*), count(*) filter (where batch_id is null and expiry is null), sum(cost_total))
               from ph.purchase_invoice_lines where invoice_id = current_setting('tst.vpi')::bigint and item_id = 1),
  '2 / 2 / 2050.00', 'سطرين كود 1 (المتعدل والجديد) بقيمتهم من غير تشغيلة');
select tst.eq((select string_agg(x.item_id || '=' || x.q, ',' order by x.item_id)
               from (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase' and doc_id = current_setting('tst.vpi')::bigint group by 1) x),
  '17171=4.00', 'والمخزون زي ما هو');
select tst.eq((select string_agg(item_id::text, ',') from ph.item_cost_points where purchase_id = current_setting('tst.vpi')::bigint), '17171',
  'ونقط قانون التكلفة اتكتبت تاني للصنف العادي بس');
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.vs')::bigint),
  50::numeric, 'تكلفة بيعة كود 1 (سعرها) فضلت بعد تعديل الفاتورة');

-- اشعار مرتجع: كود 1 بـ 300 (من غير صلاحية) وعلبة من الصنف العادي (10) = 310
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.vr', ph.save_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000011',
  'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-VALUE-1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'batch_id', null, 'packs', 300),
                             jsonb_build_object('item_id', 17171, 'batch_id', current_setting('tst.vb')::bigint, 'packs', 1)))) ->> 'return_id', false);
select tst.eq((select string_agg((x ->> 'item_id') || ':' || (x ->> 'stockless'), ',' order by (x ->> 'item_id')::bigint)
               from jsonb_array_elements(ph.purchase_return_edit_load(current_setting('tst.vr')::bigint) -> 'lines') x),
  '1:true,17171:false', 'الاشعار للشاشة: سطر كود 1 «بالقيمة»');
reset role;
select tst.eq((select concat_ws(' / ', r.total, (select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = r.id))
               from ph.purchase_returns r where r.id = current_setting('tst.vr')::bigint),
  '310.00 / -310.00', 'المرتجع: كود 1 بقيمته في الاشعار وحساب المورد');
select tst.eq((select concat_ws(' / ', b.item_id, rl.qty_units, rl.value) from ph.purchase_return_lines rl join ph.batches b on b.id = rl.batch_id
               where rl.return_id = current_setting('tst.vr')::bigint and b.item_id = 1),
  '1 / 300.00 / 300.00', 'سطر كود 1 على تشغيلة «من غير مخزون» بتاعته');
select tst.eq((select string_agg(x.item_id || '=' || x.q, ',' order by x.item_id)
               from (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase_return' and doc_id = current_setting('tst.vr')::bigint group by 1) x),
  '17171=-1.00', 'المخزون: العلبة العادية بس طلعت');

-- تعديل الاشعار: كود 1 بقى 500، والعلبة زي ما هي = 510
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.edit_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000012',
  'return_id', current_setting('tst.vr')::bigint, 'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-VALUE-1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 500),
                             jsonb_build_object('item_id', 17171, 'batch_id', current_setting('tst.vb')::bigint, 'packs', 1))));
reset role;
select tst.eq((select concat_ws(' / ', r.total, (select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return' and g.doc_id = r.id))
               from ph.purchase_returns r where r.id = current_setting('tst.vr')::bigint),
  '510.00 / -510.00', 'تعديل الاشعار: الإجمالي وحساب المورد بالفرق');
select tst.eq((select string_agg(x.item_id || '=' || x.q, ',' order by x.item_id)
               from (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase_return' and doc_id = current_setting('tst.vr')::bigint group by 1) x),
  '17171=-1.00', 'ومفيش حركة مخزون لكود 1');

-- حذف الاشعار، وبعده حذف الفاتورة
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.delete_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000013', 'return_id', current_setting('tst.vr')::bigint));
reset role;
select tst.eq((select concat_ws(' / ', (select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase_return'
                                          and g.doc_id = current_setting('tst.vr')::bigint),
                                       (select string_agg(x.item_id || '=' || x.q, ',' order by x.item_id)
                                        from (select item_id, sum(qty_units) as q from ph.stock_moves where doc_type = 'purchase_return'
                                                and doc_id = current_setting('tst.vr')::bigint group by 1) x))),
  '0.00 / 17171=0.00', 'حذف الاشعار: طلع من حساب المورد، والعلبة رجعت المخزون، وكود 1 مالوش حركة');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.delete_purchase(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000004', 'purchase_id', current_setting('tst.vpi')::bigint));
reset role;
select tst.eq((select sum(g.amount) from ph.party_ledger g where g.party_type = 'supplier' and g.doc_type = 'purchase' and g.doc_id = current_setting('tst.vpi')::bigint),
  0::numeric, 'حذف الفاتورة: طلعت من حساب المورد');
select tst.eq((select count(*) from ph.stock_moves where item_id = 1 and doc_type in ('purchase', 'purchase_return')
                 and doc_id in (current_setting('tst.vpi')::bigint, current_setting('tst.vr')::bigint)), 0::bigint, 'كود 1 ماتحركش في المخزون خالص');
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines sl on sl.id = c.sale_line_id where sl.sale_id = current_setting('tst.vs')::bigint),
  50::numeric, 'وتكلفة بيعة كود 1 فضلت بعد حذف الفاتورة');
select tst.eq((select count(*) from ph.health_check() where check_name in ('الرصيد = دفتر الحركة', 'الحسابات = دفتر الحسابات', 'حساب فواتير الشرا مظبوط') and ok),
  3::bigint, 'فحص الدفاتر سليم بعد التعديل والحذف');

-- سطر كود 1 على تشغيلة بجد (رصيد من أول المدة، زي اللي اتحفظ قبل «بالقيمة») بيفضل سطر مخزون زي الأول: يطلع ويتعدل ويرجع بالحذف
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock((select m.location_id from ph.stock_moves m where m.batch_id = current_setting('tst.vb')::bigint order by m.id limit 1),
  jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 5, 'unit_cost', 1)));
select set_config('tst.vob', (select max(b.id) from ph.batches b where b.item_id = 1 and b.source = 'opening')::text, false);
select set_config('tst.vr2', ph.save_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000014',
  'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-VALUE-2',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'batch_id', current_setting('tst.vob')::bigint, 'packs', 2)))) ->> 'return_id', false);
select tst.eq((select string_agg(x ->> 'stockless', ',') from jsonb_array_elements(ph.purchase_return_edit_load(current_setting('tst.vr2')::bigint) -> 'lines') x),
  'false', 'كود 1 على تشغيلة بجد: سطر مخزون مش «بالقيمة»');
select ph.edit_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000015',
  'return_id', current_setting('tst.vr2')::bigint, 'supplier_id', current_setting('tst.sup')::int, 'credit_note_no', 'R-VALUE-2',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'batch_id', current_setting('tst.vob')::bigint, 'packs', 3))));
select ph.delete_purchase_return(jsonb_build_object('client_uuid', '17171717-0000-0000-0000-000000000016', 'return_id', current_setting('tst.vr2')::bigint));
reset role;
select tst.eq((select string_agg(m.qty_units::text, ',' order by m.id) from ph.stock_moves m
               where m.doc_type = 'purchase_return' and m.doc_id = current_setting('tst.vr2')::bigint and m.batch_id = current_setting('tst.vob')::bigint),
  '-2.00,-1.00,3.00', 'طلع 2 من تشغيلته، والتعديل لـ 3 طلّع واحدة كمان، والحذف رجّع الـ 3');
rollback;

-- 2026-12-18: كارت الصنف ← خيارات زي فارما فلاي، للمالك والمدير بس (أصناف وأرقام مصنوعة):
--   «تصفير الكميات»: الصنف صفر في كل المخازن وكل تواريخ الصلاحية (السالبة كمان) في عملية واحدة، ومفيش رصيد = مفيش حاجة بتتكتب.
--   «تغيير كود هذا الصنف»: الصنف وكل اللي بيشاور عليه (حتى الدفاتر والمستندات المرحّلة) للكود الجديد، والقفل مابيتفتحش من أي طريق تاني
begin;
insert into auth.users (id, username, password_hash, kind) values ('00000000-0000-0000-0000-0000000018d1', 'manager1818', '-', 'person');
insert into ph.staff (user_id, branch_id, name, role, can_override_limit) values ('00000000-0000-0000-0000-0000000018d1', 1, 'مدير تجربة', 'manager', false);
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
update ph.staff set perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000a1';
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false) on conflict (id) do nothing;
insert into ph.items (id, name_en, pack_parts, public_price, reorder_visible, reorder_note) values
  (18181, 'DEMO RECODE TAB', 2, 20, false, 'ملاحظة تجربة'), (18182, 'DEMO OTHER TAB', 1, 5, false, null);
insert into ph.item_barcodes values ('6220000181810', 18181), ('91820', 18182);
insert into ph.locations (branch_id, name, kind) values (1, 'مخزن تصفير 1818', 'main');
select set_config('tst.z1', (select id from ph.locations where is_default_sale order by id limit 1)::text, false);
select set_config('tst.z2', (select id from ph.locations where name = 'مخزن تصفير 1818')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
-- المخزن الأول: علبتين (صلاحية +300) وعلبة (+500) = 6 وحدات؛ التاني: علبة (+300) = 2، وعليه −3 على تشغيلة الـ +500 = −1
select ph.post_opening_stock(current_setting('tst.z1')::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 18181, 'packs', 2, 'expiry', current_date + 300, 'unit_cost', 8),
  jsonb_build_object('item_id', 18181, 'packs', 1, 'expiry', current_date + 500, 'unit_cost', 8)));
select ph.post_opening_stock(current_setting('tst.z2')::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 18181, 'packs', 1, 'expiry', current_date + 300, 'unit_cost', 8)));
reset role;
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select 18181, b.id, current_setting('tst.z2')::smallint, -3, 4, 'adjust', 0 from ph.batches b where b.item_id = 18181 and b.expiry = current_date + 500;
update ph.settings set allow_negative_stock = false where id = 1;

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg((x ->> 'units')::numeric(14, 2)::text || '/' || (x ->> 'minus')::numeric(14, 2)::text, ',' order by (x ->> 'location_id')::int)
               from jsonb_array_elements(ph.item_store_qty(18181)) x),
  '6.00/0.00,-1.00/-3.00', 'تصفير الكميات: السؤال بيبيّن الكمية في كل مخزن (والسالب)');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.item_zero_all(18181)$$, 'مش مسموح', 'الكاشير مايصفّرش كميات صنف');
select tst.fails($$select ph.item_store_qty(18181)$$, 'مش مسموح', 'ولا يشوف سؤالها');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.item_zero_all(18181)$$, 'مش مسموح', 'ولا الصيدلي');
select tst.as_user('00000000-0000-0000-0000-0000000018d1');
select tst.eq((ph.item_zero_all(18181, '18181818-0000-0000-0000-000000000001') ->> 'rows')::int, 4,
  'المدير صفّر: 4 تواريخ صلاحية في مخزنين (السالبة كمان)');
reset role;
select tst.eq((select count(*) from ph.stock_balances where item_id = 18181 and qty_units <> 0), 0::bigint, 'الصنف بقى صفر في كل المخازن');
select tst.eq((select concat_ws(' / ', reorder_visible, reorder_note is null) from ph.items where id = 18181), 't / t',
  'وبعد التصفير بيبان في النواقص وملاحظة الطلب القديمة اتمسحت (زي تصفير تعديل المخزون)');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000018d1');
select tst.eq((ph.item_zero_all(18181, '18181818-0000-0000-0000-000000000001') ->> 'repeat')::boolean, true, 'نفس الطلب تاني: مابيتسجلش مرتين');
select tst.eq((ph.item_zero_all(18181, '18181818-0000-0000-0000-000000000002') ->> 'rows')::int, 0, 'مفيش رصيد: مفيش حاجة تتصفّر');
reset role;
select tst.eq((select count(*) from ph.stock_adjustments where note = 'برنامج الأصناف - تصفير الكميات'), 2::bigint,
  'مستند «تعديل المخزون» لكل مخزن بالسبب «برنامج الأصناف - تصفير الكميات»، ومفيش مستند فاضي');
select tst.eq((select count(*) from ph.health_check() where check_name = 'الرصيد = دفتر الحركة' and ok), 1::bigint, 'فحص الدفاتر سليم بعد التصفير');

-- «تغيير كود هذا الصنف»: تاريخ للصنف يتنقل (رصيد وبيعة مرحّلة وسعر اتغيّر وتذكرة محفوظة ومحتوى كارت واستخدامات وطلب موقع)
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(current_setting('tst.z1')::smallint, jsonb_build_array(
  jsonb_build_object('item_id', 18181, 'packs', 3, 'expiry', current_date + 300, 'unit_cost', 8)));
select set_config('tst.rs', ph.post_sale(jsonb_build_object('client_uuid', '18181818-0000-0000-0000-000000000011',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 18181, 'packs', 1)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 20)))) ->> 'sale_id', false);
update ph.items set public_price = 22 where id = 18181;
select ph.hold_sale('{"name": "تذكرة 1818", "bill": {"lines": [{"id": 18181, "packs": 1}, {"id": 18182, "packs": 2}]}}');
reset role;
insert into ph.item_contents (master_item_id, item_id, qty_units) values (18182, 18181, 1);
insert into ph.item_usages (item_id, body, uses) values (18181, 'قرص مرة يوميا', 2), (18185, 'قرص مرة يوميا', 1);
insert into ph.online_orders (name, phone, address, items, total)
values ('عميل موقع', '01000001818', 'عنوان تجربة 1818', '[{"item_id": 18181, "name": "DEMO RECODE TAB", "packs": 1, "price": 22}]', 22);

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.change_item_code(18181, 18185)$$, 'مش مسموح', 'الكاشير مايغيّرش كود صنف');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.change_item_code(18181, 18185)$$, 'مش مسموح', 'ولا الصيدلي');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.change_item_code(1, 18185)$$, 'أصناف متنوعة', 'كود 1 «أصناف متنوعة» مايتغيرش');
select tst.fails($$select ph.change_item_code(18181, 18182)$$, 'لا يمكن استخدام هذا الكود', 'كود صنف تاني: رسالة فارما فلاي');
select tst.fails($$select ph.change_item_code(18181, 91820)$$, 'لا يمكن استخدام هذا الكود', 'ولا باركود صنف تاني');
select tst.fails($$select ph.change_item_code(18181, 0)$$, 'غير صالح', 'كود صفر مرفوض');
-- القفل: مفيش طريق تاني
select tst.fails($$update ph.items set id = 18185 where id = 18181$$, 'تغيير كود هذا الصنف', 'كود الصنف مايتغيرش من الجدول على طول');
select tst.fails($$insert into ph.item_code_changes (old_id, new_id) values (18181, 18185)$$, 'permission denied', 'ولا حد يكتب في سجل الأكواد عشان يفتح القفل');
reset role;
select tst.fails($$update ph.sale_lines set item_id = 18182 where item_id = 18181$$, 'مابيتعدلش', 'سطر البيع المرحّل مقفول حتى من الإدارة');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.change_item_code(18181, 18185) ->> 'new')::bigint, 18185::bigint, 'المالك غيّر الكود 18181 ← 18185');
reset role;
select tst.eq((select name_en from ph.items where id = 18185), 'DEMO RECODE TAB', 'الصنف بقى بالكود الجديد');
select tst.eq((select count(*) from ph.items where id = 18181), 0::bigint, 'والكود القديم مابقاش صنف');
do $$
declare r record; n bigint;
begin
  for r in select distinct tbl, col from ph.item_ref_columns loop
    execute format('select count(*) from %s where %I = 18181', r.tbl, r.col) into n;
    if n > 0 then raise exception 'FAIL الكود القديم لسه في %.%: % سطر', r.tbl, r.col, n; end if;
  end loop;
  raise notice 'OK   مفيش سطر في أي جدول مربوط بالأصناف لسه على الكود القديم';
end $$;
select tst.eq((select count(*) from ph.sale_lines where sale_id = current_setting('tst.rs')::bigint and item_id = 18185), 1::bigint, 'سطر البيع المرحّل اتنقل');
select tst.eq((select count(*) > 0 from ph.stock_moves where item_id = 18185), true, 'وحركات المخزون (دفتر مقفول) اتنقلت مع تشغيلاتها');
select tst.eq((select item_id from ph.item_barcodes where barcode = '6220000181810'), 18185::bigint, 'الباركود مع الصنف');
select tst.eq((select count(*) from ph.price_changes where item_id = 18185), 1::bigint, 'سجل الأسعار المقفول اتنقل');
select tst.eq((select item_id from ph.item_contents where master_item_id = 18182), 18185::bigint, 'محتوى الكارت اتنقل');
select tst.eq((select string_agg(item_id || ':' || uses, ',') from ph.item_usages where body = 'قرص مرة يوميا' and item_id in (18181, 18185)), '18185:3',
  'استخدامات الأدوية (من غير ربط) اتنقلت، واللي على الكودين اتجمعت');
select tst.eq((select string_agg(e.l ->> 'id', ',' order by e.n) from ph.held_sales h, jsonb_array_elements(h.bill -> 'lines') with ordinality as e (l, n)
               where h.name = 'تذكرة 1818'), '18185,18182', 'التذكرة المحفوظة بالكود الجديد');
select tst.eq((select items -> 0 ->> 'item_id' from ph.online_orders where address = 'عنوان تجربة 1818'), '18185', 'وطلب الموقع المفتوح');
select tst.eq((select concat_ws(' / ', old_id, new_id, by_user, done_at is not null, moved ? 'ph.sale_lines.item_id') from ph.item_code_changes where old_id = 18181),
  '18181 / 18185 / 00000000-0000-0000-0000-0000000000a1 / t / t', 'السجل: مين غيّر إيه لإيه، وإيه اللي اتنقل');
select tst.eq((select count(*) from ph.health_check() where check_name = 'الرصيد = دفتر الحركة' and ok), 1::bigint, 'فحص الدفاتر سليم بعد تغيير الكود');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.pos_item('18185') ->> 'name_en', 'DEMO RECODE TAB', 'البيع بيلاقي الصنف بالكود الجديد');
select tst.eq(ph.item_code_now(array[18181, 18182]::bigint[]), '[{"old": 18181, "new": 18185}]'::jsonb, 'فاتورة مفتوحة على جهاز بالكود القديم: بتعرف الجديد');
-- الكود القديم محجوز للصنف ده لحد التحديث الليلي
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$insert into ph.items (id, name_en) values (18181, 'DEMO NEW ON OLD CODE')$$, 'لا يمكن استخدام هذا الكود', 'صنف جديد مايخدش الكود القديم');
select tst.fails($$select ph.change_item_code(18182, 18181)$$, 'لا يمكن استخدام هذا الكود', 'ولا صنف تاني يتغيّر له');
select tst.eq((ph.change_item_code(18185, 18181) ->> 'new')::bigint, 18181::bigint, 'لكن الصنف نفسه يرجع لكوده القديم');
select tst.eq((ph.change_item_code(18181, 900000005) ->> 'new')::bigint, 900000005::bigint, 'كود أكبر من اللي جاي');
select tst.eq(ph.item_next_code(), 900000006::bigint, 'والكود اللي جاي للصنف الجديد بعده (مابيخبطش فيه)');
reset role;
-- كل ربط بالأصناف جاهز يتنقل، وكل عمود كود صنف عليه ربط (غير اللي ph.change_item_code بينقلهم بنفسها): جدول جديد من غير ربط = الاختبار ده يقع
select tst.eq((select count(*) from ph.item_ref_columns where not is_deferrable), 0::bigint, 'كل ربط بالأصناف بيتأجل لآخر العملية (ربط جديد لازم يتجهز)');
select tst.eq((select string_agg(c.relname || '.' || a.attname, ',' order by c.relname, a.attname)
               from pg_class c join pg_namespace s on s.oid = c.relnamespace
               join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
               where s.nspname = 'ph' and c.relkind in ('r', 'p') and (a.attname = 'item_id' or a.attname like '%\_item\_id')
                 and not exists (select 1 from ph.item_ref_columns r where r.tbl = c.oid::regclass and r.col = a.attname::text)),
  'import_issues.item_id,item_usages.item_id', 'كل عمود كود صنف في الدفتر عليه ربط، غير الاتنين اللي ph.change_item_code بينقلهم بنفسها');
-- التحديث الليلي: الأصناف بترجع بأكواد فارما فلاي، فالاستخدامات (بتتنقل مع اليوزرات) ترجع للكود الأولاني والسجل يتقفل
select tst.eq((select count(*) from ph.menu_rpcs where path in ('rpc/item_zero_all', 'rpc/item_store_qty', 'rpc/change_item_code') and keys = '{items}'), 3::bigint,
  'الزرارين من قايمة الأصناف');
select tst.eq((ph.item_codes_after_rebuild() ->> 'changes')::int, 3, 'التحديث الليلي قفل التغييرات التلاتة');
select tst.eq((select string_agg(item_id || ':' || uses, ',') from ph.item_usages where body = 'قرص مرة يوميا' and item_id in (18181, 18185, 900000005)), '18181:3', 'والاستخدامات رجعت لكود فارما فلاي');
select tst.eq(ph.item_code_reserved(18185), false, 'والكود القديم مابقاش محجوز');
rollback;
-- «رواكد» في «تحويل بضائع من مخزن الى آخر» (202612182200): المباع في آخر 18 شهر وآخر بيع، والمعلّم بس بيتشال من النواقص، وللمالك بس
begin;
insert into ph.locations (branch_id, name, kind) values (1, 'رف رواكد 1822', 'main');
insert into ph.suppliers (name, kind) values ('مورد رواكد 1822', 'warehouse');
insert into ph.items (id, name_en, pack_parts, public_price) values
  (18221, 'DEMO SELLS TAB', 2, 30), (18222, 'DEMO OLD SALE CAP', 1, 30), (18223, 'DEMO NEVER SOLD GEL', 1, 30), (18224, 'DEMO OFFLIST CAP', 1, 30);
update ph.items set reorder_visible = true, reorder_note = 'طلب من DEMO' where id = 18221;
update ph.items set reorder_general = true where id = 18222;
update ph.items set bag_id = (select id from ph.suppliers where name = 'مورد رواكد 1822') where id = 18223;
create temp table t1822 as select (select id from ph.locations where name = 'رف رواكد 1822') as w;
grant select on t1822 to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock((select w from t1822), jsonb_build_array(
  jsonb_build_object('item_id', 18221, 'packs', 9, 'expiry', current_date + 400, 'unit_cost', 10),
  jsonb_build_object('item_id', 18222, 'packs', 9, 'expiry', current_date + 400, 'unit_cost', 10)));
-- 18221: علبة ونص النهارده وعلبة من سنتين (برّه المدة)؛ 18222: بيعة من 20 شهر بس
select ph.post_sale(jsonb_build_object('client_uuid', '18220000-0000-0000-0000-000000000001', 'location_id', (select w from t1822),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 18221, 'packs', 1, 'units', 1)), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 45))));
select ph.post_sale(jsonb_build_object('client_uuid', '18220000-0000-0000-0000-000000000002', 'location_id', (select w from t1822), 'at', now() - interval '24 months',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 18221, 'packs', 1)), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 30))));
select ph.post_sale(jsonb_build_object('client_uuid', '18220000-0000-0000-0000-000000000003', 'location_id', (select w from t1822), 'at', now() - interval '20 months',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 18222, 'packs', 1)), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 30))));
select set_config('tst.dead', ph.dead_items_check('{"ids": [18224, 18221, 18222, 18223, 18221]}')::text, false);
select tst.eq((current_setting('tst.dead')::jsonb ->> 'since')::date, (ph.business_day() - interval '18 months')::date, '«رواكد»: المباع من 18 شهر');
select tst.eq((select string_agg(concat_ws(':', x ->> 'item_id', (x ->> 'sold')::numeric::int, x ->> 'parts', x ->> 'listed', coalesce(x ->> 'last_sale', '-')), ' | ' order by (x ->> 'item_id')::int)
               from jsonb_array_elements(current_setting('tst.dead')::jsonb -> 'rows') x),
  concat_ws(' | ', concat_ws(':', 18221, 3, 2, 'true', ph.business_day()), concat_ws(':', 18222, 0, 1, 'true', ph.business_day(now() - interval '20 months')),
            '18223:0:1:true:-', '18224:0:1:false:-'),
  'لكل صنف مرة: المباع بالوحدات في المدة بس، وآخر بيع من كل التاريخ، ولسه في النواقص ولا لأ');
select tst.fails($$select ph.dead_items_check('{"ids": []}')$$, 'علّم صنف واحد', 'من غير أصناف');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.dead_items_check('{"ids": [18223]}')$$, 'للمالك بس', 'الصيدلي مايفتحش «رواكد»');
select tst.fails($$select ph.dead_items_remove('{"ids": [18223]}')$$, 'للمالك بس', 'ولا يشيل بيه من النواقص');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.dead_items_remove('{"ids": [18223]}')$$, 'للمالك بس', 'ولا الكاشير');
select tst.fails($$select ph.dead_items_ids('{"ids": [18223]}')$$, 'permission denied', 'المساعد الداخلي مقفول');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.dead_items_remove('{"ids": [18222, 18223, 18224]}') ->> 'n')::int, 2, 'المالك: المعلّم اللي كان في النواقص بس بيتعد');
reset role;
select tst.eq((select string_agg(concat_ws(':', id, reorder_visible, reorder_general, bag_id is null, coalesce(reorder_note, '-')), ' | ' order by id) from ph.items where id between 18221 and 18224),
  '18221:t:f:t:طلب من DEMO | 18222:f:f:t:- | 18223:f:f:t:- | 18224:f:f:t:-', 'المعلّم بس اتشال (عامة وشنطة)، واللي مااتعلّمش مكانه بملاحظته');
select tst.eq((select count(*) from ph.items where id in (18222, 18223) and reorder_at = now()), 2::bigint, 'و«ناقص من» = وقت الشيل زي فارما فلاي');
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.dead_items_check(jsonb)', 'execute'), has_function_privilege('anon', 'ph.dead_items_remove(jsonb)', 'execute'))),
  'f / f', 'من غير دخول مفيش');
rollback;

-- ===== «تسجيلات الشاشة» (202612191900): أي موظف بيتسجّل، والمالك بس بيشوف، والقديم بيتمسح لوحده =====
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.screenrec_state()::text, '{"on": true, "days": 30}', 'من غير إعداد: التسجيل شغال و30 يوم، ومن غير المساحة لغير المالك');
select tst.eq(ph.screenrec_save(jsonb_build_object('tab', 'testtab001', 'seq', 1, 'from', floor(extract(epoch from now()) * 1000) - 5000,
  'to', floor(extract(epoch from now()) * 1000), 'frames', 3, 'z', false, 'data', 'eyJmIjpbXX0=')) ->> 'on', 'true', 'الكاشير: تسجيله بيتحفظ');
select tst.fails($$select ph.screenrec_list('{}')$$, 'مش مسموح', 'الكاشير مايشوفش القايمة');
select tst.fails($$select ph.screenrec_get('testtab001', 1)$$, 'مش مسموح', 'ولا يشغّل تسجيل');
select tst.fails($$select ph.screenrec_set('{"on": false}')$$, 'مش مسموح', 'ولا يقفل التسجيل');
select tst.fails($$select count(*) from ph.screen_recs$$, 'permission denied', 'الجدول نفسه مقفول');
select tst.fails($$select ph.screenrec_purge()$$, 'permission denied', 'والمسح الداخلي مقفول');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(concat_ws(':', x ->> 'tab', x ->> 'seq', x ->> 'user', x ->> 'frames'), ' ') from jsonb_array_elements(ph.screenrec_list('{}') -> 'parts') x),
  'testtab001:1:00000000-0000-0000-0000-0000000000c1:3', 'المالك: جلسة الكاشير في يوم النهارده');
select tst.eq(ph.screenrec_list('{}') -> 'users' -> 0 ->> 'name', 'كاشير', 'باسمه');
select tst.eq(jsonb_array_length(ph.screenrec_list(jsonb_build_object('user', '00000000-0000-0000-0000-0000000000a1')) -> 'parts'), 0, 'فلتر المستخدم');
select tst.eq(ph.screenrec_get('testtab001', 1) ->> 'data', 'eyJmIjpbXX0=', 'المالك بيقرا المحتوى زي ما اتبعت');
select tst.eq(ph.screenrec_state() ? 'mb', true, 'المساحة للمالك');
reset role;
insert into ph.screen_recs (tab, seq, user_id, from_at, to_at, frames, z, data)
values ('oldtab0001', 1, '00000000-0000-0000-0000-0000000000c1', now() - interval '40 days', now() - interval '40 days', 1, false, 'x');
set role authenticated;
select ph.screenrec_set('{"on": true, "days": 30}');
reset role;
select tst.eq((select string_agg(tab, ' ') from ph.screen_recs), 'testtab001', 'الأقدم من مدة الحفظ اتمسح، والجديد فضل');
set role authenticated;
select tst.fails($$select ph.screenrec_set('{"days": 0}')$$, 'مدة الحفظ', 'مدة الحفظ من 1 لـ 365');
select tst.eq(ph.screenrec_set('{"on": false}') ->> 'on', 'false', 'المالك قفل التسجيل');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.screenrec_save('{"tab": "testtab001", "seq": 2, "from": 0, "to": 0, "frames": 1, "z": false, "data": "eA=="}') ->> 'on', 'false', 'وهو مقفول: مفيش حفظ');
reset role;
select tst.eq((select count(*) from ph.screen_recs), 1::bigint, 'ولا سطر زاد');
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.screenrec_save(jsonb)', 'execute'), has_function_privilege('anon', 'ph.screenrec_get(text, integer)', 'execute'))),
  'f / f', 'من غير دخول مفيش');
rollback;

-- ===== باقي إعدادات فارما فلاي (202612192300): تقريب الإجمالي، حد الآجل، مرتجع الكاشير، المشتريات، قايمة المهام =====
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', s ->> 'total_round', s ->> 'cashier_returns', s ->> 'receipt_after_hd', s ->> 'purchase_validity_months', coalesce(s ->> 'task_keep_hours', '-')) from ph.settings_get() s),
  '0.05 / false / true / 12 / -', 'الأول: تقريب 5 قروش، مرتجع الكاشير مقفول، إيصال التوصيل بيتطبع، 12 شهر، المنتهية لآخر اليوم');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"total_round": "0.3"}'::jsonb)$$, 'مش من الاختيارات', 'تقريب مش من الاختيارات');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"purchase_validity_months": "0"}'::jsonb)$$, 'من 1 لـ 60', 'شهور الصلاحية من 1 لـ 60');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"task_keep_hours": "800"}'::jsonb)$$, 'من صفر لـ 720', 'ساعات المهمة المنتهية');
select tst.fails($$select ph.save_settings(ph.settings_get() || '{"credit_max_discount": "120"}'::jsonb)$$, 'اكبر من 100', 'حد الآجل مايعدّيش 100');
select tst.eq((select concat_ws(' / ', s ->> 'total_round', s ->> 'credit_max_discount', s ->> 'cashier_returns', s ->> 'receipt_after_hd', s ->> 'purchase_max_diff', s ->> 'purchase_validity_months', s ->> 'new_item_variable_price', s ->> 'task_keep_hours', s ->> 'tasks_at_start')
    from ph.save_settings(ph.settings_get() || '{"total_round": "0.25", "credit_max_discount": "7.5", "cashier_returns": true, "receipt_after_hd": false, "purchase_max_diff": "3", "purchase_validity_months": "6", "new_item_variable_price": true, "task_keep_hours": "1", "tasks_at_start": true}'::jsonb) s),
  '0.25 / 7.50 / true / false / 3.00 / 6 / true / 1 / true', 'الإعدادات الجديدة اتحفظت');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((select concat_ws(' / ', r ->> 'total_round', r ->> 'credit_max_discount', r ->> 'cashier_returns', r ->> 'after_hd') from ph.receipt_info() r),
  '0.25 / 7.50 / true / false', 'شاشة البيع بتاخد الإعدادات الجديدة');
select tst.eq((select concat_ws(' / ', o ->> 'purchase_max_diff', o ->> 'purchase_validity_months', o ->> 'new_item_variable_price', o ->> 'tasks_at_start') from ph.shop_options() o),
  '3.00 / 6 / true / true', 'وباقي الشاشات');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000aa","refund":"cash","lines":[]}')$$, 'المرتجع فاضي', 'الكاشير مسموحله المرتجع لما المالك يسمح');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq(ph.save_settings(ph.settings_get() || '{"cashier_returns": false}'::jsonb) ->> 'cashier_returns', 'false', 'اتقفل تاني');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-0000000000ab","refund":"cash","lines":[]}')$$, 'مش مسموح', 'وهو مقفول: الكاشير مايسجلش مرتجع');
reset role;
insert into ph.tasks (body, done, done_at) values ('مهمة خلصت من ساعتين', true, now() - interval '2 hours'), ('مهمة لسه خالصة', true, now());
set role authenticated;
select tst.eq((select concat_ws(' / ', bool_or(x ->> 'body' = 'مهمة خلصت من ساعتين'), bool_or(x ->> 'body' = 'مهمة لسه خالصة')) from jsonb_array_elements(ph.task_list()) x), 'f / t', 'المنتهية من أكتر من ساعة اتشالت من القايمة، واللي لسه خالصة فاضلة');
select tst.eq((select concat_ws(' / ', has_function_privilege('anon', 'ph.shop_options()', 'execute'), has_function_privilege('anon', 'ph.receipt_info()', 'execute'))), 'f / f', 'من غير دخول مفيش');
rollback;

-- ===== ناقص الشاشات (202612192400): اخفاء محتويات المخزن، تقرير محتويات المخزون، تنبيه رقم المورد، خصم العميل النقدي، عملاء التوصيل =====
begin;
insert into ph.locations (branch_id, name, kind) values (1, 'مخزن مخفي تجربة', 'main');
insert into ph.items (id, name_en, public_price) values (7301, 'DEMO HIDE TAB', 12), (7302, 'DEMO NOREPORT SYRUP', 13);
insert into ph.batches (item_id, expiry, public_price, source) values (7301, current_date + 500, 12, 'opening');
insert into ph.stock_balances (item_id, location_id, batch_id, qty_units)
  select 7301, l.id, b.id, 5 from ph.locations l, ph.batches b where l.name = 'مخزن مخفي تجربة' and b.item_id = 7301;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select coalesce(sum(units), 0)::integer::text from ph.v_onhand where item_id = 7301), '5', 'قبل الاخفاء: الرصيد محسوب');
select tst.eq((select x ->> 'hidden' from jsonb_array_elements(ph.store_hide((select id from ph.locations where name = 'مخزن مخفي تجربة')::integer, true)) x where x ->> 'name' = 'مخزن مخفي تجربة'),
  'true', 'المخزن اتخفى');
select tst.eq((select coalesce(sum(units), 0)::integer::text from ph.v_onhand where item_id = 7301), '0', 'بعد الاخفاء: رصيده مش محسوب');
select tst.fails($$select ph.store_default((select id from ph.locations where name = 'مخزن مخفي تجربة')::integer)$$, 'محتوياته مخفية', 'المخفي مايبقاش افتراضي');
select tst.fails($$select ph.store_hide((select id from ph.locations where is_default_sale)::integer, true)$$, 'مايتخفيش', 'الافتراضي مايتخفيش');
select tst.eq((select x ->> 'hidden' from jsonb_array_elements(ph.store_hide((select id from ph.locations where name = 'مخزن مخفي تجربة')::integer, false)) x where x ->> 'name' = 'مخزن مخفي تجربة'),
  'false', 'اتظهر تاني');
-- «اظهار بتقرير محتويات المخزون» مقفول = مايطلعش في التقرير
reset role;
update ph.items set in_stock_report = false where id = 7302;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select concat_ws(' / ', bool_or(x ->> 0 = 'DEMO HIDE TAB'), bool_or(x ->> 0 = 'DEMO NOREPORT SYRUP')) from jsonb_array_elements(ph.report_stock_print('{}'::jsonb) -> 'rows') x),
  't / f', 'المقفول مش في «طباعة محتويات المخزون»');
-- رقم المورد متسجل على عميل: تنبيه والحفظ بيتم
select tst.eq((select ph.save_customer('{"name": "عميل رقم تجربة", "phones": ["01000000077"]}'::jsonb) ->> 'name'), 'عميل رقم تجربة', 'عميل برقم');
select tst.eq((select (ph.save_supplier('{"name": "مورد تنبيه تجربة", "phones": ["01000000077"]}'::jsonb) ->> 'warn') like '%عميل رقم تجربة%')::text, 'true', 'تنبيه: الرقم على عميل');
-- خصم العميل النقدي أكبر من المسموح
select ph.save_settings(ph.settings_get() || '{"max_discount": "10"}'::jsonb);
select tst.fails($$select ph.save_customer('{"cash": true, "name": "عميل نقدي خصم", "discount_pct": 15}'::jsonb)$$, 'نسبة الخصم الممنوحة اكبر من نسبة الخصم المسموحة', 'خصم العميل النقدي فوق المسموح');
select tst.eq((select ph.save_customer('{"cash": true, "name": "عميل نقدي خصم", "discount_pct": 10}'::jsonb) ->> 'name'), 'عميل نقدي خصم', 'وعند الحد بيتحفظ');
-- تقرير عملاء التوصيل
select ph.save_customer('{"delivery": true, "name": "عميل توصيل تقرير", "phones": ["01000000088"], "street": "شارع تجربة", "area": "حي تجربة", "building": "3"}'::jsonb);
select tst.eq((select concat_ws(' / ', x ->> 'street', x ->> 'area', x ->> 'total', x -> 'phones' ->> 0) from jsonb_array_elements(ph.hd_customers_report()) x where x ->> 'name' = 'عميل توصيل تقرير'),
  'شارع تجربة / حي تجربة / 0 / 01000000088', 'سطر تقرير التوصيل');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.hd_customers_report()$$, 'مش مسموح', 'الكاشير مايشوفش التقرير');
select tst.fails($$select ph.store_hide(1, true)$$, 'مش مسموح', 'الكاشير مايخفيش مخزن');
rollback;

-- ===== ناقص المطبوعات (202612192500): رأس المنشأة واللوجو =====
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select (ph.firm_head() ->> 'logo') is null)::text, 'true', 'من غير لوجو في الأول');
select tst.eq((select ph.save_logo('data:image/png;base64,iVBORw0KGgo=') ->> 'logo'), 'data:image/png;base64,iVBORw0KGgo=', 'المالك يحفظ اللوجو');
select tst.fails($$select ph.save_logo('http://example.com/a.png')$$, 'اللوجو لازم يبقى صورة', 'مش أي رابط');
select tst.eq((select (ph.save_logo('') ->> 'logo') is null)::text, 'true', 'مسح اللوجو');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.save_logo('data:image/png;base64,iVBORw0KGgo=')$$, 'مش مسموح', 'الكاشير مايغيرش اللوجو');
select tst.eq((select (ph.firm_head() ? 'name'))::text, 'true', 'الكاشير بيطبع برأس المنشأة');
rollback;

-- ===== «إيصال تقفيل الوردية» =====
begin;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.cash_handover('{"counted": 100}'::jsonb);
select tst.eq((select ph.shift_receipt() ->> 'counted'), '100.00', 'إيصال التقفيل: المعدود');
select tst.eq((select (ph.shift_receipt() -> 'kinds' ? 'credit')::text), 'true', 'إيصال التقفيل: الآجل لوحده');
select tst.eq((select (ph.shift_receipt() ->> 'diff' is not null)::text), 'true', 'المالك يشوف الفارق');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.shift_receipt(1)$$, 'مش مسموح', 'الكاشير مايشوفش ورديات غيره');
select ph.cash_handover('{"counted": 5}'::jsonb);
select tst.eq((select (ph.shift_receipt() ->> 'diff' is null)::text), 'true', 'الكاشير بيطبع ورديته من غير الفارق');
rollback;

-- ===== مراجعة الكود (202612211000): سعر السطر، ضريبة تسليم الحجز، المرتجع من بيعة لسه عليها باقي، «المدفوع للعميل» للكاشير =====
begin;
insert into ph.items (id, name_en, pass_through, track_stock) values (1, 'MISC ITEMS', true, false) on conflict (id) do nothing;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (12101, 'DEMO PP TAB', 1, 100, false), (12102, 'DEMO RES VAT TAB', 1, 100, false), (12103, 'DEMO OPEN RET TAB', 1, 50, false);
insert into ph.customers (name, phone, credit_limit) values ('عميل مراجعة تجربة', '201000012101', 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.post_opening_stock(1::smallint, jsonb_build_array(jsonb_build_object('item_id', 12101, 'packs', 10, 'unit_cost', 60),
  jsonb_build_object('item_id', 12102, 'packs', 10, 'unit_cost', 60), jsonb_build_object('item_id', 12103, 'packs', 10, 'unit_cost', 30)));
select set_config('tst.rvt', (ph.save_vat_type('{"name": "ضريبة مراجعة تجربة", "pct": 14}') ->> 'id'), false);
select ph.save_vat_type(format('{"id": %s, "name": "ضريبة مراجعة تجربة", "pct": 14, "on_sales": true}', current_setting('tst.rvt'))::jsonb);
reset role;
update ph.items set vat_id = current_setting('tst.rvt')::smallint where id = 12102;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
-- 1) السعر اللي الشاشة حسبت بيه (pp): اتغيّر على جهاز تاني = الحفظ بيقف، نفسه = بيتحفظ، من غيره زي ما كان
select tst.fails($$select ph.post_sale('{"client_uuid": "12112112-0000-0000-0000-000000000001", "lines": [{"item_id": 12101, "packs": 1, "pp": 90}],
  "payments": [{"method": "cash", "amount": 90}]}')$$, 'السعر على DEMO PP TAB اتغيّر (100.00 دلوقتي)', 'السعر اتغيّر من ساعة ما الصنف نزل: الحفظ بيقف');
select tst.eq(ph.post_sale('{"client_uuid": "12112112-0000-0000-0000-000000000002", "lines": [{"item_id": 12101, "packs": 1, "pp": 100}],
  "payments": [{"method": "cash", "amount": 100}]}') ->> 'total', '100.00', 'نفس السعر: بيتحفظ');
select tst.eq(ph.post_sale('{"client_uuid": "12112112-0000-0000-0000-000000000003", "lines": [{"item_id": 12101, "packs": 1}],
  "payments": [{"method": "cash", "amount": 100}]}') ->> 'total', '100.00', 'من غير pp (الجملة، الحجز): زي ما كان');
-- 2) تسليم حجز صنف عليه ضريبة 14%: الفاتورة والمطلوب 114، مش 100
select (ph.save_reservation('{"customer_name": "زبون ضريبة الحجز", "lines": [{"item_id": 12102, "packs": 1}]}') ->> 'id')::bigint as vrid \gset
select tst.eq((select concat_ws(' ', d ->> 'total', d ->> 'collect') from ph.deliver_reservation(jsonb_build_object('id', :vrid,
  'client_uuid', '12112112-0000-0000-0000-000000000004')) d), '114.00 114.00', 'تسليم الحجز بالضريبة: 114');
-- 3) بيعة 100 اتدفع منها 30 والباقي 70 على «اسم العملية»: المرتجع منها مستني الباقي يتحصّل
select set_config('tst.ro', ph.post_sale('{"client_uuid": "12112112-0000-0000-0000-000000000005", "lines": [{"item_id": 12103, "packs": 2}],
  "payments": [{"method": "cash", "amount": 30}], "open_kind": "partial", "open_name": "عملية مراجعة"}') ->> 'sale_id', false);
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails(format($$select ph.post_sale_return(jsonb_build_object('client_uuid', '12112112-0000-0000-0000-000000000006', 'sale_id', %s,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select id from ph.sale_lines where sale_id = %s), 'qty_units', 1))))$$,
  current_setting('tst.ro'), current_setting('tst.ro')), 'لسه عليها 70.00 ماتحصّلتش', 'المرتجع من بيعة لسه عليها باقي: مستني التحصيل');
reset role;
select tst.eq((select count(*) from ph.sale_returns where sale_id = current_setting('tst.ro')::bigint), 0::bigint, 'ومفيش مرتجع اتسجل ولا فلوس طلعت من الدرج');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select ph.open_sale_collect(jsonb_build_object('client_uuid', '12112112-0000-0000-0000-000000000007', 'sale_id', current_setting('tst.ro')::bigint, 'amount', 70));
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '12112112-0000-0000-0000-000000000008', 'sale_id', current_setting('tst.ro')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select id from ph.sale_lines where sale_id = current_setting('tst.ro')::bigint), 'qty_units', 1))))
  ->> 'total')::numeric, 50::numeric, 'بعد ما الباقي اتحصّل: المرتجع ماشي');
-- 4) «المدفوع للعميل» في مرتجع الكاشير الآجل («السماح للكاشير بعمل مرتجع» مفتوح)، وسند RF لوحده للكاشير لأ
select ph.post_sale(jsonb_build_object('client_uuid', '12112112-0000-0000-0000-000000000009', 'customer_id', (select id from ph.customers where phone = '201000012101'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 1, 'packs', 1, 'price', 0, 'no_stock', true)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', 40))));
reset role;
update ph.settings set cashier_returns = true where id = 1;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '12112112-0000-0000-0000-00000000000a', 'refund', 'credit',
  'customer_id', (select id from ph.customers where phone = '201000012101'), 'paid_out', 40,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12101, 'packs', 1)))) ->> 'paid_out')::numeric, 40::numeric,
  'الكاشير: مرتجع آجل فيه رد فلوس ماشي');
select tst.fails(format($$select ph.post_payment(jsonb_build_object('kind', 'to_customer', 'party_id', %s, 'amount', 5,
  'account_id', (select pm.account_id from ph.payment_methods pm where pm.code = 'cash')))$$, (select id from ph.customers where phone = '201000012101')),
  'مش مسموح', 'سند رد فلوس لوحده: الكاشير لأ زي ما كان');
rollback;

-- ===== مراجعة الكود (202612211100): تكلفة البيع بعد فاتورة جديدة، وتغيير «الوحدات بالعبوة» على صنف عليه رصيد =====
begin;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد مراجعة تجربة', 'warehouse', '9211');
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12111, 'DEMO RECOST TAB', 1, 100, false), (12112, 'DEMO SPLIT TAB', 1, 90, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create function pg_temp.buy(p_uuid text, p_item bigint, p_packs numeric, p_disc numeric, p_doc text, p_date date) returns jsonb language sql as $$
  select ph.save_purchase(jsonb_build_object('client_uuid', p_uuid, 'supplier_id', (select id from ph.suppliers where legacy_id = '9211'), 'supplier_doc_no', p_doc,
    'invoice_date', p_date, 'lines', jsonb_build_array(jsonb_build_object('item_id', p_item, 'packs', p_packs, 'disc', p_disc)))) $$;
-- 1) فاتورة امبارح بـ 60، بيعة النهارده، وبعدها فاتورة بتاريخ النهارده بـ 70: البيعة تكلفتها 70 (آخر شرا يوم البيع أو قبله)
select pg_temp.buy('12112113-0000-0000-0000-000000000001', 12111, 5, 40, 'RV-1', ph.business_day() - 1);
select set_config('tst.rc', ph.post_sale('{"client_uuid": "12112113-0000-0000-0000-000000000002", "lines": [{"item_id": 12111, "packs": 2}],
  "payments": [{"method": "cash", "amount": 200}]}') ->> 'sale_id', false);
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id where l.sale_id = current_setting('tst.rc')::bigint),
  60::numeric, 'البيعة على تكلفة فاتورة امبارح');
select pg_temp.buy('12112113-0000-0000-0000-000000000003', 12111, 5, 30, 'RV-2', ph.business_day());
select tst.eq((select c.law_cost from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id where l.sale_id = current_setting('tst.rc')::bigint),
  70::numeric, 'اتكتبت فاتورة بتاريخ النهارده بعدها: البيعة على تكلفتها من غير ما الفاتورة تتعدّل');
-- 2) 5 علب بـ 45 العلبة، بيعة علبة، وبعدها الصنف اتقسم 10 شرايط: 4 علب زي ما هي، والتكلفة والمرتجع بالعلبة زي ما هم
select pg_temp.buy('12112113-0000-0000-0000-000000000004', 12112, 5, 50, 'RV-3', ph.business_day());
select set_config('tst.sp', ph.post_sale('{"client_uuid": "12112113-0000-0000-0000-000000000005", "lines": [{"item_id": 12112, "packs": 1}],
  "payments": [{"method": "cash", "amount": 90}]}') ->> 'sale_id', false);
update ph.items set pack_parts = 10 where id = 12112;
select tst.eq((select string_agg(b.qty_units || ' × ' || x.unit_cost, ' ') from ph.stock_balances b join ph.batches x on x.id = b.batch_id where b.item_id = 12112),
  '40.00 × 4.5000', 'اتقسم 10: الأربع علب بقوا 40 شريط بـ 4.5');
select tst.eq((select l.qty_units || ' × ' || l.unit_price || ' = ' || l.line_total || ' / ' || c.law_cost from ph.sale_lines l join ph.sale_line_costs c on c.sale_line_id = l.id
  where l.sale_id = current_setting('tst.sp')::bigint), '10.00 × 9.0000 = 90.00 / 4.5000', 'والعلبة اللي اتباعت قبل التقسيم: 10 شرايط بنفس قيمتها وتكلفتها');
select tst.eq(ph.law_unit_cost(12112, ph.business_day()), 4.5::numeric, 'وتكلفة الشريط الجاي 4.5');
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name <> 'مفيش رصيد بالسالب'), null::text, 'والفحص الذاتي سليم');   -- (السالب من اختبارات قبل كده مقصود)
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '12112113-0000-0000-0000-000000000006', 'sale_id', current_setting('tst.sp')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', (select id from ph.sale_lines where sale_id = current_setting('tst.sp')::bigint), 'qty_units', 10)))) ->> 'total')::numeric,
  90::numeric, 'مرتجع العلبة القديمة بعد التقسيم: 90');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12112), 50::numeric, 'ورجعت علبة كاملة: 50 شريط');
-- علبة مفتوحة: زي فارما فلاي
select ph.post_sale('{"client_uuid": "12112113-0000-0000-0000-000000000007", "lines": [{"item_id": 12112, "units": 3}], "payments": [{"method": "cash", "amount": 27}]}');
select tst.fails($$update ph.items set pack_parts = 5 where id = 12112$$, 'بسبب وجود رصيد اجزاء للصنف', 'فيه علبة مفتوحة: عدد الأجزاء مايتغيرش');
select ph.post_sale('{"client_uuid": "12112113-0000-0000-0000-000000000008", "lines": [{"item_id": 12112, "units": 7}], "payments": [{"method": "cash", "amount": 63}]}');
update ph.items set pack_parts = 3 where id = 12112;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12112), 12::numeric, 'من 10 لـ 3 وفيه شرايط اتباعت: الأربع علب = 12');
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name = 'الرصيد = دفتر الحركة'), null::text, 'والرصيد = دفتر الحركة');
reset role;
select tst.eq((select count(*) from ph.item_parts_changes where item_id = 12112 and done_at is not null), 2::bigint, 'التغييرين متسجلين، والقفل اتقفل بعدهم');
-- تشغيلة خلصت ومالهاش سطر رصيد (زي المنقولة من فارما فلاي): 3 ← 2 ← 3 مابيسيبش كسور في حركتها (202612232350)
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12113, 'DEMO THIRDS TAB', 3, 90, false);
set role authenticated;
select pg_temp.buy('12112113-0000-0000-0000-000000000011', 12113, 1, 50, 'RV-4', ph.business_day());
select ph.post_sale(jsonb_build_object('client_uuid', '12112113-0000-0000-0000-00000000002' || g, 'lines', '[{"item_id": 12113, "units": 1}]'::jsonb,
  'payments', '[{"method": "cash", "amount": 30}]'::jsonb)) from generate_series(1, 3) g;
reset role;
delete from ph.stock_balances where item_id = 12113;
set role authenticated;
update ph.items set pack_parts = 2 where id = 12113;
select tst.eq((select sum(qty_units) from ph.stock_moves where item_id = 12113), 0::numeric, 'من 3 لـ 2 والصنف خلصان: حركته صفر من غير كسور');
update ph.items set pack_parts = 3 where id = 12113;
select tst.eq((select sum(qty_units) from ph.stock_moves where item_id = 12113), 0::numeric, 'ورجع 3: لسه صفر');
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name = 'الرصيد = دفتر الحركة'), null::text, 'والرصيد = دفتر الحركة للخلصان كمان');
reset role;
select tst.fails(format('update ph.sale_lines set qty_units = 1 where sale_id = %s', current_setting('tst.sp')), 'مابيتعدلش', 'والدفتر مقفول زي ما كان');
rollback;

-- فروق القروش (202612250200): الاجمالي بيترفع مرة واحدة زي فاتورة البيع في التبادل وعرض الأسعار والحجز وتسليمه والفاتورة الغير مرصدة،
--   وتكلفة اللي رجع على كذا مرة = تكلفة السطر بالظبط، و3 ← 2 ← 3 بيرجّع كل رقم زي ما كان
begin;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد قروش تجربة', 'warehouse', '9212');
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values
  (12251, 'DEMO THIRD A TAB', 3, 100, false), (12252, 'DEMO THIRD B TAB', 3, 100, false), (12253, 'DEMO THIRD C TAB', 3, 100, false);
select tst.eq((select string_agg(ph.round_total(g, o)::text, ' ' order by n) from (values (1, 100.05, 0.05), (2, 100.05, 0.044), (3, 47.99, 0), (4, 0, 0), (5, 12.005, 0), (6, 12.006, 0)) v (n, g, o)),
  '100.00 100.05 48.00 0 12.00 12.05', 'التقريب: مرة واحدة لفوق لأقرب 5 قروش، ونص القرش بيقع');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.save_purchase(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-000000000001', 'supplier_id', (select id from ph.suppliers where legacy_id = '9212'),
  'supplier_doc_no', 'PI-1', 'invoice_date', ph.business_day(), 'lines',
  (select jsonb_agg(jsonb_build_object('item_id', i, 'packs', 6, 'disc', 50)) from generate_series(12251, 12253) i)));
select set_config('tst.l3', (select jsonb_agg(jsonb_build_object('item_id', i, 'packs', 0, 'units', 1))::text from generate_series(12251, 12253) i), false);
-- شريط من كل علبة بـ 100: كل سطر 33.35، والاجمالي 100.00 مش 100.05
select set_config('tst.xp', ph.save_exchange('{"name": "قروش تجربة"}') ->> 'id', false);
select tst.eq(ph.save_exchange_doc(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-000000000002', 'exchange_id', current_setting('tst.xp')::bigint, 'direction', 'out',
  'lines', current_setting('tst.l3')::jsonb)) ->> 'total', '100.00', 'التبادل: 3 شرايط من 3 علب بـ 100 = 100.00');
select tst.eq((select concat_ws(' ', d ->> 'total', d #>> '{lines,0,line_total}') from ph.exchange_doc((ph.exchange_moves(current_setting('tst.xp')::bigint) #>> '{out,0,id}')::bigint) d),
  '100.00 33.35', 'والسطر لوحده 33.35 زي ما هو');
select set_config('tst.qp', ph.save_quote(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-000000000003', 'discount', 10, 'lines', current_setting('tst.l3')::jsonb)) ->> 'id', false);
select tst.eq((select concat_ws(' ', q ->> 'subtotal', q ->> 'discount', q ->> 'total') from ph.quote_get(current_setting('tst.qp')::bigint) q), '100.00 10.00 90.00', 'عرض الأسعار: 100 − 10 = 90');
select tst.fails($$select ph.save_reservation(jsonb_build_object('customer_name', 'زبون', 'deposit', 100.05, 'lines', current_setting('tst.l3')::jsonb))$$, 'أكبر من اجمالى', 'العربون مايعدّيش الاجمالي بعد التقريب');
select set_config('tst.rp', ph.save_reservation(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-000000000004', 'customer_name', 'زبون القروش', 'deposit', 40,
  'lines', current_setting('tst.l3')::jsonb)) ->> 'id', false);
select tst.eq((select concat_ws(' ', r ->> 'total', r ->> 'deposit') from ph.reservation_get(current_setting('tst.rp')::bigint) r), '100.00 40.00', 'الحجز بنفس اجمالي الفاتورة اللي هتطلع منه');
select tst.eq((select concat_ws(' ', d ->> 'total', d ->> 'deposit', d ->> 'collect') from ph.deliver_reservation(jsonb_build_object('id', current_setting('tst.rp')::bigint,
  'client_uuid', '12250000-0000-0000-0000-000000000005')) d), '100.00 40.00 60.00', 'التسليم: الفاتورة 100 ويتحصّل 60');
select tst.eq((select concat_ws(' ', s ->> 'gross', s ->> 'discount', s ->> 'net') from ph.save_unposted_sale(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-000000000006',
  'customer_name', 'زبون القروش', 'doc_at', now() - interval '1 hour', 'discount', 5, 'lines', current_setting('tst.l3')::jsonb)) s), '100.00 5.00 95.00', 'الفاتورة الغير مرصدة: 100 − 5 = 95');
reset role;
select tst.eq((select concat_ws(' ', s.subtotal, s.discount, s.total, s.paid, s.on_credit) from ph.sales s join ph.reservations r on r.sale_id = s.id where r.id = current_setting('tst.rp')::bigint),
  '100.05 0.05 100.00 100.00 0.00', 'وفاتورة التسليم زي شاشة البيع: السطور 100.05 والتقريب على الخصم');
select tst.eq((select count(*) from ph.party_ledger where doc_type = 'sale' and doc_id = (select sale_id from ph.reservations where id = current_setting('tst.rp')::bigint)), 0::bigint, 'ومن غير قرش على حساب حد');
update ph.settings set total_round = 0 where id = 1;
select tst.eq(ph.round_total(100.05, 0.05), 100.05, '«من غير تقريب» في الإعدادات: مجموع السطور زي ما هو');
update ph.settings set total_round = 0.05 where id = 1;
-- علبة بـ 50 تكلفة (الشريط 16.6667) اتباعت شرايط ورجعت شريط شريط: تكلفة المرتجعات = تكلفة البيعة
set role authenticated;
select set_config('tst.sp', ph.post_sale('{"client_uuid": "12250000-0000-0000-0000-000000000007", "lines": [{"item_id": 12251, "packs": 1}],
  "payments": [{"method": "cash", "amount": 100}]}') ->> 'sale_id', false);
select ph.post_sale_return(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-00000000001' || g, 'sale_id', current_setting('tst.sp')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', l.id, 'qty_units', 1))))
from generate_series(1, 3) g, (select id from ph.sale_lines where sale_id = current_setting('tst.sp')::bigint) l;
select tst.eq((select concat_ws(' ', count(*), sum((x ->> 'cost')::numeric), sum((x ->> 'total')::numeric), sum((x ->> 'profit')::numeric)) from jsonb_array_elements(ph.report_profit(
  jsonb_build_object('by', 'item', 'from', ph.business_day(), 'to', ph.business_day() + 1)) -> 'rows') x where x ->> 'code' = '12251' and x ->> 'kind' = 'مرتجعات'),
  '3 -50.00 -100.00 -50.00', 'تقرير الربح: 3 مرتجعات بشريط، تكلفتهم 50.00 بالظبط (كانت 50.01)');
-- كارت «بالقرص» 3 وحدات فيه وحدة واحدة من صنف: اتباع كله ورجع وحدة وحدة، والمحتوى رجع كامل (كان بينقص 0.01)
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values (12254, 'DEMO THIRD CARD', 3, 90, false, false);
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12254, 12252, 0.3333);
select set_config('tst.cs', (select sum(qty_units)::text from ph.stock_balances where item_id = 12252), false);
set role authenticated;
select set_config('tst.sc', ph.post_sale('{"client_uuid": "12250000-0000-0000-0000-000000000030", "lines": [{"item_id": 12254, "packs": 1}],
  "payments": [{"method": "cash", "amount": 90}]}') ->> 'sale_id', false);
select tst.eq(current_setting('tst.cs')::numeric - (select sum(qty_units) from ph.stock_balances where item_id = 12252), 1.00, 'الكارت طلّع وحدة من الصنف اللي جواه');
select ph.post_sale_return(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-00000000004' || g, 'sale_id', current_setting('tst.sc')::bigint,
  'lines', jsonb_build_array(jsonb_build_object('sale_line_id', l.id, 'qty_units', 1))))
from generate_series(1, 3) g, (select id from ph.sale_lines where sale_id = current_setting('tst.sc')::bigint and content_of is null) l;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12252), current_setting('tst.cs')::numeric, 'والكارت رجع على 3 مرات: محتواه رجع كله');
-- 3 ← 2 ← 5 ← 3: الكميات والتكلفة والسعر زي ما كانوا (شريط كمان اتباع عشان الرصيد يبقى علب كاملة)
select ph.post_sale('{"client_uuid": "12250000-0000-0000-0000-000000000020", "lines": [{"item_id": 12251, "units": 1}], "payments": [{"method": "cash", "amount": 33.35}]}');
reset role;
create temp table pc_t as select 'm' || m.id as k, m.qty_units as q, m.unit_cost as c from ph.stock_moves m where m.item_id = 12251
  union all select 's' || l.id, l.qty_units, l.unit_price from ph.sale_lines l where l.item_id = 12251
  union all select 'r' || l.id, l.qty_units, null from ph.sale_return_lines l where l.item_id = 12251
  union all select 'b' || b.batch_id, b.qty_units, x.unit_cost from ph.stock_balances b join ph.batches x on x.id = b.batch_id where b.item_id = 12251
  union all select 'c' || c.sale_line_id, c.law_cost, null from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id where l.item_id = 12251;
grant select on pc_t to authenticated;
update ph.items set pack_parts = 2 where id = 12251;
select tst.eq((select count(*) > 0 from ph.stock_moves where item_id = 12251 and qty_units <> trunc(qty_units)), true, 'من 3 لـ 2: الشريط بقى بكسور');
select tst.eq((select count(*) from ph.item_parts_exact) > 0, true, 'والرقم من غير تقريب متشال');
update ph.items set pack_parts = 5 where id = 12251;
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name = 'الرصيد = دفتر الحركة'), null::text, 'والرصيد = دفتر الحركة في النص');
update ph.items set pack_parts = 3 where id = 12251;
select tst.eq((select string_agg(p.k || ': ' || p.q || ' ← ' || n.q || ' / ' || p.c || ' ← ' || n.c, '، ') from pc_t p join (
    select 'm' || m.id as k, m.qty_units as q, m.unit_cost as c from ph.stock_moves m where m.item_id = 12251
    union all select 's' || l.id, l.qty_units, l.unit_price from ph.sale_lines l where l.item_id = 12251
    union all select 'r' || l.id, l.qty_units, null from ph.sale_return_lines l where l.item_id = 12251
    union all select 'c' || c.sale_line_id, c.law_cost, null from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id where l.item_id = 12251) n on n.k = p.k
  where p.q is distinct from n.q or p.c is distinct from n.c), null::text, 'ورجع 3: كل كمية وسعر وتكلفة زي ما كانت');
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name = 'الرصيد = دفتر الحركة'), null::text, 'والرصيد = دفتر الحركة');
-- شريط وشريطين من علبة 3 اتباعوا، والعلبة بقت 2، ورجعوا بالكامل، ورجعت 3: المرتجع = المباع (كان 1.01)، والموجود زي ما كان
set role authenticated;
select ph.post_sale('{"client_uuid": "12250000-0000-0000-0000-000000000021", "lines": [{"item_id": 12253, "units": 1}], "payments": [{"method": "cash", "amount": 33.35}]}');
select set_config('tst.b3', (select sum(qty_units)::text from ph.stock_balances where item_id = 12253), false);
select set_config('tst.s3', string_agg(ph.post_sale(jsonb_build_object('client_uuid', '12250000-0000-0000-0000-00000000005' || g, 'lines', jsonb_build_array(jsonb_build_object('item_id', 12253, 'units', g)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', case g when 1 then 33.35 else 66.70 end)))) ->> 'sale_id', ','), false) from generate_series(1, 2) g;
reset role;
update ph.items set pack_parts = 2 where id = 12253;
set role authenticated;
select ph.post_sale_return(jsonb_build_object('client_uuid', gen_random_uuid(), 'sale_id', x.sale_id, 'lines', jsonb_build_array(jsonb_build_object('sale_line_id', x.id, 'qty_units', x.qty_units))))
from ph.sale_lines x where x.sale_id = any (string_to_array(current_setting('tst.s3'), ',')::bigint[]);
reset role;
update ph.items set pack_parts = 3 where id = 12253;
select tst.eq((select string_agg(concat_ws(' ', l.qty_units, r.qty_units, m.qty_units), ' / ' order by l.id) from ph.sale_lines l join ph.sale_return_lines r on r.sale_line_id = l.id
  join ph.stock_moves m on m.doc_type = 'sale_return' and m.doc_id = r.return_id where l.sale_id = any (string_to_array(current_setting('tst.s3'), ',')::bigint[])),
  '1.00 1.00 1.00 / 2.00 2.00 2.00', '3 ← 2 ← 3 ومرتجع في النص: رجع زي ما اتباع');
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12253), current_setting('tst.b3')::numeric, 'والموجود زي ما كان قبل البيعتين');
-- 3 تشغيلات في كل واحدة شريط (علبة كاملة): بتتغيّر وترجع (كانت بتقف: 2.01 «رصيد اجزاء»)
insert into ph.items (id, name_en, pack_parts, public_price) values (12255, 'DEMO THIRD BATCH TAB', 3, 100);
insert into ph.batches (item_id, expiry, unit_cost, source) select 12255, ph.business_day() + 100 * g, 10, 'opening' from generate_series(1, 3) g;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
  select 12255, b.id, (select id from ph.locations where is_default_sale order by id limit 1), 1, 10, 'opening', b.id from ph.batches b where b.item_id = 12255;
update ph.items set pack_parts = 2 where id = 12255;
select tst.eq((select string_agg(b.qty_units::text, ' ' order by b.qty_units) || ' = ' || sum(b.qty_units) from ph.stock_balances b where b.item_id = 12255), '0.66 0.67 0.67 = 2.00', 'علبة على 3 تشغيلات بقت 2: المجموع علبة');
update ph.items set pack_parts = 3 where id = 12255;
select tst.eq((select string_agg(b.qty_units::text, ' ') from ph.stock_balances b where b.item_id = 12255), '1.00 1.00 1.00', 'ورجعت');
-- شريط من علبة 300 في عرض أسعار: العلبة بقت 1 ورجعت 300 والشريط ماضاعش
insert into ph.items (id, name_en, pack_parts, public_price, track_stock) values (12256, 'DEMO THREE HUNDRED TAB', 300, 300, false);
set role authenticated;
select set_config('tst.q3', ph.save_quote('{"client_uuid": "12250000-0000-0000-0000-000000000024", "lines": [{"item_id": 12256, "units": 1}]}') ->> 'id', false);
reset role;
update ph.items set pack_parts = 1 where id = 12256;
update ph.items set pack_parts = 300 where id = 12256;
select tst.eq((select units from ph.quote_lines where quote_id = current_setting('tst.q3')::bigint), 1.00, '300 ← 1 ← 300: كمية العرض رجعت');
select tst.eq((select string_agg(h.check_name, '، ') from ph.health_check() h where not h.ok and h.check_name = 'الرصيد = دفتر الحركة'), null::text, 'والرصيد = دفتر الحركة بعد ده كله');
-- «تسليم» الحجز: المبلغ اللي بيتقال قبله = اللي بيتحصّل، بضريبة الصنف وعرضه والتقريب
insert into ph.vat_types (id, name, pct, active, on_purchases, on_sales) values (125, 'ضريبة حجز تجربة', 14, true, false, true);
insert into ph.items (id, name_en, pack_parts, public_price, track_stock, vat_id) values (12257, 'DEMO THIRD VAT CREAM', 1, 50, false, 125);
set role authenticated;
select set_config('tst.rv', ph.save_reservation('{"client_uuid": "12250000-0000-0000-0000-000000000025", "customer_name": "زبون الضريبة", "deposit": 20, "lines": [{"item_id": 12257, "packs": 1}, {"item_id": 12252, "units": 1}]}') ->> 'id', false);
select set_config('tst.rd', ph.reservation_get(current_setting('tst.rv')::bigint) ->> 'due', false);
select tst.eq(ph.deliver_reservation(jsonb_build_object('id', current_setting('tst.rv')::bigint, 'client_uuid', '12250000-0000-0000-0000-000000000026')) ->> 'total',
  current_setting('tst.rd'), 'تسليم الحجز بنفس المبلغ اللي اتقال');
select tst.eq(ph.reservation_get(current_setting('tst.rv')::bigint) ->> 'due', null::text, 'والحجز المتسلّم مالوش مبلغ جديد');
select tst.fails($$select ph.reservation_sale(1)$$, 'permission denied', 'ودالة الحساب من جوه بس');
select tst.fails($$select ph.parts_return_exact(1, 1, 1)$$, 'permission denied', 'ودالة المرتجع كذلك');
set role authenticated;
select tst.fails($$select * from ph.item_parts_exact$$, 'permission denied', 'الجدول المساعد مقفول');
select tst.fails($$select ph.parts_rescale('x', 'y', 1, 2, 3, 2)$$, 'permission denied', 'ودالته كمان');
reset role;
rollback;

-- «الرئيسية» في التصميم «عصري» (202612221300): أعداد بس، وكل كارت بصلاحياته
begin;
insert into ph.items (id, name_en, pack_parts, public_price, track_stock) values (12221, 'DEMO HOME TAB', 1, 10, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.hc', ph.home_counts()::text, false);
select ph.post_sale('{"client_uuid": "12221300-0000-0000-0000-000000000001", "lines": [{"item_id": 12221, "packs": 1}], "payments": [{"method": "cash", "amount": 10}]}');
select tst.eq((ph.home_counts() ->> 'sales')::integer, (current_setting('tst.hc')::jsonb ->> 'sales')::integer + 1, 'فاتورة جديدة = فواتير النهارده زادت واحدة');
select tst.eq((ph.home_counts() ->> 'last_at')::timestamptz, (select max(at) from ph.sales where client_uuid = '12221300-0000-0000-0000-000000000001'), 'وآخر فاتورة هي دي');
select tst.eq((ph.home_counts() ->> 'expiring')::bigint, (select count(distinct item_id) from ph.v_expiring where level in ('expired', 'red')), 'صلاحيتها قربت: عدد الأصناف');
select tst.eq((ph.home_counts() ->> 'deliveries')::integer, jsonb_array_length(ph.delivery_list()), 'طلبات التوصيل = «مبيعات توصيل لم تسلم»');
select tst.eq(ph.home_shortages(), jsonb_array_length(ph.shortages('{"list": "all"}') -> 'rows'), 'أصناف ناقصة = سطور تقرير النواقص');
select tst.eq((select string_agg(k, ' ' order by k) from jsonb_object_keys(ph.home_counts()) k), 'day deliveries expiring last_at sales', 'أعداد بس: مفيش أي مبلغ');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.home_counts() ->> 'expiring', null::text, 'الكاشير: من غير كارت الصلاحية');
select tst.eq(ph.home_shortages(), null::integer, 'ولا كارت النواقص');
reset role;
update ph.staff set menus = array['items'] where user_id = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;
select tst.eq(concat_ws(' ', ph.home_counts() ->> 'sales', ph.home_counts() ->> 'last_at', ph.home_counts() ->> 'deliveries'), '', 'واللي قوايمه من غير البيع: ولا كارت');
reset role;
rollback;

-- من تجربة كل الشاشات بالكيبورد (202612232200 و202612232300): الشيك الملغي بيرجّع فواتيره للتصفية، ربح العميل بعد خصم الفاتورة، المدين المحذوف،
-- واللي طلع خلاص من فاتورة مشتريات قبل حذفها أو تقليلها
begin;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد راجع تجربة', 'warehouse', '99232');
insert into ph.customers (name, phone, credit_limit, is_credit) values ('عميل راجع تجربة', '201000099232', 0, true);
insert into ph.items (id, name_en, pack_parts, public_price) values (12232, 'DEMO BOUNCE TAB', 1, 100);
insert into ph.cash_accounts (branch_id, name, kind, tab) values (1, 'بنك راجع تجربة', 'bank', 'bank');
insert into ph.cheque_banks (name) values ('بنك عميل راجع');
select set_config('tst.rs', (select id from ph.suppliers where legacy_id = '99232')::text, false), set_config('tst.rc', (select id from ph.customers where name = 'عميل راجع تجربة')::text, false),
  set_config('tst.rb', (select id from ph.cash_accounts where name = 'بنك راجع تجربة')::text, false), set_config('tst.rk', (select id from ph.cheque_banks where name = 'بنك عميل راجع')::text, false);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.rp', (ph.save_purchase(jsonb_build_object('client_uuid', '12232200-0000-0000-0000-000000000001', 'supplier_id', current_setting('tst.rs')::int,
  'supplier_doc_no', 'R-1', 'net_total', 300, 'lines', jsonb_build_array(jsonb_build_object('item_id', 12232, 'packs', 5, 'disc', 40, 'expiry', to_char(current_date + 700, 'YYYY-MM-28'))))) ->> 'purchase_id'), false);
select tst.eq(ph.purchase_gone(current_setting('tst.rp')::bigint), '[]'::jsonb, 'لسه ماطلعش حاجة من الفاتورة');
select set_config('tst.rt', ph.post_sale(jsonb_build_object('client_uuid', '12232200-0000-0000-0000-000000000002', 'customer_id', current_setting('tst.rc')::bigint, 'discount', 20,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12232, 'packs', 2)), 'payments', '[]'::jsonb))::text, false);
select tst.eq((current_setting('tst.rt')::jsonb ->> 'on_credit')::numeric, 180::numeric, 'بيعة آجلة 200 بخصم 20 = 180');
select tst.eq((select concat_ws(' ', x ->> 'item_id', x ->> 'came', x ->> 'gone') from jsonb_array_elements(ph.purchase_gone(current_setting('tst.rp')::bigint)) x), '12232 5 2', 'دخل 5 وطلع 2');
select tst.eq((select concat_ws(' ', x ->> 'total', x ->> 'discount', x ->> 'cost', x ->> 'profit')
  from jsonb_array_elements(ph.customer_lines(jsonb_build_object('customer_id', current_setting('tst.rc')::bigint, 'unsettled', true)) -> 'rows') x), '200.00 20.00 120.00 60.00',
  'ربح العميل = 200 - خصم الفاتورة 20 - التكلفة 120');
-- شيك العميل: بيقفل الفاتورة، ولما يترفض ترجع
select ph.collect_customer(jsonb_build_object('customer_id', current_setting('tst.rc')::bigint, 'amount', 180, 'account_id', current_setting('tst.rb')::int, 'client_uuid', '12232200-0000-0000-0000-000000000003',
  'settle', jsonb_build_array(jsonb_build_object('doc_type', 'sale', 'doc_id', (select id from ph.sales where client_uuid = '12232200-0000-0000-0000-000000000002'))),
  'cheque', jsonb_build_object('no', '232', 'due', ph.business_day() + 5, 'bank_id', current_setting('tst.rk')::int)));
select tst.eq(jsonb_array_length(ph.customer_unsettled(current_setting('tst.rc')::bigint) -> 'rows'), 0, 'الشيك قفل فاتورة العميل');
select ph.cheque_cancel((select id from ph.cheques where cheque_no = '232' and direction = 'in'));
select tst.eq((select concat_ws(' ', jsonb_array_length(u -> 'rows'), u ->> 'balance') from (select ph.customer_unsettled(current_setting('tst.rc')::bigint) as u) x), '1 180.00', 'واترفض: الفاتورة والمديونية رجعوا مع بعض');
-- شيك المورد، وفاتورة تانية متسددة نقدي مابتتلمسش
select ph.save_purchase(jsonb_build_object('client_uuid', '12232200-0000-0000-0000-000000000004', 'supplier_id', current_setting('tst.rs')::int,
  'supplier_doc_no', 'R-2', 'net_total', 60, 'lines', jsonb_build_array(jsonb_build_object('item_id', 12232, 'packs', 1, 'disc', 40, 'expiry', to_char(current_date + 700, 'YYYY-MM-28')))));
select ph.pay_supplier(jsonb_build_object('supplier_id', current_setting('tst.rs')::int, 'amount', 300, 'account_id', current_setting('tst.rb')::int, 'client_uuid', '12232200-0000-0000-0000-000000000005',
  'settle', jsonb_build_array(jsonb_build_object('doc_type', 'purchase', 'doc_id', current_setting('tst.rp')::bigint)), 'cheque', jsonb_build_object('no', '233', 'due', ph.business_day() + 5)));
select tst.eq((select string_agg(x ->> 'no', ' ') from jsonb_array_elements(ph.supplier_unsettled(current_setting('tst.rs')::int) -> 'rows') x), 'R-2', 'الشيك قفل R-1');
select ph.cheque_cancel((select id from ph.cheques where cheque_no = '233' and direction = 'out'));
select tst.eq((select string_agg(x ->> 'no', ' ' order by x ->> 'no') from jsonb_array_elements(ph.supplier_unsettled(current_setting('tst.rs')::int) -> 'rows') x), 'R-1 R-2', 'واترفض: R-1 رجعت للتصفية');
-- المدين المحذوف
select ph.card_set_active('customer', current_setting('tst.rc')::bigint, false);
select tst.eq((select concat_ws(' ', x ->> 'balance', x ->> 'off') from jsonb_array_elements(ph.debtors_report() -> 'rows') x where (x ->> 'id')::bigint = current_setting('tst.rc')::bigint),
  '180.00 true', 'اتحذف وعليه فلوس: لسه في «كل المدينين»');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.purchase_gone(1)$$, 'مش مسموح', 'الكاشير مايشوفش اللي طلع من فاتورة المشتريات');
-- «تغيير كود هذا الصنف» لصنف عليه فواتير مشتريات (202612232330): العمود المحسوب مايوقفش التغيير، وباقي السطر لسه مقفول
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.change_item_code(12232, 12239) ->> 'new')::bigint, 12239::bigint, 'كود صنف عليه فاتورتين مشتريات اتغيّر');
reset role;
select tst.eq((select concat_ws(' ', count(*), bool_and(real_discount between 0.39 and 0.41)) from ph.purchase_invoice_lines where item_id = 12239), '2 t', 'وسطور المشتريات بالكود الجديد والخصم زي ما هو');
select tst.fails($$update ph.purchase_invoice_lines set packs = packs + 1 where item_id = 12239$$, 'مابتتعدلش', 'والسطر المرحّل لسه مقفول');
rollback;

-- الحسابات بالقرش (202612240100): محاسب مستقل عمل عمليات عشوائية وقارن كل رقم؛ دي الحالات اللي طلعت فرق
begin;
insert into ph.suppliers (name, kind, legacy_id) values ('مورد حساب تجربة', 'warehouse', '99240');
insert into ph.customers (name, is_credit, is_wholesale, pricing_type, pay_method, extra_discount, extra_charge, tax_enabled, fixed_fee)
  values ('عميل جملة حساب', true, true, 1, 'credit', 5, 2, true, 3), ('عميل حساب تجربة', true, false, 1, 'credit', 0, 0, false, 0);
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select set_config('tst.bv', ph.save_vat_type('{"name": "ضريبة حساب تجربة", "pct": 14, "on_sales": true, "on_purchases": true}') ->> 'id', false);
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, vat_id) values (12401, 'DEMO BOOKS A', 3, 10, null), (12402, 'DEMO BOOKS B', 1, 33.33, current_setting('tst.bv')::int),
  (12403, 'DEMO BOOKS C', 1, 100, null), (12404, 'DEMO BOOKS MADE', 1, 200, null);
select set_config('tst.bs', (select id from ph.suppliers where legacy_id = '99240')::text, false), set_config('tst.bw', (select id from ph.customers where name = 'عميل جملة حساب')::text, false),
  set_config('tst.bc', (select id from ph.customers where name = 'عميل حساب تجربة')::text, false);
-- أرقام التقارير قبل وبعد (القاعدة فيها عمليات الاختبارات اللي فوق)
create function tst.books(out pnl numeric, out profit numeric, out disc numeric, out sales jsonb) language sql as $$
  select (ph.report_pnl(d.p) #>> '{sales,total,net}')::numeric, (select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit(d.p || '{"by":"ticket"}') -> 'rows') x),
    (ph.report_profit(d.p || '{"by":"ticket"}') ->> 'discount')::numeric,
    (select jsonb_build_object('goods', sum((x ->> 'total')::numeric - (x ->> 'discount')::numeric), 'fee', sum((x ->> 'fee')::numeric), 'paid', sum((x ->> 'paid')::numeric), 'rest', sum((x ->> 'remaining')::numeric),
              'off', sum((x ->> 'total')::numeric - (x ->> 'discount')::numeric + (x ->> 'vat')::numeric + (x ->> 'fee')::numeric - (x ->> 'paid')::numeric - (x ->> 'remaining')::numeric))
     from jsonb_array_elements(ph.report_sales(d.p || '{"by":"ticket"}') -> 'rows') x)
  from (select jsonb_build_object('from', current_date - 1, 'to', current_date + 1) as p) d $$;
grant execute on function tst.books() to authenticated;
create function tst.buy(n text, item bigint, packs int, disc numeric) returns bigint language sql as $$
  select (ph.save_purchase(jsonb_build_object('client_uuid', gen_random_uuid(), 'supplier_id', current_setting('tst.bs')::int, 'supplier_doc_no', n, 'net_total', round(i.public_price * packs * (100 - disc) / 100, 2),
    'lines', jsonb_build_array(jsonb_build_object('item_id', item, 'packs', packs, 'disc', disc, 'expiry', to_char(current_date + 700, 'YYYY-MM-28'))))) ->> 'purchase_id')::bigint from ph.items i where i.id = item $$;
grant execute on function tst.buy(text, bigint, int, numeric) to authenticated;
create function tst.back(sale bigint, lines jsonb, ref text default 'cash') returns numeric language sql as $$
  select (ph.post_sale_return(jsonb_build_object('client_uuid', gen_random_uuid(), 'sale_id', sale, 'refund', ref, 'lines', lines)) ->> 'total')::numeric $$;
grant execute on function tst.back(bigint, jsonb, text) to authenticated;
create function tst.ln(sale bigint, item bigint, k int default 0) returns bigint language sql as $$ select id from ph.sale_lines where sale_id = sale and item_id = item order by id offset k limit 1 $$;
grant execute on function tst.ln(bigint, bigint, int) to authenticated;
set role authenticated;
select tst.buy('BK-A', 12401, 20, 40), tst.buy('BK-B', 12402, 2, 40), tst.buy('BK-C', 12403, 5, 40);

-- 1) مرتجع على 3 مرات: 3.33 + 3.34 + 3.33 = 10.00 (كان 9.99)
select set_config('tst.b1', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'lines', '[{"item_id": 12401, "packs": 1}]'::jsonb, 'payments', '[{"method": "cash", "amount": 10}]'::jsonb)) ->> 'sale_id', false);
select tst.eq(array_agg(v), array[3.33, 3.34, 3.33], 'العلبة رجعت شريط شريط: المجموع = اللي اتدفع') from (
  select tst.back(current_setting('tst.b1')::bigint, jsonb_build_array(jsonb_build_object('sale_line_id', tst.ln(current_setting('tst.b1')::bigint, 12401), 'qty_units', 1))) as v from generate_series(1, 3)) x;
-- ومع خصم وضريبة وكام سطر: رجوع الفاتورة كلها على مرتين = اللي اتدفع بالظبط
select set_config('tst.b2', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'discount', 7.77, 'lines', '[{"item_id": 12401, "packs": 2, "units": 1}, {"item_id": 12402, "packs": 1, "vat": 14}, {"item_id": 12403, "packs": 1}]'::jsonb,
  'payments', '[{"method": "cash", "amount": 153.58}]'::jsonb))::text, false);
select tst.eq((current_setting('tst.b2')::jsonb ->> 'total')::numeric, 153.58, '23.35 + 33.33 + 100 - 7.77 + ضريبة 4.67');
select tst.eq((select (d ->> 'back_total')::numeric from ph.sale_doc((current_setting('tst.b2')::jsonb ->> 'sale_id')::bigint) d), 148.91, 'شاشة المرتجع: البضاعة اللي ترجع = 156.68 - 7.77');
select tst.eq(tst.back(b, jsonb_build_array(jsonb_build_object('sale_line_id', tst.ln(b, 12401), 'qty_units', 5), jsonb_build_object('sale_line_id', tst.ln(b, 12402), 'qty_units', 1)))
            + tst.back(b, jsonb_build_array(jsonb_build_object('sale_line_id', tst.ln(b, 12401), 'qty_units', 2), jsonb_build_object('sale_line_id', tst.ln(b, 12403), 'qty_units', 1))), 153.58, 'المرتجعين = المدفوع')
from (select (current_setting('tst.b2')::jsonb ->> 'sale_id')::bigint as b) q;
select tst.eq((select sum(vat) from ph.sale_returns where sale_id = (current_setting('tst.b2')::jsonb ->> 'sale_id')::bigint), 4.67, 'والضريبة رجعت كلها');

-- 2) سطر اتوزع على تشغيلتين: نسبة الضريبة باينة على الاتنين في شاشة المرتجع زي ما الدفتر بيحسبها
select tst.buy('BK-B2', 12402, 2, 40);
select set_config('tst.b3', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'lines', '[{"item_id": 12402, "packs": 3, "vat": 14}]'::jsonb, 'payments', '[{"method": "cash", "amount": 113.99}]'::jsonb)) ->> 'sale_id', false);
select tst.eq((select concat_ws(' ', count(*) > 1, min((l ->> 'vat_pct')::numeric)::int) from jsonb_array_elements(ph.sale_doc(current_setting('tst.b3')::bigint) -> 'lines') l), 't 14', 'التشغيلتين عليهم 14%');

-- 3) الارباح والخسائر: بيعة بضريبة رجعت كلها = صفر (كان بيطرح الضريبة من غير ما يكون جمعها)
create temp table bk0 as select * from tst.books();
select set_config('tst.b4', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'lines', '[{"item_id": 12402, "packs": 1, "vat": 14}]'::jsonb, 'payments', '[{"method": "cash", "amount": 38.00}]'::jsonb)) ->> 'sale_id', false);
select tst.back(current_setting('tst.b4')::bigint, jsonb_build_array(jsonb_build_object('sale_line_id', tst.ln(current_setting('tst.b4')::bigint, 12402), 'qty_units', 1)));
select tst.eq((select array[a.pnl - b.pnl, a.profit - b.profit] from tst.books() a, bk0 b), array[0.00, 0.00], 'صافي المبيعات والربح زي ما كانوا');

-- 4) الجملة: الإضافة وضريبة المبيعات مش بضاعة، في البيع وفي المرتجع. 200 - 5% = 190، + 2% = 3.80، + 14% = 27.13، + 3
drop table bk0; create temp table bk0 as select * from tst.books();
select set_config('tst.b5', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bw')::bigint, 'lines', '[{"item_id": 12403, "packs": 2, "disc": 0}]'::jsonb,
  'wholesale', '{"pay_method": "credit", "total": 223.93}'::jsonb)) ->> 'sale_id', false);
select tst.eq((select array[a.pnl - b.pnl, (a.sales ->> 'goods')::numeric - (b.sales ->> 'goods')::numeric, (a.sales ->> 'fee')::numeric - (b.sales ->> 'fee')::numeric, (a.sales ->> 'off')::numeric] from tst.books() a, bk0 b),
  array[190.00, 190.00, 33.93, 0.00], 'فاتورة الجملة: بضاعة 190 وإضافات 33.93، والسطر بيجمع');
select tst.eq(tst.back(current_setting('tst.b5')::bigint, jsonb_build_array(jsonb_build_object('sale_line_id', tst.ln(current_setting('tst.b5')::bigint, 12403), 'qty_units', 1)), 'credit'), 110.47, 'نصها رجع');
select tst.eq((select array[a.pnl - b.pnl, a.profit - b.profit, (a.sales ->> 'goods')::numeric - (b.sales ->> 'goods')::numeric, (a.sales ->> 'off')::numeric] from tst.books() a, bk0 b),
  array[95.00, 35.00, 95.00, 0.00], 'المرتجع بينزّل البضاعة بس: صافي 95، ربح 95 - 60');
-- وتعديل فاتورة جملة كاش: الفلوس اللي رجعت بتتطرح من «المدفوع»
drop table bk0; create temp table bk0 as select * from tst.books();
select set_config('tst.b6', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bw')::bigint, 'lines', '[{"item_id": 12403, "packs": 1, "disc": 0}]'::jsonb,
  'wholesale', '{"pay_method": "cash", "total": 113.47}'::jsonb)) ->> 'sale_id', false);
select ph.wholesale_edit(jsonb_build_object('sale_id', current_setting('tst.b6')::bigint, 'client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bw')::bigint,
  'lines', '[{"item_id": 12403, "packs": 1, "disc": 10}]'::jsonb, 'wholesale', '{"pay_method": "credit", "total": 102.42}'::jsonb));
select tst.eq((select array[(a.sales ->> 'paid')::numeric - (b.sales ->> 'paid')::numeric, (a.sales ->> 'rest')::numeric - (b.sales ->> 'rest')::numeric, a.pnl - b.pnl] from tst.books() a, bk0 b),
  array[0.00, 102.42, 85.50], 'كاش اتعدّلت لآجل: المدفوع صفر والباقى 102.42 والبضاعة 85.50');

-- 5) مرتجع من غير فاتورة وعليه خصم: الخصم محسوب في الربح. وكشف «اصناف العميل» زيه
drop table bk0; create temp table bk0 as select * from tst.books();
select ph.post_sale_return(jsonb_build_object('client_uuid', gen_random_uuid(), 'refund', 'credit', 'customer_id', current_setting('tst.bc')::bigint, 'discount', 10,
  'lines', jsonb_build_array(jsonb_build_object('item_id', 12403, 'packs', 1, 'expiry', to_char(current_date + 700, 'YYYY-MM')))));
select tst.eq((select array[a.pnl - b.pnl, a.profit - b.profit, a.disc - b.disc] from tst.books() a, bk0 b), array[-90.00, -30.00, -10.00], 'رجع 90 مش 100: الربح نزل 30');
select tst.eq((select concat_ws(' ', x ->> 'total', x ->> 'discount', x ->> 'profit') from jsonb_array_elements(ph.customer_lines(jsonb_build_object('customer_id', current_setting('tst.bc')::bigint, 'from', current_date - 1, 'to', current_date + 1)) -> 'rows') x),
  '-100.00 -10.00 -30.00', 'و«اصناف العميل» بنفس الرقم');
-- نصيب كل سطر من خصم الفاتورة: مجموعهم = الخصم بالقرش
select ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bc')::bigint, 'discount', 0.10, 'payments', '[]'::jsonb,
  'lines', '[{"item_id": 12401, "packs": 1}, {"item_id": 12401, "packs": 1}, {"item_id": 12401, "packs": 1}]'::jsonb));
select tst.eq((select sum((x ->> 'discount')::numeric) from jsonb_array_elements(ph.customer_lines(jsonb_build_object('customer_id', current_setting('tst.bc')::bigint, 'from', current_date - 1, 'to', current_date + 1)) -> 'rows') x where x ->> 'kind' = 'مبيعات'),
  0.10, 'خصم 0.10 على 3 سطور = 0.10');

-- 6) تعديل فاتورة مشتريات قديمة مايخليهاش «آخر شرا» قدام اللي اتسجلت بعدها في نفس اليوم
select set_config('tst.b7', tst.buy('BK-C1', 12403, 1, 20)::text, false), set_config('tst.b8', tst.buy('BK-C2', 12403, 1, 50)::text, false);
select tst.eq(ph.law_unit_cost(12403, ph.business_day()), 50.0000, 'آخر شرا = 50');
select ph.edit_purchase(jsonb_build_object('client_uuid', gen_random_uuid(), 'purchase_id', v.id, 'supplier_id', v.supplier_id, 'supplier_doc_no', v.supplier_doc_no, 'invoice_date', v.invoice_date, 'net_total', 70,
  'lines', jsonb_build_array(jsonb_build_object('line_id', l.id, 'item_id', 12403, 'packs', 1, 'disc', 30, 'expiry', l.expiry)))) from ph.purchase_invoices v join ph.purchase_invoice_lines l on l.invoice_id = v.id where v.id = current_setting('tst.b7')::bigint;
select tst.eq(ph.law_unit_cost(12403, ph.business_day()), 50.0000, 'عدّلنا الأقدم لـ70: آخر شرا لسه 50');

-- 7) وأمر التشغيل نفس القاعدة
select ph.item_recipe_set('{"item_id": 12404, "manufactured": true, "lines": [{"item_id": 12401, "qty_units": "3"}]}');
select set_config('tst.b9', ph.save_manufacture('{"no": "BK-M1", "lines": [{"item_id": 12404, "packs": 1}]}') ->> 'id', false);
reset role;
update ph.item_recipes set qty_units = 6 where master_item_id = 12404;
set role authenticated;
select ph.save_manufacture('{"no": "BK-M2", "lines": [{"item_id": 12404, "packs": 1}]}');
select tst.eq(ph.law_unit_cost(12404, ph.business_day()), 12.0000, 'آخر تشغيل = 6 وحدات × 2');
reset role;
update ph.item_recipes set qty_units = 3 where master_item_id = 12404;
set role authenticated;
select ph.save_manufacture(jsonb_build_object('id', current_setting('tst.b9')::bigint, 'no', 'BK-M1', 'lines', '[{"item_id": 12404, "packs": 2}]'::jsonb));
select tst.eq(ph.law_unit_cost(12404, ph.business_day()), 12.0000, 'عدّلنا الأمر الأول: آخر تكلفة لسه 12');
reset role;
-- 8) سعر الشريط زي فارما فلاي (202612240200): قيمة الكمية بتترفع لفوق لأقرب 5 قروش، ونص القرش بيتشال، والعلب بس بسعرها بالظبط
select tst.eq(array[ph.line_value(200, 3, 0, 1), ph.line_value(200, 3, 1, 1), ph.line_value(40, 3, 0, 2), ph.line_value(35, 8, 0, 5), ph.line_value(50, 3, 0, 1)],
  array[66.70, 266.70, 26.70, 21.90, 16.70], 'الشريط بيترفع لفوق: 66.67 ← 66.70');
select tst.eq(array[ph.line_value(3.05, 10, 0, 1), ph.line_value(30, 3, 0, 1), ph.line_value(22.99, 3, 2, 0), ph.line_value(4.5, 1, 1, 1), ph.line_value(0, 3, 0, 2)],
  array[0.30, 10.00, 45.98, 9.00, 0.00], 'ونص القرش بيتشال، والعلب بسعرها، والمجاني صفر');
reset role;
insert into ph.items (id, name_en, pack_parts, public_price) values (12451, 'DEMO STRIP', 3, 200);
set role authenticated;
select tst.buy('BK-S', 12451, 1, 20);
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'lines', '[{"item_id": 12451, "units": 1}]'::jsonb, 'payments', '[{"method": "cash", "amount": 66.70}]'::jsonb)) ->> 'total')::numeric, 66.70, 'البيعة بشريط = 66.70');
reset role;
select tst.eq(array[ph.line_pack_price(66.70, 3, 1, 200, null), ph.line_pack_price(66.70, 3, 5, 200, null), ph.line_pack_price(60.03, 3, 1, 200, 10), ph.line_pack_price(66.70, 3, 1, 250, null), ph.line_pack_price(66.70, 3, 1, null, null), ph.line_pack_price(20, 1, 2, 25, null)],
  array[200, 200.10, 180, 200.10, 200.10, 20], 'سعر العلبة على سطر الشريط: 200 مش 200.10، ولو السعر اتغيّر من يومها يبقى اللي متسجل');
set role authenticated;
select tst.eq((select l ->> 'pack_price' from jsonb_array_elements(ph.sale_doc((select max(s.id) from ph.sales s)) -> 'lines') l)::numeric, 200.0, 'وشباك المرتجع بيعرض سعر العلبة 200');
select tst.eq((select l ->> 'pack_price' from jsonb_array_elements(ph.sale_follow_detail('sale', (select max(s.id) from ph.sales s)) -> 'lines') l)::numeric, 200.0, 'ومتابعة المبيعات كمان');
select tst.eq((ph.save_unposted_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_name', 'عميل تجربة', 'doc_at', now(), 'lines', '[{"item_id": 12451, "units": 1, "price": 200}]'::jsonb)) ->> 'net')::numeric, 66.70, 'و«غير مرصدة» بنفس الرقم');
-- 9) كسور المرتجع على سطر له تمن: السطر المجاني (خصم 100%) في الآخر كان بيضيّعها، وتعديل فاتورة جملة فيها سطر مجاني كان بيقف
insert into ph.items (id, name_en, pack_parts, public_price) values (12461, 'DEMO RET A', 1, 10), (12462, 'DEMO RET B', 1, 10), (12463, 'DEMO RET C', 1, 10), (12464, 'DEMO RET FREE', 1, 10), (12465, 'DEMO RET ODD', 1, 38.02);
insert into ph.items (id, name_en, pack_parts, pass_through, track_stock) values (12466, 'DEMO MISC', 1, true, false);
set role authenticated;
select tst.buy('BK-R' || g, g, 9, 20) from generate_series(12461, 12465) g;
select set_config('tst.r1', ph.post_sale('{"client_uuid": "99240000-0000-0000-0000-000000000901", "discount": 0.01, "payments": [{"method": "cash", "amount": 29.99}],
  "lines": [{"item_id": 12461, "packs": 1}, {"item_id": 12462, "packs": 1}, {"item_id": 12463, "packs": 1}, {"item_id": 12464, "packs": 1, "disc": 100}]}') ->> 'sale_id', false);
select tst.eq(tst.back(l.sale_id, jsonb_agg(jsonb_build_object('sale_line_id', l.id, 'qty_units', l.qty_units) order by l.id)), 29.99, 'السطر المجاني في الآخر: رجع اللي اتدفع بالقرش')
  from ph.sale_lines l where l.sale_id = current_setting('tst.r1')::bigint group by l.sale_id;
select set_config('tst.r2', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bw')::bigint, 'wholesale', '{"pay_method": "credit"}'::jsonb,
  'lines', '[{"item_id": 12461, "packs": 2}, {"item_id": 12462, "packs": 2}, {"item_id": 12463, "packs": 2}, {"item_id": 12464, "packs": 1, "disc": 100}]'::jsonb)) ->> 'sale_id', false);
select tst.eq((ph.wholesale_edit(jsonb_build_object('client_uuid', gen_random_uuid(), 'sale_id', current_setting('tst.r2')::bigint, 'customer_id', current_setting('tst.bw')::bigint, 'wholesale', '{"pay_method": "cash"}'::jsonb,
  'lines', '[{"item_id": 12461, "packs": 1}]'::jsonb)) ->> 'sale_id') is not null, true, 'تعديل جملة آخرها سطر مجاني بيتحفظ');
select tst.eq((select r.total from ph.sale_returns r where r.sale_id = current_setting('tst.r2')::bigint), (select s.total from ph.sales s where s.id = current_setting('tst.r2')::bigint), 'والقديمة رجعت بإجماليها بالظبط');
select set_config('tst.r3', ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'customer_id', current_setting('tst.bw')::bigint, 'wholesale', '{"pay_method": "credit"}'::jsonb,
  'lines', '[{"item_id": 12461, "packs": 1, "disc": 100}, {"item_id": 12462, "packs": 1, "disc": 100}]'::jsonb)) ->> 'sale_id', false);
select tst.eq((ph.wholesale_edit(jsonb_build_object('client_uuid', gen_random_uuid(), 'sale_id', current_setting('tst.r3')::bigint, 'customer_id', current_setting('tst.bw')::bigint, 'wholesale', '{"pay_method": "cash"}'::jsonb,
  'lines', '[{"item_id": 12461, "packs": 1}]'::jsonb)) ->> 'sale_id') is not null, true, 'وجملة كلها مجانية بتتعدّل');
select tst.eq((select sum(rl.value - rl.fee) from ph.sale_return_lines rl join ph.sale_returns r on r.id = rl.return_id where r.sale_id = current_setting('tst.r3')::bigint), 0.00, 'وبضاعتها صفر');
-- «تقريب اجمالى الفاتورة»: القروش اللي اترفعت على العميل بترجعله لما الفاتورة ترجع كلها، و«الزيادة» اللي اتكتبت بالإيد لأ
reset role;
update ph.settings set total_round = 0.05;
set role authenticated;
select set_config('tst.r4', ph.post_sale('{"client_uuid": "99240000-0000-0000-0000-000000000904", "discount": -0.03, "payments": [{"method": "cash", "amount": 38.05}], "lines": [{"item_id": 12465, "packs": 1}]}') ->> 'sale_id', false);
select tst.eq((ph.sale_doc(current_setting('tst.r4')::bigint) ->> 'back_up')::numeric, 0.03, 'شاشة المرتجع شايفة قروش التقريب');
select tst.eq(tst.back(l.sale_id, jsonb_agg(jsonb_build_object('sale_line_id', l.id, 'qty_units', l.qty_units))), 38.05, 'دفع 38.05 بالتقريب: رجعله 38.05') from ph.sale_lines l where l.sale_id = current_setting('tst.r4')::bigint group by l.sale_id;
select set_config('tst.r5', ph.post_sale('{"client_uuid": "99240000-0000-0000-0000-000000000905", "discount": -5, "payments": [{"method": "cash", "amount": 15}], "lines": [{"item_id": 12461, "packs": 1}]}') ->> 'sale_id', false);
select tst.eq(tst.back(l.sale_id, jsonb_agg(jsonb_build_object('sale_line_id', l.id, 'qty_units', l.qty_units))), 10.00, 'و«الزيادة» اللي اتكتبت (5 جنيه) مابترجعش') from ph.sale_lines l where l.sale_id = current_setting('tst.r5')::bigint group by l.sale_id;
-- «أصناف متنوعة» بخصم على الفاتورة: لما ترجع كلها الربح بيرجع صفر
drop table if exists bk9;
create temp table bk9 as select * from tst.books();
select set_config('tst.r6', ph.post_sale('{"client_uuid": "99240000-0000-0000-0000-000000000906", "discount": 10, "payments": [{"method": "cash", "amount": 90}], "lines": [{"item_id": 12466, "packs": 1, "price": 100}]}') ->> 'sale_id', false);
select tst.back(l.sale_id, jsonb_agg(jsonb_build_object('sale_line_id', l.id, 'qty_units', l.qty_units))) from ph.sale_lines l where l.sale_id = current_setting('tst.r6')::bigint group by l.sale_id;
select tst.eq((select a.profit - b.profit from tst.books() a, bk9 b), 0.00, '«أصناف متنوعة» اتباعت بخصم ورجعت: الربح صفر');
-- 10) فاتورة مشتريات كلها هدايا: البضاعة بتدخل من غير حركة على المورد
select set_config('tst.r7', tst.buy('BK-FREE', 12464, 3, 100)::text, false);
select tst.eq((select concat_ws(' ', v.status, v.total, (select count(*) from ph.party_ledger g where g.doc_type = 'purchase' and g.doc_id = v.id), (select sum(m.qty_units) from ph.stock_moves m where m.doc_type = 'purchase' and m.doc_id = v.id))
  from ph.purchase_invoices v where v.id = current_setting('tst.r7')::bigint), 'posted 0.00 0 3.00', 'فاتورة هدايا اتحفظت والبضاعة دخلت');
-- 11) 3 شرايط من علبة 3 = علبة كاملة بسعرها
reset role;
select tst.eq(array[ph.line_value(33.33, 3, 0, 3), ph.line_value(33.33, 3, 1, 3), ph.line_value(33.33, 3, 0, 4)], array[33.33, 66.66, 44.45], 'الوحدات اللي كمّلت علبة بسعر العلبة');
-- 12) قيمة المخزون بآخر الفواتير ونص القرش: 33 وحدة بـ99.50 ووحدة بـ1.005 = 100.505 ← 100.51 (99.50 ÷ 33 بتتقطع، وكانت بتطلع 100.50)
insert into ph.items (id, name_en, pack_parts, public_price) values (12467, 'DEMO VALUE', 3, 30.15);
set role authenticated;
select tst.buy('BK-V1', 12467, 12, 90);
select tst.buy('BK-V2', 12467, 11, 70);
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', gen_random_uuid(), 'lines', '[{"item_id": 12467, "packs": 11, "units": 2}]'::jsonb, 'payments', '[{"method": "cash", "amount": 351.75}]'::jsonb)) ->> 'total')::numeric, 351.75, '11 علبة وشريطين');
select tst.eq((select (x ->> 'cost')::numeric from jsonb_array_elements(ph.report_stock('invoices', (select min(l.id) from ph.locations l)::smallint) -> 'rows') x where x ->> 'code' = '12467'), 100.51, 'قيمة المخزون بآخر الفواتير بالقرش');
reset role;
drop function tst.books(), tst.buy(text, bigint, int, numeric), tst.back(bigint, jsonb, text), tst.ln(bigint, bigint, int);
rollback;
-- كارت فارما فلاي شايل ليه رصيد واتنقل بالغلط «مالوش رصيد» (202612242000): الملف بيرجّعه، واللي مالوش رصيد فعلًا بيفضل زي ما هو
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price) values (12481, 'DEMO OWN CONTENT', 1, 5), (12482, 'DEMO BY PIECE', 1, 5), (12483, 'DEMO SERVICE', 1, 5), (12484, 'DEMO EMPTY', 1, 5);
insert into ph.batches (item_id, public_price, source) select i, 5, 'opening' from unnest(array[12481, 12482]) i;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, doc_type, doc_id)
select b.item_id, b.id, (select min(id) from ph.locations), q.v, q.d, 0 from ph.batches b, (values (9, 'adjust'), (-2, 'sale')) q(v, d) where b.item_id in (12481, 12482);
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12482, 12481, 1);
update ph.items set track_stock = false where id between 12481 and 12484;
\ir ../db/migrations/202612242000_agza_stock_flag.sql
select tst.eq((select string_agg(track_stock::text, ' ' order by id) from ph.items where id between 12481 and 12484), 'true false false false',
              'اللي ليه رصيد وبيع رجعله رصيده، وكارت «بالقرص» والخدمة والفاضي زي ما هم');
rollback;
-- كارت «بالقرص» متقسّم وحدات (202612242300): الكمية في فارما فلاي لعلبة كاملة منه، فبتتقسم على وحداته؛ واللي اتعدّل في أجزا أو كارته من غير تقسيم زي ما هو
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price) values (12491, 'DEMO BOX', 30, 90), (12492, 'DEMO SPLIT CARD', 10, 5), (12493, 'DEMO ONE CARD', 1, 5), (12494, 'DEMO EDITED CARD', 10, 5);
insert into stage.item_contents (master_code, item_code, qty_units) values (12492, 12491, 1), (12493, 12491, 1), (12494, 12491, 1);
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12492, 12491, 1), (12493, 12491, 1), (12494, 12491, 3);
\ir ../db/migrations/202612242300_agza_content_per_unit.sql
select tst.eq((select string_agg(qty_units::text, ' ' order by master_item_id) from ph.item_contents where master_item_id between 12492 and 12494), '0.10000000 1.00000000 3.00000000',
              'الكارت المتقسّم بيطلّع وحدة لكل علبة منه، والباقي زي ما هو');
rollback;
-- «آخر تشغيلة للصنف» = آخر واحدة اتحركت وصلاحيتها سارية، مش آخر رقم (202612250900): المنقول من فارما فلاي أرقامه مش بترتيب الشرا
begin;
reset role;
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12601, 'DEMO LIVE', 1, 30, null), (12602, 'DEMO ALL OLD', 1, 30, null), (12603, 'DEMO NO DATE', 1, 30, false);
insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
select i, current_date + 300, 30, 20, 'purchase' from unnest(array[12601, 12603]) i order by i;
insert into ph.batches (item_id, expiry, public_price, unit_cost, source)
select i, current_date - 900, 10, 5, 'import' from unnest(array[12601, 12602, 12603]) i order by i;
insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select case when b.expiry < current_date then now() - interval '900 days' else now() - interval '2 days' end, b.item_id, b.id, 1, case when b.expiry < current_date then 3 else 1 end, b.unit_cost, 'opening', 1
from ph.batches b where b.item_id between 12601 and 12603 order by b.id;
create temp table lv as select b.item_id, b.expiry < current_date as old, b.id from ph.batches b where b.item_id between 12601 and 12603;
grant select on lv to authenticated;
create function pg_temp.q(p_item bigint, p_old boolean) returns numeric language sql as $$ select qty_units from ph.stock_balances where batch_id = (select id from lv where item_id = p_item and old = p_old) $$;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.post_sale(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f601',
  'lines', '[{"item_id":12601,"packs":3},{"item_id":12602,"packs":1}]'::jsonb,
  'payments', '[{"method":"cash","amount":120}]'::jsonb)) ->> 'on_credit')::numeric, 0::numeric, 'بيع أكتر من الرصيد الصالح بيكمّل');
reset role;
select tst.eq(pg_temp.q(12601, false), -2::numeric, 'الناقص على الصلاحية السارية (1 − 3)');
select tst.eq(pg_temp.q(12601, true), 3::numeric, 'والمنتهي على الرف زي ما هو');
select tst.eq(pg_temp.q(12602, true), 3::numeric, 'كل صلاحياته خلصت: المنتهي زي ما هو');
select tst.eq((select sb.qty_units from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id = 12602 and b.expiry is null), -1::numeric, 'والناقص على «من غير فاتورة» لحد ما الفاتورة تتدخل');
select tst.eq((select l.unit_cost from ph.sale_lines l where l.item_id = 12602), 5::numeric, 'وبتكلفة معروفة للصنف مش فاضية');
select tst.eq((select h.ok from ph.health_check() h where h.check_name = 'مفيش بيع منتهي'), true, 'والفحص الذاتي سليم');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.save_stock_count('{"client_uuid":"77777777-0000-0000-0000-00000000f601","rows":[{"item_id":12603,"location_id":1,"units":9}]}') ->> 'changed')::int, 1, 'جرد صنف كارته من غير صلاحية');
reset role;
select tst.eq(pg_temp.q(12603, false), 6::numeric, 'زيادة الجرد (4 ← 9) على الصلاحية السارية');
select tst.eq(pg_temp.q(12603, true), 3::numeric, 'مش على اللي خلصت');
-- قيمة المخزون بتنزل بالبيع حتى لو الناقص على «من غير فاتورة»: 3 منتهية × 5 − 1 × 5
select tst.eq((select sum(v.cost_value) from ph.v_stock v where v.item_id = 12602), 10::numeric, 'وقيمة المخزون نزلت بتكلفة اللي اتباع');
rollback;
-- نفس القاعدة: التشغيلة الجديدة «من غير تاريخ» مش اللي اتعملت من مرتجع بصلاحية وخلصت، وبتكلفة الصنف، وتشغيلة المخزن اللي بيتجرد قبل غيره
begin;
reset role;
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.locations (id, branch_id, name, kind) overriding system value select 9001, l.branch_id, 'مخزن تجربة', 'returns' from ph.locations l where l.id = 1;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12611, 'DEMO OLD RETURN', 1, 30, null), (12612, 'DEMO TWO STORES', 1, 30, false), (12613, 'DEMO NO COST', 1, 30, null);
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12611, current_date - 40, 30, 20, 'unbatched');
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12612, current_date + 200, 30, 20, 'purchase');
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12612, current_date + 900, 30, 22, 'purchase');
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12613, current_date - 40, 30, 20, 'import');
insert into ph.batches (item_id, public_price, source) values (12613, 30, 'unbatched');
insert into ph.stock_moves (at, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select now() - interval '1 day' * (case when b.expiry > current_date + 800 then 1 else 9 end), b.item_id, b.id, case when b.expiry > current_date + 800 then 9001 else 1 end, 5, b.unit_cost, 'opening', 1
from ph.batches b where b.item_id between 12611 and 12613 and b.expiry is not null order by b.id;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f611","lines":[{"item_id":12611,"packs":2},{"item_id":12613,"packs":2}],"payments":[{"method":"cash","amount":120}]}') ->> 'on_credit')::numeric, 0::numeric, 'بيع صنفين كل صلاحياتهم خلصت');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f613","refund":"cash","lines":[{"item_id":12613,"packs":1}]}') ->> 'repeat')::boolean, false, 'ومرتجع من غير فاتورة ولا صلاحية');
select tst.eq((ph.save_stock_count('{"client_uuid":"77777777-0000-0000-0000-00000000f611","rows":[{"item_id":12612,"location_id":1,"units":7}]}') ->> 'changed')::int, 1, 'وجرد مخزن من الاتنين');
reset role;
select tst.eq((select h.ok from ph.health_check() h where h.check_name = 'مفيش بيع منتهي'), true, 'ولا سطر على صلاحية خلصت');
select tst.eq((select string_agg(sb.qty_units::text || ' ' || (b.expiry is null)::text || ' ' || b.unit_cost::text, ' / ' order by b.item_id, b.id) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id in (12611, 12613)),
  '5.00 false 20.0000 / -2.00 true 20.0000 / 5.00 false 20.0000 / -1.00 true 20.0000', 'المنتهي زي ما هو، والناقص من غير تاريخ وبتكلفة الصنف');
select tst.eq((select m.unit_cost from ph.stock_moves m where m.item_id = 12613 and m.doc_type = 'sale_return'), 20::numeric, 'والمرتجع بتكلفته مش فاضي');
select tst.eq((select string_agg(sb.location_id || ':' || sb.qty_units::text || ':' || (b.expiry - current_date), ' ' order by sb.location_id, b.id) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id = 12612),
  '1:7.00:200 9001:5.00:900', 'زيادة الجرد على تشغيلة المخزن اللي اتجرد');
-- مخزن مفيهوش غير المنتهي (الهالك): الزيادة على اللي على الرف فيه، مش على صلاحية سارية من مخزن تاني
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12614, 'DEMO WASTE', 1, 30, false), (12615, 'DEMO STOCK NO COST', 1, 30, null);
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12614, current_date - 60, 30, 20, 'import');
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12614, current_date + 300, 30, 25, 'purchase');
insert into ph.batches (item_id, expiry, public_price, unit_cost, source) values (12615, current_date - 60, 30, 20, 'import');
insert into ph.batches (item_id, public_price, source) values (12615, 30, 'unbatched');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select b.item_id, b.id, case when b.item_id = 12614 and b.expiry < current_date then 9001 else 1 end, 5, b.unit_cost, 'opening', 1 from ph.batches b where b.item_id in (12614, 12615) order by b.id;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((ph.save_stock_count('{"client_uuid":"77777777-0000-0000-0000-00000000f614","rows":[{"item_id":12614,"location_id":9001,"units":7}]}') ->> 'changed')::int, 1, 'جرد مخزن مفيهوش غير المنتهي');
select tst.eq((ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f615","lines":[{"item_id":12615,"packs":2}],"payments":[{"method":"cash","amount":60}]}') ->> 'on_credit')::numeric, 0::numeric, 'وبيع من تشغيلة رصيدها مالوش تكلفة');
reset role;
select tst.eq((select string_agg(sb.location_id || ':' || sb.qty_units::text || ':' || (b.expiry - current_date), ' ' order by sb.location_id, b.id) from ph.stock_balances sb join ph.batches b on b.id = sb.batch_id where b.item_id = 12614),
  '1:5.00:300 9001:7.00:-60', 'والزيادة على اللي على الرف فيه');
select tst.eq((select l.unit_cost from ph.sale_lines l where l.item_id = 12615), 20::numeric, 'والسطر بآخر تكلفة معروفة');
select tst.eq((select b.unit_cost from ph.batches b where b.item_id = 12615 and b.expiry is null), null::numeric, 'وتكلفة الرصيد الموجود ماتغيّرتش');
rollback;

-- 202612251500: المرتجع الحر بيتقرّب لفوق زي البيع (47.99 ترجع 48.00): قروش التقريب بس، وأي زيادة أكبر أو على مرتجع من فاتورة لأ
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12631, 'DEMO ROUND BACK', 1, 47.99, false);
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, variable_price) values (12632, 'DEMO FREE PRICE BACK', 1, 10, false, true);
insert into ph.items (id, name_en, pack_parts, sell_by_unit, public_price, has_expiry) values (12633, 'DEMO TEN STRIPS', 10, true, 35.95, false), (12634, 'DEMO TWENTY STRIPS', 20, true, 2.85, false);
update ph.settings set total_round = 0.05 where id = 1;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table rr on commit drop as select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f631","refund":"cash","discount":-0.01,"lines":[{"item_id":12631,"packs":1}]}') as r;
select tst.eq((select r ->> 'total' from rr), '48.00', 'المرتجع لفوق لأقرب 5 قروش');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f632","refund":"cash","discount":-0.05,"lines":[{"item_id":12631,"packs":1}]}')$$, 'الخصم على المرتجع مايبقاش بالسالب', 'خطوة التقريب كاملة لأ');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f637","refund":"cash","discount":-0.04,"lines":[{"item_id":12631,"packs":1}]}')$$, 'الخصم على المرتجع مايبقاش بالسالب', 'وزيادة مش هي فرق التقريب لأ (48.03)');
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f63a","refund":"cash","discount":-0.02,"lines":[{"item_id":12632,"packs":1,"price":0.46}]}') ->> 'total')::numeric, 0.48, 'وخصم قرشين على مرتجع بيتقرّب 4 قروش: مقبول');
-- سطرين شرايط الاتنين اتقرّبوا لتحت (32.355 ← 32.35 و0.855 ← 0.85): 33.25 (زيادة 5 قروش كاملة) في المرتجع الحر وفي البيعة
select tst.eq((ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f63c","refund":"cash","discount":-0.05,"lines":[{"item_id":12633,"units":9},{"item_id":12634,"units":6}]}') ->> 'total')::numeric, 33.25, 'سطرين شرايط: المرتجع الحر 33.25');
select tst.eq((ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f63b","discount":-0.05,"lines":[{"item_id":12633,"units":9},{"item_id":12634,"units":6}],"payments":[{"method":"cash","amount":33.25}]}') ->> 'total')::numeric, 33.25, 'والبيعة بتاعتهم 33.25 زيه');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f63d","refund":"cash","discount":-0.06,"lines":[{"item_id":12633,"units":9},{"item_id":12634,"units":6}]}')$$, 'الخصم على المرتجع مايبقاش بالسالب', 'وقرش فوقهم لأ');
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f639","refund":"cash","discount":-0.04,"lines":[{"item_id":12632,"packs":1,"price":0}]}')$$, 'الخصم على المرتجع مايبقاش بالسالب', 'ومرتجع من غير قيمة مابيطلّعش قروش');
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f633","discount":-0.01,"lines":[{"item_id":12631,"packs":1}],"payments":[{"method":"cash","amount":48}]}');
reset role;
select tst.eq((select sum(m.amount) from ph.money_moves m where m.doc_type = 'sale_return' and m.doc_id = (select (r ->> 'return_id')::bigint from rr)), -48.00, 'والدرج طلع منه 48.00');
select tst.eq((select sum(l.value) from ph.sale_return_lines l where l.return_id = (select (r ->> 'return_id')::bigint from rr)), 47.99, 'والسطر بقيمته');
create temp table rs on commit drop as select s.id, (select l.id from ph.sale_lines l where l.sale_id = s.id limit 1) as line from ph.sales s where s.client_uuid = '22222222-0000-0000-0000-00000000f633';
grant select on rs to authenticated;
set role authenticated;
select tst.fails(format('select ph.post_sale_return(''{"client_uuid":"22222222-0000-0000-0000-00000000f634","refund":"cash","discount":-0.01,"sale_id":%s,"lines":[{"sale_line_id":%s,"qty_units":1}]}'')', id, line),
  'الخصم على المرتجع مايبقاش بالسالب', 'ومن فاتورة لأ') from rs;
select tst.eq((ph.post_sale_return(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f635', 'refund', 'cash', 'sale_id', id, 'lines', jsonb_build_array(jsonb_build_object('sale_line_id', line, 'qty_units', 1)))) ->> 'total')::numeric, 48.00, 'والمرتجع من فاتورة بيرجّع اللي اتدفع') from rs;
reset role;
-- والتقريب المقفول: ولا قرش زيادة
update ph.settings set total_round = 0 where id = 1;
set role authenticated;
select tst.fails($$select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f636","refund":"cash","discount":-0.01,"lines":[{"item_id":12631,"packs":1}]}')$$, 'الخصم على المرتجع مايبقاش بالسالب', 'من غير تقريب لأ');
reset role;
rollback;

-- 202612251600: الصنف اللي له مكونات مالوش رصيد هو نفسه: بيعه بيخصم المكونات بس، وكارت كان مفتوح مايرجّعوش «ليه رصيد»
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12641, 'DEMO SET', 1, 30, false), (12642, 'DEMO PART', 1, 12, false);
insert into ph.batches (item_id, unit_cost, public_price, source) values (12642, 8, 12, 'opening');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select 12642, b.id, 1, 10, 8, 'opening', 1 from ph.batches b where b.item_id = 12642;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select ph.item_contents_set('{"item_id": 12641, "lines": [{"item_id": 12642, "qty_units": 2}]}');
select tst.eq((select track_stock from ph.items where id = 12641), false, 'أول مكوّن: الصنف «ليس له رصيد»');
update ph.items set track_stock = true, name_ar = 'طقم تجربة' where id = 12641;
select tst.eq((select track_stock::text || ' / ' || name_ar from ph.items where id = 12641), 'false / طقم تجربة', 'حفظ كارت قديم مايرجّعوش ليه رصيد');
create temp table sx on commit drop as select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f641","lines":[{"item_id":12641,"packs":2}],"payments":[{"method":"cash","amount":60}]}') as r;
reset role;
select tst.eq((select coalesce(string_agg(m.item_id || ':' || m.qty_units, ' ' order by m.item_id), '') from ph.stock_moves m where m.doc_type = 'sale' and m.doc_id = (select (r ->> 'sale_id')::bigint from sx)),
  '12642:-4.00', 'البيع خصم المكوّن بس');
select tst.eq((select string_agg(l.item_id || ':' || l.qty_units || ':' || l.line_total || ':' || coalesce(l.unit_cost::text, '-'), ' ' order by l.id) from ph.sale_lines l where l.sale_id = (select (r ->> 'sale_id')::bigint from sx)),
  '12641:2.00:60.00:- 12642:4.00:0.00:8.0000', 'الفلوس على الصنف والتكلفة على المكوّن');
set role authenticated;
select ph.item_contents_set('{"item_id": 12641, "lines": []}');
select tst.eq((select track_stock from ph.items where id = 12641), true, 'المكونات اتشالت كلها: رجع صنف عادي ليه رصيد');
update ph.items set track_stock = false where id = 12641;
select ph.item_contents_set('{"item_id": 12641, "lines": []}');
select tst.eq((select track_stock from ph.items where id = 12641), false, 'والخدمة من غير مكونات بتفضل من غير مخزون');
reset role;
-- صنف رصيده اتسحب بالسالب قبل كده: السبب بيتقال، ومايبقاش له مكونات لحد ما يتظبط
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12643, 'DEMO MINUS SET', 1, 30, false);
insert into ph.batches (item_id, unit_cost, public_price, source) values (12643, 8, 30, 'unbatched');
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id) select 12643, b.id, 1, -2, 8, 'opening', 1 from ph.batches b where b.item_id = 12643;
set role authenticated;
select tst.fails($$select ph.item_contents_set('{"item_id": 12643, "lines": [{"item_id": 12642, "qty_units": 2}]}')$$, 'رصيد الصنف ده بالسالب (-2)', 'رصيد بالسالب: السبب واللي يتعمل');
reset role;
insert into ph.batches (item_id, unit_cost, public_price, source, expiry) values (12643, 8, 30, 'opening', '2030-01-28');
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id) select 12643, b.id, 1, 2, 8, 'opening', 1 from ph.batches b where b.item_id = 12643 and b.expiry is not null;
set role authenticated;
select tst.fails($$select ph.item_contents_set('{"item_id": 12643, "lines": [{"item_id": 12642, "qty_units": 2}]}')$$, 'عليه صلاحية بالسالب (-2)', 'صلاحية بالزيادة وصلاحية بالسالب ومجموعهم صفر: لأ برضه');
reset role;
rollback;

-- 202612280100: «−» تاني على سطر راجع في فاتورة منقولة من البرنامج القديم: سطر الفاتورة كله بيرجع بالبونص، والفاتورة بتبقى شايلة كميته بالظبط.
-- ف1 اتكتب راجع وقت الإدخال (دخل وطلع تحت الفاتورة، واشعاره من غير حركة)، ف2 رجع بعدين (طلع تحت اشعاره)، ف3 سطرين على نفس التشغيلة والراجع واحد،
-- ف4 من غير أي حركة واشعاره ناقص البونص وبيوم تاني، ف5 سطره متكرر في الاشعار، ف6 حركته أكبر من السطر، ف7 السطر واتنقل طالعه تسوية
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12681, 'DEMO OLD PAPER', 2, 20, false), (12682, 'DEMO OLD PAPER 2', 1, 20, false);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد فواتير قديمة', '9861', 'warehouse');
insert into ph.batches (item_id, public_price, unit_cost, source) select 12681, 20, 8, 'import' from generate_series(1, 7);
insert into ph.batches (item_id, public_price, unit_cost, source) select 12682, 20, 16, 'import' from generate_series(1, 7);
create temp table ob on commit drop as select row_number() over (partition by item_id order by id) as n, id, item_id from ph.batches where item_id in (12681, 12682);
-- legacy_no بيقول إنها منقولة، وsource = ph عشان التعديل يتفتح (زي ما هيبقى لما فارما فلاي مايبقاش هو المصدر)
insert into ph.purchase_invoices (supplier_id, supplier_doc_no, invoice_date, location_id, status, total, source, legacy_no)
select s.id, 'T-OLD' || n, ph.business_day() - 9, 1, 'draft', 0, 'ph', 'T96' || n from ph.suppliers s, generate_series(1, 7) n where s.legacy_id = '9861';
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, bonus_packs, public_price, cost_total, batch_id)
select i.id, b.item_id, x.packs, x.bonus, 20, x.packs * 16, b.id
from (values (1, 12681, 3, 0), (2, 12681, 3, 0), (3, 12681, 3, 0), (3, 12681, 4, 0), (4, 12681, 3, 1), (5, 12681, 3, 0), (6, 12681, 3, 0), (7, 12681, 3, 0)) x(n, item, packs, bonus)
join ob b on b.n = x.n and b.item_id = x.item join ph.purchase_invoices i on i.legacy_no = 'T96' || x.n;
insert into ph.purchase_invoice_lines (invoice_id, item_id, packs, public_price, cost_total, batch_id)
select i.id, 12682, 1, 20, 16, b.id from ob b join ph.purchase_invoices i on i.legacy_no = 'T96' || b.n where b.item_id = 12682;
insert into ph.purchase_returns (no, supplier_id, location_id, reason, status, total, source, legacy_no, purchase_id, credit_note_no)
select 'T-OLDR' || right(i.legacy_no, 1), i.supplier_id, 1, 'other', 'draft', 48, 'pharmafly', 'R' || i.legacy_no, i.id, '~' || i.supplier_doc_no from ph.purchase_invoices i where i.legacy_no like 'T96_';
insert into ph.purchase_return_lines (return_id, batch_id, qty_units, value)
select r.id, b.id, case b.n when 5 then 12 else 6 end, 48 from ob b join ph.purchase_returns r on r.legacy_no = 'RT96' || b.n where b.item_id = 12681;
insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select ph.business_day() - x.ago, x.item, b.id, 1, x.q, 8, x.doc, case x.doc when 'purchase' then i.id when 'purchase_return' then r.id else 0 end
from (values (1, 1, 12681, 9, 'purchase', 6), (2, 1, 12681, 9, 'purchase', -6), (3, 2, 12681, 9, 'purchase', 6), (4, 2, 12681, 7, 'purchase_return', -6),
  (5, 3, 12681, 9, 'purchase', 6), (6, 3, 12681, 9, 'purchase', -6), (7, 3, 12681, 9, 'purchase', 8), (9, 5, 12681, 9, 'purchase', 6), (10, 5, 12681, 9, 'purchase', -6),
  (11, 6, 12681, 9, 'purchase', 7), (12, 6, 12681, 7, 'purchase_return', -7), (13, 7, 12681, 9, 'purchase', 6), (14, 7, 12681, 7, 'adjust', -6)) x(ord, n, item, ago, doc, q)
join ob b on b.n = x.n and b.item_id = x.item join ph.purchase_invoices i on i.legacy_no = 'T96' || x.n join ph.purchase_returns r on r.purchase_id = i.id order by x.ord;
insert into ph.stock_moves (business_day, item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select ph.business_day() - 9, 12682, b.id, 1, 1, 16, 'purchase', i.id from ob b join ph.purchase_invoices i on i.legacy_no = 'T96' || b.n where b.item_id = 12682;
update ph.purchase_invoices i set total = (select sum(l.cost_total) from ph.purchase_invoice_lines l where l.invoice_id = i.id), status = 'posted', posted_at = now() - interval '9 days' where legacy_no like 'T96_';
update ph.purchase_returns set status = 'posted', posted_at = now() - interval '7 days' where legacy_no like 'RT96_';
grant select on ob to authenticated;
-- لكل فاتورة: الرصيد : اللي شايلاه الفاتورة
create function pg_temp.old() returns text language sql as $$
  select string_agg(concat_ws(':', b.n, (select coalesce(sum(q.qty_units), 0)::float from ph.stock_balances q where q.batch_id = b.id),
    (select coalesce(sum(m.qty_units), 0)::float from ph.stock_moves m where m.batch_id = b.id and m.doc_type = 'purchase')), ' ' order by b.n) from ob b where b.item_id = 12681 $$;
-- الحفظ من شاشة «تعديل»: السطر الراجع بيرجع، ومعاه تعديل كميته أو حذفه. النتيجة بترجع والحفظ بيتلغي
create function pg_temp.old_ed(p_n int, p_add numeric, p_gone boolean) returns text language plpgsql as $$
declare v_inv bigint; v_line bigint; v text;
begin
  select id into v_inv from ph.purchase_invoices where legacy_no = 'T96' || p_n;
  select min(id) into v_line from ph.purchase_invoice_lines where invoice_id = v_inv and item_id = 12681;
  perform ph.edit_purchase(jsonb_build_object('client_uuid', gen_random_uuid(), 'purchase_id', v_inv, 'supplier_doc_no', 'T-OLD' || p_n, 'gone', case when p_gone then jsonb_build_array(v_line) else '[]' end,
    'lines', (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'packs', (x ->> 'packs')::numeric + case when (x ->> 'line_id')::bigint = v_line then p_add else 0 end,
      'bonus', x -> 'bonus', 'disc', x -> 'disc', 'price', x -> 'price') || case when (x ->> 'line_id')::bigint = v_line then '{"returned":false}' else '{}' end::jsonb)
      from jsonb_array_elements(ph.purchase_edit_load(v_inv) -> 'lines') x where not (p_gone and (x ->> 'line_id')::bigint = v_line))));
  select (select coalesce(sum(q.qty_units), 0)::float from ph.stock_balances q where q.batch_id = b.id) || ':' || (select coalesce(sum(m.qty_units), 0)::float from ph.stock_moves m where m.batch_id = b.id and m.doc_type = 'purchase')
    || ':' || (select count(distinct m.business_day) from ph.stock_moves m where m.batch_id = b.id and m.doc_type = 'purchase') into v from ob b where b.n = p_n and b.item_id = 12681;
  raise exception using errcode = 'P9999', message = v;
exception when sqlstate 'P9999' then return p_n || '=' || sqlerrm;
end $$;
select tst.eq(pg_temp.old(), '1:0:0 2:0:6 3:8:8 4:0:0 5:0:0 6:0:7 7:0:6', 'قبل: فواتير منقولة، في كل واحدة سطر راجع');
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select string_agg(pg_temp.old_ed(n, 1, false), ' ' order by n) from generate_series(1, 7) n where n <> 3), '1=8:8:1 2=8:8:1 4=10:10:1 5=8:8:1 6=8:8:1 7=8:8:1',
  '«−» تاني ومعاه علبة زيادة: الرصيد والفاتورة بكمية السطر الجديدة، وبيوم الفاتورة');
select tst.eq((select string_agg(pg_temp.old_ed(n, 0, true), ' ' order by n) from generate_series(1, 7) n where n <> 3), '1=0:0:1 2=0:0:1 4=0:0:1 5=0:0:1 6=0:0:1 7=0:0:1',
  'والراجع اللي اتشال من الشاشة: رصيده زي ما كان، ومفيش حاجة منه على الفاتورة');
select ph.purchase_line_unback(i.id, b.id) from ob b join ph.purchase_invoices i on i.legacy_no = 'T96' || b.n where b.item_id = 12681;
select tst.eq(pg_temp.old(), '1:6:6 2:6:6 3:14:14 4:8:8 5:6:6 6:6:6 7:6:6', '«−» تاني لوحده: سطر الفاتورة رجع بالبونص، ومرة واحدة لو متكرر في الاشعار');
select tst.eq((select string_agg(distinct r.status || ' ' || r.total, ',') from ph.purchase_returns r where r.legacy_no like 'RT96_'), 'deleted 0.00', 'والاشعارات اتمسحت');
select tst.eq((select sum(g.amount) from ph.party_ledger g join ph.suppliers s on s.id = g.party_id where g.party_type = 'supplier' and s.legacy_id = '9861'), 336.00, 'وحساب المورد رجع بيهم');
rollback;

-- 202612251700: «−» على سطر في فاتورة مشتريات محفوظة: بيرجع للمورد في اشعار، و«−» تاني بيرجّعه شرا
begin;
reset role;
create temp table hb on commit drop as select check_name from ph.health_check() where not ok;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12651, 'DEMO BACK A', 2, 20, false), (12652, 'DEMO BACK B', 1, 50, false);
insert into ph.item_cost_points (item_id, day, unit_cost) values (12651, ph.business_day() - 30, 7);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد «−» تجربة', '9851', 'warehouse');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table bk on commit drop as select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f651', 'supplier_id', (select id from ph.suppliers where legacy_id = '9851'),
  'supplier_doc_no', 'T-BACK', 'lines', '[{"item_id":12651,"packs":5,"bonus":1,"disc":20,"price":20},{"item_id":12652,"packs":2,"disc":10,"price":50}]'::jsonb)) as r;
create temp table bl on commit drop as select (r ->> 'purchase_id')::bigint as pid, (select l.id from ph.purchase_invoice_lines l where l.invoice_id = (r ->> 'purchase_id')::bigint and l.item_id = 12651) as la,
  (select l.id from ph.purchase_invoice_lines l where l.invoice_id = (r ->> 'purchase_id')::bigint and l.item_id = 12652) as lb from bk;
grant select on bk, bl to authenticated;
create function pg_temp.ed(p_uuid text, p_a jsonb, p_b jsonb) returns jsonb language sql as $$
  select ph.edit_purchase(jsonb_build_object('client_uuid', p_uuid, 'purchase_id', pid, 'supplier_doc_no', 'T-BACK', 'lines', jsonb_build_array(
    jsonb_build_object('line_id', la, 'item_id', 12651, 'packs', 5, 'bonus', 1, 'disc', 20, 'price', 20) || p_a,
    jsonb_build_object('line_id', lb, 'item_id', 12652, 'packs', 2, 'disc', 10, 'price', 50) || p_b))) from bl $$;
create function pg_temp.st() returns text language sql as $$
  select concat_ws(' / ', (select coalesce(sum(b.qty_units), 0) from ph.stock_balances b where b.item_id = 12651), (select coalesce(sum(b.qty_units), 0) from ph.stock_balances b where b.item_id = 12652),
    (select sum(g.amount) from ph.party_ledger g join ph.suppliers s on s.id = g.party_id where g.party_type = 'supplier' and s.legacy_id = '9851'),
    (select total from ph.purchase_invoices where id = pid), ph.law_unit_cost(12651, ph.business_day())) from bl $$;
reset role;
select tst.eq(pg_temp.st(), '12.00 / 2.00 / 170.00 / 170.00 / 8.0000', 'قبل: الرصيد والمورد وتكلفة آخر شرا');
set role authenticated;
create temp table b1 on commit drop as select pg_temp.ed('22222222-0000-0000-0000-00000000f652', '{"returned":true}', '{}') as r;
reset role;
select tst.eq(pg_temp.st(), '0.00 / 2.00 / 90.00 / 170.00 / 7.0000', '«−»: السطر رجع بالبونص، المورد نقص 80، الفاتورة زي ما هي، وتكلفته رجعت للي قبلها');
select tst.eq((select (r ->> 'return_no') is not null from b1), true, 'رقم الاشعار راجع للشاشة');
select tst.eq((select string_agg(concat_ws(':', r.status, r.total, r.credit_note_no), ' ') from ph.purchase_returns r where r.purchase_id = (select pid from bl)), 'posted:80.00:~T-BACK', 'اشعار واحد مربوط بالفاتورة');
select tst.eq((select string_agg(x ->> 'returned', ' ' order by (x ->> 'line_id')::bigint) from jsonb_array_elements(ph.purchase_edit_load((select pid from bl)) -> 'lines') x), 'true false', 'والسطر متعلّم إنه راجع');
set role authenticated;
select tst.eq((pg_temp.ed('22222222-0000-0000-0000-00000000f652', '{"returned":true}', '{}') ->> 'repeat')::boolean, true, 'نفس الحفظ اتبعت تاني: مفيش اشعار تاني');
select tst.eq((pg_temp.ed('22222222-0000-0000-0000-00000000f653', '{"returned":true}', '{}') ->> 'unchanged')::boolean, true, 'سطر راجع اتبعت راجع: زي ما هو');
select tst.eq((pg_temp.ed('22222222-0000-0000-0000-00000000f654', '{}', '{}') ->> 'unchanged')::boolean, true, 'ومن غير العلامة: زي ما هو');
-- التاني كمان في اشعار لوحده، وبعدين الأول يرجع شرا بكمية متعدّلة
select pg_temp.ed('22222222-0000-0000-0000-00000000f655', '{}', '{"returned":true}');
reset role;
select tst.eq(pg_temp.st(), '0.00 / 0.00 / 0.00 / 170.00 / 7.0000', 'والسطرين راجعين');
set role authenticated;
select pg_temp.ed('22222222-0000-0000-0000-00000000f656', '{"returned":false,"packs":4}', '{}');
reset role;
select tst.eq(pg_temp.st(), '10.00 / 0.00 / 64.00 / 154.00 / 8.0000', '«−» تاني: البضاعة رجعت المخزون بالكمية الجديدة، والمورد بحسابها، وبقى آخر شرا');
select tst.eq((select string_agg(r.status || ':' || r.total, ' ' order by r.id) from ph.purchase_returns r where r.purchase_id = (select pid from bl)), 'deleted:0.00 posted:90.00', 'اشعاره اتمسح والتاني زي ما هو');
-- اتباع منه جزء: مايرجعش كله
set role authenticated;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f657","lines":[{"item_id":12651,"units":1}],"payments":[{"method":"cash","amount":10}]}');
select tst.fails($$select pg_temp.ed('22222222-0000-0000-0000-00000000f658', '{"packs":4,"returned":true}', '{}')$$, 'رجّع الموجود من «مرتجع مشتريات»', 'اللي اتباع منه مايرجعش كله');
-- سطر جديد بـ«−» في التعديل، وسطرين راجعين سوا في اشعار واحد
select ph.edit_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f659', 'purchase_id', pid, 'supplier_doc_no', 'T-BACK', 'lines', jsonb_build_array(
    jsonb_build_object('line_id', la, 'item_id', 12651, 'packs', 4, 'bonus', 1, 'disc', 20, 'price', 20), jsonb_build_object('line_id', lb, 'item_id', 12652, 'packs', 2, 'disc', 10, 'price', 50, 'returned', false),
    jsonb_build_object('item_id', 12652, 'packs', 1, 'price', 50, 'disc', 50, 'returned', true)))) from bl;
reset role;
select tst.eq(pg_temp.st(), '9.00 / 2.00 / 154.00 / 179.00 / 8.0000', 'سطر جديد راجع: على الفاتورة وفي اشعاره، من غير رصيد ولا أثر على حساب المورد');
select tst.eq(ph.law_unit_cost(12652, ph.business_day()), 45.0000, 'وتكلفة الصنف من السطر اللي فضل عنده');
select tst.eq((select count(*) from ph.sale_line_costs c join ph.sale_lines l on l.id = c.sale_line_id where l.item_id = 12651 and c.law_cost = 8.0000), 1::bigint, 'والبيعة بتكلفة آخر شرا');
-- «حذف الصنف بعد ان كان مرتجعا»: السطر الراجع اتشال من الشاشة. بيطلع من اشعاره ومن الفاتورة، والرصيد زي ما هو
set role authenticated;
select tst.eq((ph.edit_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f65b', 'purchase_id', pid, 'supplier_doc_no', 'T-BACK', 'lines', jsonb_build_array(
    jsonb_build_object('line_id', la, 'item_id', 12651, 'packs', 4, 'bonus', 1, 'disc', 20, 'price', 20), jsonb_build_object('line_id', lb, 'item_id', 12652, 'packs', 2, 'disc', 10, 'price', 50)),
    'gone', jsonb_build_array((select max(l.id) from ph.purchase_invoice_lines l where l.invoice_id = pid)))) ->> 'total')::numeric, 154.00, 'الراجع اللي اتشال: الفاتورة من غيره') from bl;
reset role;
select tst.eq(pg_temp.st(), '9.00 / 2.00 / 154.00 / 154.00 / 8.0000', 'والرصيد وحساب المورد زي ما هم');
select tst.eq((select count(*) from ph.purchase_returns r where r.purchase_id = (select pid from bl) and r.status = 'posted'), 0::bigint, 'ومفيش اشعار فاضل');
select tst.eq((select count(*) from ph.purchase_invoice_lines l where l.invoice_id = (select pid from bl)), 2::bigint, 'والسطر مابقاش على الفاتورة');
-- السطر الجديد راجع تاني عشان «سداد»
set role authenticated;
select pg_temp.ed('22222222-0000-0000-0000-00000000f65c', '{"packs":4}', '{"returned":true}');
reset role;
-- «سداد»: الاشعار المقفول مايتشالش منه سطر
insert into ph.settled_purchases (doc_type, doc_id) select 'purchase_return', max(id) from ph.purchase_returns where purchase_id = (select pid from bl);
set role authenticated;
select tst.fails($$select ph.edit_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f65a', 'purchase_id', pid, 'supplier_doc_no', 'T-BACK', 'lines',
  (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'packs', x -> 'packs', 'bonus', x -> 'bonus', 'disc', x -> 'disc', 'price', x -> 'price', 'returned', false)) from jsonb_array_elements(ph.purchase_edit_load(pid) -> 'lines') x))) from bl$$,
  'اتقفل في «سداد»', 'الاشعار المقفول زي ما هو');
reset role;
select tst.eq((select string_agg(h.check_name, ', ') from ph.health_check() h where not h.ok and not exists (select 1 from hb where hb.check_name = h.check_name)), null::text, 'والفحص الذاتي زي ما كان قبلهم');
-- «−» وشيله على فاتورة قديمة مايخليهاش «آخر شرا» قدام فاتورة اتسجلت بعدها في نفس اليوم: لا اللي رجع بعد الحفظ، ولا اللي رجع وقت الإدخال
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12653, 'DEMO BACK ORDER', 1, 100, false), (12654, 'DEMO BACK ORDER 2', 1, 100, false);
set role authenticated;
create temp table bo on commit drop as select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f65d', 'supplier_id', (select id from ph.suppliers where legacy_id = '9851'),
  'supplier_doc_no', 'T-ORD1', 'lines', '[{"item_id":12653,"packs":1,"disc":60,"price":100},{"item_id":12654,"packs":1,"disc":60,"price":100,"returned":true}]'::jsonb)) as r;
select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f65e', 'supplier_id', (select id from ph.suppliers where legacy_id = '9851'),
  'supplier_doc_no', 'T-ORD2', 'lines', '[{"item_id":12653,"packs":1,"disc":55,"price":100},{"item_id":12654,"packs":1,"disc":55,"price":100}]'::jsonb));
grant select on bo to authenticated;
create function pg_temp.eo(p_uuid text, p_a text, p_b text) returns jsonb language sql as $$
  select ph.edit_purchase(jsonb_build_object('client_uuid', p_uuid, 'purchase_id', (r ->> 'purchase_id')::bigint, 'supplier_doc_no', 'T-ORD1', 'lines',
    (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'packs', 1, 'disc', 60, 'price', 100, 'returned', case when (x ->> 'item_id')::bigint = 12653 then p_a else p_b end) order by (x ->> 'line_id')::bigint)
     from jsonb_array_elements(ph.purchase_edit_load((r ->> 'purchase_id')::bigint) -> 'lines') x))) from bo $$;
reset role;
select tst.eq(ph.law_unit_cost(12653, ph.business_day()) || ' ' || ph.law_unit_cost(12654, ph.business_day()), '45.0000 45.0000', 'آخر شرا = الفاتورة التانية');
set role authenticated;
select pg_temp.eo('22222222-0000-0000-0000-00000000f65f', 'true', 'true');
reset role;
select tst.eq(jsonb_array_length(ph.purchase_gone((select (r ->> 'purchase_id')::bigint from bo))), 0, 'اللي رجع باشعار الفاتورة مش «طلع منها خلاص»');
set role authenticated;
select pg_temp.eo('22222222-0000-0000-0000-00000000f660', 'false', 'false');
reset role;
select tst.eq(ph.law_unit_cost(12653, ph.business_day()) || ' ' || ph.law_unit_cost(12654, ph.business_day()), '45.0000 45.0000', 'وبعد «−» وشيله: لسه الفاتورة التانية');
select tst.eq((select count(*) from ph.item_cost_points c where c.item_id in (12653, 12654)), 4::bigint, 'والأربع نقط موجودين');
-- الصيدلي بيدخّل بـ«−»، لكن الاشعار على فاتورة محفوظة (عمله أو شيله) للمالك والمدير
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select pg_temp.eo('22222222-0000-0000-0000-00000000f661', 'true', 'false')$$, 'للمالك والمدير بس', 'صيدلي بيرجّع سطر على فاتورة محفوظة');
reset role;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.eo('22222222-0000-0000-0000-00000000f662', 'true', 'false');
reset role;
update ph.staff set role = 'pharmacist', perms = '{}'::jsonb where user_id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select pg_temp.eo('22222222-0000-0000-0000-00000000f663', 'false', 'false')$$, 'للمالك والمدير بس', 'وصيدلي بيشيل اشعار');
select tst.eq((ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f664', 'supplier_id', (select id from ph.suppliers where legacy_id = '9851'),
  'supplier_doc_no', 'T-ORD3', 'lines', '[{"item_id":12653,"packs":1,"disc":50,"price":100,"returned":true}]'::jsonb)) ->> 'return_no') is not null, true, 'ووقت الإدخال زي ما هو');
reset role;
rollback;

-- 202612251700: «−» على سطر «بالقيمة» (كود 1 «أصناف متنوعة»): بيرجع في اشعار الفاتورة زي أي سطر، من غير حركة مخزون، وقت الإدخال وفي «تعديل»
begin;
reset role;
insert into ph.items (id, name_en, pass_through, track_stock, public_price) values (1, 'MISC ITEMS', true, false, 1) on conflict (id) do update set public_price = 1;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12657, 'DEMO BESIDE MISC', 1, 50, false);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد بالقيمة تجربة', '9854', 'warehouse');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table mv on commit drop as select (r ->> 'purchase_id')::bigint as pid, r ->> 'return_no' as note, r ->> 'total' as total from (select ph.save_purchase(jsonb_build_object(
  'client_uuid', '22222222-0000-0000-0000-00000000f691', 'supplier_id', (select id from ph.suppliers where legacy_id = '9854'), 'supplier_doc_no', 'T-MISC',
  'lines', '[{"item_id":1,"packs":100,"price":1,"returned":true},{"item_id":1,"packs":30,"price":1},{"item_id":12657,"packs":2,"disc":10,"price":50}]'::jsonb)) as r) q;
grant select on mv to authenticated;
create function pg_temp.ms() returns text language sql as $$
  select concat_ws(' / ', (select total from ph.purchase_invoices where id = pid), (select string_agg(concat_ws(':', r.status, r.total), ' ' order by r.id) from ph.purchase_returns r where r.purchase_id = pid),
    (select sum(g.amount) from ph.party_ledger g join ph.suppliers s on s.id = g.party_id where g.party_type = 'supplier' and s.legacy_id = '9854'),
    (select string_agg(concat_ws(':', x ->> 'item_id', trim_scale((x ->> 'packs')::numeric), x ->> 'returned', x ->> 'stockless'), ' ' order by (x ->> 'line_id')::bigint) from jsonb_array_elements(ph.purchase_edit_load(pid) -> 'lines') x),
    (select count(*) from ph.stock_moves m where m.item_id = 1)) from mv $$;
create function pg_temp.me(p_uuid text, p_back boolean, p_q numeric) returns jsonb language sql as $$
  select ph.edit_purchase(jsonb_build_object('client_uuid', p_uuid, 'purchase_id', pid, 'supplier_doc_no', 'T-MISC', 'lines',
    (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'price', x -> 'price', 'disc', x -> 'disc', 'packs', x -> 'packs')
                      || case when o = 1 then jsonb_build_object('returned', p_back, 'packs', p_q) else '{}' end order by o)
       from jsonb_array_elements(ph.purchase_edit_load(pid) -> 'lines') with ordinality t(x, o)))) from mv $$;
create temp table m0 on commit drop as select count(*) as n from ph.stock_moves where item_id = 1;
select tst.eq((select total || ' ' || (note is not null) from mv), '220.00 true', 'الفاتورة بإجماليها، ومعاها اشعار');
select tst.eq(pg_temp.ms(), '220.00 / posted:100.00 / 120.00 / 1:100:true:true 1:30:false:true 12657:2:false:false / ' || (select n from m0), 'الراجع سطره هو بس، والمورد نقص 100');
select pg_temp.me('22222222-0000-0000-0000-00000000f692', false, 120);
select tst.eq(pg_temp.ms(), '240.00 / deleted:0.00 / 240.00 / 1:120:false:true 1:30:false:true 12657:2:false:false / ' || (select n from m0), '«−» تاني في «تعديل»: رجع شرا وبقى 120');
select pg_temp.me('22222222-0000-0000-0000-00000000f693', true, 120);
select tst.eq(pg_temp.ms(), '240.00 / deleted:0.00 posted:120.00 / 120.00 / 1:120:true:true 1:30:false:true 12657:2:false:false / ' || (select n from m0), 'و«−» في «تعديل» على سطر بالقيمة: اشعار بـ120');
reset role;
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from ph.health_docs() where not ok), null::text, 'والدفتر سليم');
select tst.eq((select count(*) from ph.sale_lines l where l.batch_id in (select x.batch_id from ph.purchase_invoice_lines x where x.item_id = 1)), 0::bigint, 'وتشغيلة السطر الراجع ماعليهاش بيع');
rollback;

-- 202612251700: سطر «بالقيمة» راجع ومعاه بيع، وصنف بقى ليه رصيد بعد فاتورته، وشرايط اتقرّبت بعد تغيير الأجزاء، وشريط من غير خصم
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, sell_by_unit, public_price, has_expiry, pass_through, track_stock) values
  (12671, 'DEMO VALUE SOLD', 1, false, 1, false, true, true), (12672, 'DEMO VALUE LATER', 1, false, 10, false, false, false),
  (12673, 'DEMO STRIP ROUND', 3, true, 30, false, false, true), (12674, 'DEMO STRIP FULL', 3, true, 30, false, false, true),
  (12675, 'DEMO STRIP UP', 3, true, 30, false, false, true), (12676, 'DEMO WEIGHED', 1, true, 1000, false, false, true);
update ph.settings set allow_negative_stock = true where id = 1;
insert into ph.suppliers (name, legacy_id, kind) values ('مورد بواقي تجربة', '9855', 'warehouse');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table vx on commit drop as select k, (ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f72' || k, 'supplier_id', (select id from ph.suppliers where legacy_id = '9855'),
  'supplier_doc_no', 'T-VX' || k, 'lines', ls::jsonb)) ->> 'purchase_id')::bigint as pid from (values
  (1, '[{"item_id":12671,"packs":100,"price":1},{"item_id":12671,"packs":40,"price":1,"returned":true}]'),
  (2, '[{"item_id":12672,"packs":4,"price":10},{"item_id":12674,"packs":1,"price":30}]'),
  (3, '[{"item_id":12673,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12673,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12673,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12674,"packs":1,"price":30,"disc":10}]'),
  (4, '[{"item_id":12674,"packs":0,"units":1,"price":30},{"item_id":12674,"packs":2,"price":30,"disc":10}]'),
  (5, '[{"item_id":12675,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12675,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12675,"packs":0,"units":1,"price":30,"disc":10},{"item_id":12674,"packs":1,"price":30,"disc":10}]'),
  (6, '[{"item_id":12676,"packs":3,"price":1000,"disc":10},{"item_id":12674,"packs":1,"price":30,"disc":10}]')) q(k, ls);
grant select on vx to authenticated;
-- سطور الفاتورة زي ما الشاشة بتبعتها، والسطور اللي رقمها في p_back راجعة
create function pg_temp.vl(p_k int, p_back int[]) returns jsonb language sql as $$
  select jsonb_build_object('client_uuid', gen_random_uuid(), 'purchase_id', pid, 'supplier_doc_no', 'T-VX' || p_k, 'lines',
    (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'price', x -> 'price', 'disc', x -> 'disc', 'packs', x -> 'packs')
                      || case when (x ->> 'units')::numeric > 0 then jsonb_build_object('units', x -> 'units') else '{}' end
                      || case when o = any (p_back) then '{"returned":true}'::jsonb else '{}' end order by o)
       from jsonb_array_elements(ph.purchase_edit_load(pid) -> 'lines') with ordinality t(x, o))) from vx where k = p_k $$;
-- 1) بيع الصنف بالكود بعد السطر الراجع: على التشغيلة العامة
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f711","lines":[{"item_id":12671,"packs":7}],"payments":[{"method":"cash","amount":7}]}');
reset role;
select tst.eq((select string_agg(concat_ws(':', m.qty_units, m.batch_id = ph.no_stock_batch(12671)), ' ') from ph.stock_moves m where m.item_id = 12671), '-7.00:t', 'البيع على التشغيلة العامة مش تشغيلة السطر الراجع');
-- 2) الصنف بقى ليه رصيد بعد فاتورته
update ph.items set track_stock = true where id = 12672;
set role authenticated;
select tst.fails($$select ph.edit_purchase(pg_temp.vl(2, '{1}'))$$, 'كان «بالقيمة»', '«−» على سطر اتسجل بالقيمة والصنف بقى ليه رصيد: رسالته');
-- 3) 3 شرايط من علبة بقت جزئين: كلهم بيرجعوا، والرصيد صفر، والشيل بيرجّعهم
reset role;
update ph.items set pack_parts = 2 where id = 12673;
create temp table v3 on commit drop as select sum(qty_units) as q from ph.stock_balances where item_id = 12673;
set role authenticated;
select ph.edit_purchase(pg_temp.vl(3, '{1,2,3}'));
reset role;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12673), 0.00, 'التلات شرايط رجعوا كلهم من غير باقي');
select tst.eq((select r.total from ph.purchase_returns r join vx on vx.pid = r.purchase_id and k = 3), 27.00, 'والاشعار بقيمتهم');
set role authenticated;
select ph.edit_purchase((select jsonb_set(j, '{lines}', (select jsonb_agg(x || '{"returned":false}'::jsonb) from jsonb_array_elements(j -> 'lines') x)) from (select pg_temp.vl(3, '{}') as j) q));
reset role;
select tst.eq((select sum(qty_units) from ph.stock_balances where item_id = 12673), (select q from v3), 'و«−» تاني: الرصيد زي الأول');
-- والعلبة من 3 لـ4: شريط منهم رصيده بقى أكتر 0.01، ومايفضلش منه حاجة
update ph.items set pack_parts = 4 where id = 12675;
set role authenticated;
select ph.edit_purchase(pg_temp.vl(5, '{1,2,3}'));
reset role;
select tst.eq((select string_agg(qty_units::text, ' ') from ph.stock_balances where item_id = 12675 and qty_units <> 0), null::text, 'من 3 لـ4: التلات شرايط رجعوا ومافضلش 0.01');
-- صنف بالوزن اتباع منه 0.02 بجد (أجزاؤه ماتغيّرتش): بيع مش تقريب
set role authenticated;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f712","lines":[{"item_id":12676,"packs":0.02}],"payments":[{"method":"cash","amount":20}]}');
select tst.fails($$select ph.edit_purchase(pg_temp.vl(6, '{1}'))$$, 'اتباع أو اتنقل جزء', 'بيع 0.02 من صنف بالوزن مابيتحسبش تقريب');
reset role;
-- 4) شريط من غير خصم: الخصم اللي راجع للشاشة −0.0001، والتعديل بيعدّي والإجمالي زي ما هو
set role authenticated;
select tst.eq((select (ph.purchase_edit_load(pid) -> 'lines' -> 0 ->> 'disc')::numeric < 0 from vx where k = 4), true, 'الخصم راجع بالسالب تقريب');
create temp table v4 on commit drop as select ph.edit_purchase(pg_temp.vl(4, '{2}')) as r;
select tst.eq((select r ->> 'total' from v4), '64.00', 'التعديل اتحفظ، والسطر التاني رجع');
reset role;
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from ph.health_docs() where not ok), null::text, 'والدفتر سليم');
rollback;

-- 202612251700: فاتورة فيها أجزاء علبة، وأجزاء العلبة اتغيّرت بعدها (2 وتلت بقت بـ2 جزء): بتتعدّل عادي، والسطر اللي مااتلمسش كميته زي ما هي
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, sell_by_unit, public_price, has_expiry) values (12655, 'DEMO THIRDS', 3, true, 90, false), (12656, 'DEMO BESIDE', 1, false, 50, false);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد أجزاء تجربة', '9853', 'warehouse');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table pt on commit drop as select (ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f681', 'supplier_id', (select id from ph.suppliers where legacy_id = '9853'),
  'supplier_doc_no', 'T-PART', 'lines', '[{"item_id":12655,"packs":2,"units":1,"disc":10,"price":90},{"item_id":12656,"packs":2,"disc":10,"price":50}]'::jsonb)) ->> 'purchase_id')::bigint as pid;
grant select on pt to authenticated;
-- الشريط الزيادة اتباع: العدد مابيتغيّرش وفيه أجزاء في الرصيد
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f684","lines":[{"item_id":12655,"units":1}],"payments":[{"method":"cash","amount":30}]}');
reset role;
update ph.items set pack_parts = 2 where id = 12655;
set role authenticated;
create function pg_temp.pe(p_uuid text, p_q numeric, p_x jsonb default '{}') returns jsonb language sql as $$
  select ph.edit_purchase(jsonb_build_object('client_uuid', p_uuid, 'purchase_id', pid, 'supplier_doc_no', 'T-PART', 'lines',
    (select jsonb_agg(jsonb_build_object('line_id', x -> 'line_id', 'item_id', x -> 'item_id', 'price', x -> 'price', 'disc', x -> 'disc', 'units', x -> 'units',
                                         'packs', case when (x ->> 'item_id')::bigint = 12656 then to_jsonb(p_q) else x -> 'packs' end)
                      || case when (x ->> 'item_id')::bigint = 12655 then p_x else '{}' end)
       from jsonb_array_elements(ph.purchase_edit_load(pid) -> 'lines') x))) from pt $$;
select tst.eq((pg_temp.pe('22222222-0000-0000-0000-00000000f682', 3) ->> 'total')::numeric, 324.00, 'سطر تاني اتعدّل من 2 لـ 3: الفاتورة 189 + 135');
select tst.fails($$select pg_temp.pe('22222222-0000-0000-0000-00000000f683', 3, '{"packs":2.123456}')$$, 'كمية غلط', 'وكسر جديد في الكمية لأ');
reset role;
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from ph.health_docs() where not ok), null::text, 'والدفتر سليم');
rollback;

-- 202612251800: الفحص الذاتي اليومي: بيمسك الغلط لو حصل، ومرة في اليوم، والنتيجة للمالك والمدير
begin;
reset role;
create temp table h0 on commit drop as select * from ph.health_docs();
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from h0 where not ok), null::text, 'كل المستندات اللي اتعملت في الاختبارات دي فلوسها وحساباتها ومخزنها مظبوطين');
delete from ph.health_runs;
select tst.eq(ph.health_state(), null::jsonb, 'مفيش فحص لسه');
select tst.eq(ph.health_daily() is not null, true, 'أول مرة: فحص');
select tst.eq(ph.health_daily(), null::text, 'ونفس اليوم: لأ');
-- من 31 ساعة وفيه بيع دلوقتي: بالنهار بيستنى وقت هادي، وبعد 48 ساعة مابيستناش
update ph.health_runs set at = now() - interval '31 hours';
select tst.eq(ph.health_daily() is null, not (extract(hour from now() at time zone coalesce((select time_zone from ph.settings where id = 1), 'Africa/Cairo')) between 3 and 8), 'وقت البيع بيستنى')
where exists (select 1 from ph.sales s where s.at > now() - interval '10 minutes');
delete from ph.health_runs where at > now() - interval '1 hour';
update ph.health_runs set at = now() - interval '49 hours';
-- غلط مزروع: حركة خزنة على بيعة، وحساب مورد على فاتورة، وحركة مخزن على فاتورة
insert into ph.money_moves (account_id, amount, doc_type, doc_id) select (select id from ph.cash_accounts where kind = 'drawer' limit 1), 1, 'sale', (select max(id) from ph.sales where source = 'ph' and status = 'posted' and open_kind is null);
insert into ph.party_ledger (party_type, party_id, amount, doc_type, doc_id) select 'supplier', i.supplier_id, 1, 'purchase', i.id from ph.purchase_invoices i where i.source = 'ph' and i.status = 'posted' order by i.id desc limit 1;
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select l.item_id, l.batch_id, i.location_id, 1, 1, 'purchase', i.id from ph.purchase_invoices i join ph.purchase_invoice_lines l on l.invoice_id = i.id where i.source = 'ph' and i.status = 'posted' and l.batch_id is not null order by i.id desc limit 1;
select tst.eq((select string_agg(check_name, ' | ') from ph.health_docs() where not ok), 'فلوس الخزن = المستندات | حساب العملاء والموردين = المستندات | حركة المخزن = المستندات', 'التلاتة اتمسكوا');
select tst.eq(ph.health_daily() ~ 'فلوس الخزن = المستندات \(1 مستند: بيع ', true, 'والفحص اليومي بيقول أنهي مستند');
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.eq((select count(*) from jsonb_array_elements(ph.health_state() -> 'bad') x where x ->> 'name' ~ 'المستندات'), 3::bigint, 'المالك شايفهم على الشاشة الرئيسية');
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.eq(ph.health_state(), null::jsonb, 'والكاشير لأ');
reset role;
select tst.eq((select concat_ws(' ', has_function_privilege('authenticated', 'ph.health_daily()', 'execute'), has_function_privilege('authenticated', 'ph.health_docs()', 'execute'), has_function_privilege('anon', 'ph.health_state()', 'execute'))), 'f f f', 'والتشغيل من اللاب بس');
rollback;

-- 202612251800: حاجات سليمة مش غلط: عدد الأجزاء اتغيّر بعد بيع شرايط، وشيك قيمته اتعدلت قبل الصرف، وصنف اتغيّر «ليه رصيد» بعد مستنداته. والفحص اللي يقف بيتكتب
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, sell_by_unit, public_price, has_expiry) values (12661, 'DEMO RESPLIT', 3, true, 30, false), (12662, 'DEMO UNTRACK', 1, false, 20, false), (12663, 'DEMO TRACK LATER', 1, false, 20, false);
update ph.items set track_stock = false where id = 12663;
insert into ph.suppliers (name, legacy_id, kind) values ('مورد فحص تجربة', '9861', 'warehouse');
insert into ph.cash_accounts (id, name, kind, tab, branch_id) overriding system value select 9861, 'بنك فحص تجربة', kind, 'bank', branch_id from ph.cash_accounts where tab = 'bank' and active order by id limit 1;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table hp on commit drop as select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f671', 'supplier_id', (select id from ph.suppliers where legacy_id = '9861'),
  'supplier_doc_no', 'T-HLT', 'lines', '[{"item_id":12661,"packs":7,"disc":20,"price":30},{"item_id":12662,"packs":5,"disc":20,"price":20}]'::jsonb)) as r;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f672","lines":[{"item_id":12661,"units":1},{"item_id":12662,"packs":1},{"item_id":12663,"packs":1}],"payments":[{"method":"cash","amount":50}]}');
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f673","lines":[{"item_id":12661,"units":1}],"payments":[{"method":"cash","amount":10}]}');
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f674","lines":[{"item_id":12661,"units":1}],"payments":[{"method":"cash","amount":10}]}');
select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f675","refund":"cash","lines":[{"item_id":12663,"packs":1},{"item_id":12662,"packs":1}]}');
select ph.pay_supplier(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f676', 'supplier_id', (select id from ph.suppliers where legacy_id = '9861'),
  'amount', 1000, 'account_id', 9861, 'cheque', jsonb_build_object('no', 'T-9861', 'due', ph.business_day())));
reset role;
create temp table hq on commit drop as select id from ph.cheques where cheque_no = 'T-9861';
grant select on hq to authenticated;
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from ph.health_docs() where not ok), null::text, 'قبل أي تغيير، وشيك لسه مااتصرفش');
set role authenticated;
select ph.cheque_update(jsonb_build_object('id', id, 'amount', 900, 'cheque_no', 'T-9861', 'due', ph.business_day())) from hq;
select ph.cheque_collect(id) from hq;
reset role;
update ph.items set pack_parts = 2 where id = 12661;
update ph.items set pack_parts = 7 where id = 12661;
update ph.items set track_stock = false where id = 12662;
update ph.items set track_stock = true where id = 12663;
select tst.eq((select string_agg(check_name || ': ' || detail, ' | ') from ph.health_docs() where not ok), null::text, 'بعد التغييرات: مفيش إنذار كاذب');
select tst.eq((select ok from ph.health_check() where check_name = 'البيع طلّع من المخزون نفس الكمية'), true, 'وفحص البيع كمان');
-- وبيع حركته ضاعت لسه بيتمسك بعد التغيير
insert into ph.stock_moves (item_id, batch_id, location_id, qty_units, unit_cost, doc_type, doc_id)
select m.item_id, m.batch_id, m.location_id, -m.qty_units, m.unit_cost, m.doc_type, m.doc_id from ph.stock_moves m
where m.doc_type = 'sale' and m.item_id = 12661 and m.doc_id = (select id from ph.sales where client_uuid = '22222222-0000-0000-0000-00000000f673');
select tst.eq((select count(*) from ph.health_moves('sale')), 1::bigint, 'حركة بيع ناقصة بتتمسك');
create or replace function ph.health_docs() returns table (check_name text, ok boolean, detail text) language plpgsql stable security definer set search_path = '' as $$ begin raise exception 'عطل تجربة'; end $$;
select tst.eq((select detail from ph.health_run() where check_name = 'فحص المستندات ماكمّلش' and not ok), 'عطل تجربة', 'الفحص اللي وقف نتيجته مش «سليم»');
rollback;

-- 202612260300: دفتر اتنقل بين 202612260100 و202612260200: كارت «بالقرص» اللي ضاع ربطه بالعلبة بيرجع له، واللي اتعدّل في أجزا مايتلمسش
begin;
reset role;
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values (12691, 'DEMO BOX', 10, 90, false, true), (12692, 'DEMO RESPLIT BOX', 20, 90, false, true),
  (12693, 'DEMO LOST TABLET', 1, 10, false, false), (12694, 'DEMO EDITED TABLET', 1, 10, false, false), (12695, 'DEMO EMPTIED TABLET', 1, 10, false, true), (12696, 'DEMO TABLET OF RESPLIT', 1, 10, false, false);
insert into stage.items (code, name_en, pack_parts) values (12691, 'DEMO BOX', 10), (12692, 'DEMO RESPLIT BOX', 10), (12693, 'DEMO LOST TABLET', 1), (12694, 'DEMO EDITED TABLET', 1), (12695, 'DEMO EMPTIED TABLET', 1), (12696, 'DEMO TABLET OF RESPLIT', 1);
delete from stage.item_contents;
insert into stage.item_contents (master_code, item_code, qty_units) values (12693, 12691, 1), (12694, 12691, 1), (12695, 12691, 1), (12696, 12692, 1), (12693, 12693, 1);
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12694, 12692, 2);
create function pg_temp.lk() returns text language sql as $$ select string_agg(master_item_id || '>' || item_id || ':' || round(qty_units, 2), ' ' order by master_item_id, item_id) from ph.item_contents where master_item_id between 12691 and 12696 $$;
update ph.schema_migrations set applied_at = now() - interval '3 hours' where version = '202612260100_agza_service_card_contents';
update ph.schema_migrations set applied_at = now() - interval '1 hour' where version = '202612260200_agza_tablet_card_draws_box';
delete from ph.import_runs;
\ir ../db/migrations/202612260300_agza_tablet_link_back.sql
select tst.eq(pg_temp.lk(), '12694>12692:2.00', 'دفتر من غير نقل: مابيتغيّرش');
insert into ph.import_runs (started_at) values (now() - interval '4 hours');
\ir ../db/migrations/202612260300_agza_tablet_link_back.sql
select tst.eq(pg_temp.lk(), '12694>12692:2.00', 'اتنقل قبل الملفين: مابيتغيّرش');
insert into ph.import_runs (started_at) values (now());
\ir ../db/migrations/202612260300_agza_tablet_link_back.sql
select tst.eq(pg_temp.lk(), '12694>12692:2.00', 'اتنقل بعدهم: مابيتغيّرش');
delete from ph.import_runs where started_at = now();
insert into ph.import_runs (started_at) values (now() - interval '2 hours');
\ir ../db/migrations/202612260300_agza_tablet_link_back.sql
select tst.eq(pg_temp.lk(), '12693>12691:1.00 12694>12692:2.00', 'اتنقل بينهم: القرص رجع يسحب من العلبة؛ واللي اتعدّل، واللي بقى له رصيد، واللي علبته اتقسمت تاني زي ما هم');
rollback;

-- 202612251900: كارت المجموعة تكلفته مكوناته مرة واحدة: بيع ومرتجع وتعديل ومسح فاتورة شرا وتغيير المكونات والمنقول، واللي اتباع قبلها على تكلفة شراه
begin;
reset role;
insert into ph.vat_types (id, name, pct, active, on_sales, on_purchases) overriding system value values (9871, 'ضريبة مشتريات تجربة', 14, true, false, true);
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, vat_id) values (12671, 'DEMO OFFER', 1, 30, false, null), (12672, 'DEMO OFFER PART', 1, 10, false, 9871), (12673, 'DEMO OFFER OTHER', 1, 10, false, null);
insert into ph.suppliers (name, legacy_id, kind) values ('مورد كارت تجربة', '9871', 'warehouse');
create temp table g0 on commit drop as select coalesce(sum(net_cost), 0) as c, coalesce(sum(net_cost_batch), 0) as cb from ph.v_sales_daily where business_day = ph.business_day();
create function pg_temp.gp(p_basis text default 'law') returns text language sql as $$   -- تكلفة وربح الصنفين في «ارباح المبيعات» النهارده (التقرير بتاريخ الساعة، ويوم الصيدلية من 6 الصبح: لـ +1 عشان الاختبار ينجح بعد نص الليل كمان)
  select string_agg((x ->> 'code') || ':' || (x ->> 'cost') || '/' || (x ->> 'profit'), ' ' order by x ->> 'code')
  from jsonb_array_elements(ph.report_profit(jsonb_build_object('by', 'item_sum', 'basis', p_basis, 'from', ph.business_day(), 'to', ph.business_day() + 1)) -> 'rows') x where x ->> 'code' in ('12671', '12672') $$;
create function pg_temp.gl() returns text language sql as $$   -- تكلفة كل سطر بيع للصنفين
  select string_agg(l.item_id || ':' || coalesce(c.law_cost::numeric(9,2)::text, '-'), ' ' order by l.id) from ph.sale_lines l left join ph.sale_line_costs c on c.sale_line_id = l.id where l.item_id in (12671, 12672) $$;
create function pg_temp.gd() returns numeric language sql as $$ select (select sum(net_cost) from ph.v_sales_daily where business_day = ph.business_day()) - (select c from g0) $$;
grant select on g0 to authenticated;
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
create temp table g1 on commit drop as select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f680', 'supplier_id', (select id from ph.suppliers where legacy_id = '9871'),
  'supplier_doc_no', 'T-GRP1', 'lines', '[{"item_id":12671,"packs":1,"disc":40,"price":30},{"item_id":12672,"packs":50,"disc":20,"price":10},{"item_id":12673,"packs":5,"disc":20,"price":10}]'::jsonb)) as r;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f681","lines":[{"item_id":12671,"packs":1}],"payments":[{"method":"cash","amount":30}]}');
select tst.eq(pg_temp.gp(), '12671:18.00/12.00', 'قبل ما يبقى له مكونات: على تكلفة شراه');
select ph.item_contents_set('{"item_id": 12671, "lines": [{"item_id": 12672, "qty_units": 2}]}');
select tst.eq((select (x ->> 'law')::numeric || ' ' || (x ->> 'avg')::numeric from jsonb_array_elements(ph.bill_costs('{"items": [12671]}')) x), '16.0000 16.0000', '«ارباح الفاتورة»: تكلفة الكارت = مكوناته (2 × 8)، مش آخر شرا بتاعه (18)');
create temp table g2 on commit drop as select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f682","lines":[{"item_id":12671,"packs":3}],"payments":[{"method":"cash","amount":90}]}') as r;
select tst.eq(pg_temp.gl(), '12671:18.00 12671:0.00 12672:8.00', 'بيع 3: التكلفة على سطر المكوّن بس');
select tst.eq(pg_temp.gp(), '12671:18.00/102.00 12672:48.00/-48.00', 'والربح: 18 + 48');
select tst.eq(pg_temp.gd(), 66.00, 'والبيع اليومي');
select tst.eq((select sum(cost) from ph.rep_item_profit(ph.business_day(), ph.business_day()) where item_id in (12671, 12672)), 66.00, 'وربح الأصناف');
select tst.eq((select string_agg((x ->> 'code') || ':' || (x ->> 'purchase_vat'), ' ') from jsonb_array_elements(ph.report_vat(jsonb_build_object('from', ph.business_day(), 'to', ph.business_day() + 1)) -> 'rows') x where x ->> 'code' in ('12671', '12672')),
  '12671:6.72', 'تقرير الضريبة: ضريبة مشتريات الكارت = 14% من تكلفة مكوناته');
-- تعديل فاتورة الشرا (سطر صنف تاني)، ومسح فاتورة بعدها: كل واحد بيعيد حساب التكلفة، والكارت مايرجعش يتحسب مرتين
create temp table g3 on commit drop as select l.invoice_id as pid, max(l.id) filter (where l.item_id = 12671) as a, max(l.id) filter (where l.item_id = 12672) as b, max(l.id) filter (where l.item_id = 12673) as c
from ph.purchase_invoice_lines l where l.invoice_id = (select (r ->> 'purchase_id')::bigint from g1) group by 1;
select ph.edit_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f683', 'purchase_id', pid, 'supplier_doc_no', 'T-GRP1', 'lines', jsonb_build_array(
  jsonb_build_object('line_id', a, 'item_id', 12671, 'packs', 1, 'disc', 40, 'price', 30), jsonb_build_object('line_id', b, 'item_id', 12672, 'packs', 50, 'disc', 20, 'price', 10),
  jsonb_build_object('line_id', c, 'item_id', 12673, 'packs', 6, 'disc', 20, 'price', 10)))) from g3;
select tst.eq(pg_temp.gl(), '12671:18.00 12671:0.00 12672:8.00', 'بعد تعديل الفاتورة');
create temp table g4 on commit drop as select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f684', 'supplier_id', (select id from ph.suppliers where legacy_id = '9871'),
  'supplier_doc_no', 'T-GRP2', 'lines', '[{"item_id":12672,"packs":1,"disc":10,"price":10},{"item_id":12673,"packs":1,"disc":20,"price":10}]'::jsonb)) as r;
select ph.delete_purchase(jsonb_build_object('purchase_id', (select (r ->> 'purchase_id')::bigint from g4), 'client_uuid', '22222222-0000-0000-0000-00000000f685'));
select tst.eq(pg_temp.gl(), '12671:18.00 12671:0.00 12672:8.00', 'وبعد مسح فاتورة');
-- مرتجع من الفاتورة، ومرتجع من غير فاتورة: كل واحد بيرجّع 16 (وضريبتها 2.24)
select ph.post_sale_return(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f686', 'sale_id', (select (r ->> 'sale_id')::bigint from g2), 'refund', 'cash', 'lines',
  jsonb_build_array(jsonb_build_object('sale_line_id', (select l.id from ph.sale_lines l where l.sale_id = (select (r ->> 'sale_id')::bigint from g2) and l.item_id = 12671), 'qty_units', 1))));
select tst.eq(pg_temp.gp(), '12671:18.00/72.00 12672:32.00/-32.00', 'مرتجع من الفاتورة');
select ph.post_sale_return('{"client_uuid":"22222222-0000-0000-0000-00000000f687","refund":"cash","lines":[{"item_id":12671,"packs":1},{"item_id":12672,"packs":1}]}');
select tst.eq(pg_temp.gp(), '12671:18.00/42.00 12672:8.00/-18.00', 'ومرتجع من غير فاتورة، ومعاه المكوّن لوحده');
select tst.eq(pg_temp.gd(), 26.00, 'والبيع اليومي بعد المرتجعين: 66 − 16 − 16 − 8');
select tst.eq((select sum(net_cost_batch) from ph.v_sales_daily where business_day = ph.business_day()) - (select cb from g0), 26.00, 'وعلى تكلفة التشغيلة الكارت بيرجع بصفر زي ما اتباع');
select tst.eq((select sum((x ->> 'purchase_vat')::numeric) from jsonb_array_elements(ph.report_vat(jsonb_build_object('from', ph.business_day(), 'to', ph.business_day() + 1)) -> 'rows') x where x ->> 'code' = '12671'), 2.24, 'وضريبة مشتريات الكارت: 6.72 − 2.24 − 2.24');
-- المكونات اتشالت والصنف اتشرى تاني: اللي اتباع مايتغيّرش
select ph.item_contents_set('{"item_id": 12671, "lines": []}');
reset role;
insert into ph.item_cost_points (item_id, day, unit_cost) values (12671, ph.business_day(), 21);
select ph.recost_sales(array[12671, 12672]::bigint[], ph.business_day() - 5);
select tst.eq(pg_temp.gl(), '12671:21.00 12671:0.00 12672:8.00', 'المكونات اتشالت بعدين: البيع القديم زي ما هو');
delete from ph.item_cost_points where item_id = 12671 and unit_cost = 21;
-- «حساب الارباح في كارت الصنف»: طريقة الكارت بتحسب الكارت كله ومكوناته بصفر؛ وكارت مالوش طريقة على تكلفة مكوناته حتى لو المكوّن له طريقة
set role authenticated;
select ph.item_contents_set('{"item_id": 12671, "lines": [{"item_id": 12672, "qty_units": 2}]}');
reset role;
create function pg_temp.gi(p_uuid text) returns text language sql as $$
  select string_agg(l.item_id || ':' || round(l.qty_units * coalesce(ic.item_cost, c.law_cost, l.unit_cost, 0), 2), ' ' order by l.id) from ph.sales s join ph.sale_lines l on l.sale_id = s.id
  left join ph.sale_line_item_costs ic on ic.sale_line_id = l.id left join ph.sale_line_costs c on c.sale_line_id = l.id where s.client_uuid = p_uuid::uuid $$;
update ph.items set profit_method = 'pct', profit_value = 20 where id = 12672;
set role authenticated;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f688","lines":[{"item_id":12671,"packs":3}],"payments":[{"method":"cash","amount":90}]}');
reset role;
select tst.eq(pg_temp.gi('22222222-0000-0000-0000-00000000f688'), '12671:0.00 12672:48.00', 'الطريقة على المكوّن بس: التكلفة آخر شرا للمكونات');
update ph.items set profit_method = 'pct', profit_value = 20 where id = 12671;
set role authenticated;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f689","lines":[{"item_id":12671,"packs":3}],"payments":[{"method":"cash","amount":90}]}');
reset role;
select tst.eq(pg_temp.gi('22222222-0000-0000-0000-00000000f689'), '12671:72.00 12672:0.00', 'والطريقة على الكارت: 80% من 90 مرة واحدة');
-- المنقول من فارما فلاي (سطور المكونات مالهاش ربط، وآخر سطر بياخد كسور التذكرة): تذكرة بمكونات، وتذكرة اتباع فيها الكارت لوحده
insert into ph.sales (no, branch_id, location_id, at, business_day, status, subtotal, total, paid, client_uuid, source, posted_at)
select 'T-GRP' || n, 1, 1, now() - interval '9 days', ph.business_day() - 9, 'draft', 30, 30, 30, ('22222222-0000-0000-0000-00000000f69' || n)::uuid, 'pharmafly', now() from generate_series(1, 2) n;
insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost)
select s.id, 12671, (select min(id) from ph.batches where item_id = 12671), 1, 30, 29.95, 18 from ph.sales s where s.no in ('T-GRP1', 'T-GRP2');
insert into ph.sale_lines (sale_id, item_id, batch_id, qty_units, unit_price, line_total, unit_cost)
select s.id, 12672, (select min(id) from ph.batches where item_id = 12672), 2, 0, 0.05, 8 from ph.sales s where s.no = 'T-GRP1';
update ph.sales set status = 'posted' where no in ('T-GRP1', 'T-GRP2');
insert into ph.sales_day_cost (business_day, invoices, total, cost) values (ph.business_day() - 9, 2, 60, 52) on conflict (business_day) do update set cost = 52;
select tst.eq(ph.group_lines_import(), 1::bigint, 'المنقول: سطر الكارت اللي معاه مكوناته بس');
select tst.eq((select string_agg(s.no || ':' || l.item_id || ':' || coalesce(c.law_cost, l.unit_cost)::numeric(9,2), ' ' order by l.id) from ph.sale_lines l join ph.sales s on s.id = l.sale_id left join ph.sale_line_costs c on c.sale_line_id = l.id where s.no like 'T-GRP%' and s.source = 'pharmafly'),
  'T-GRP1:12671:0.00 T-GRP2:12671:18.00 T-GRP1:12672:8.00', 'والتذكرة اللي من غير مكونات فضلت على تكلفة شراه');
select tst.eq((select count(*) from ph.sales_day_cost where business_day = ph.business_day() - 9), 0::bigint, 'واليوم المحفوظ بيتحسب تاني');
select tst.eq(ph.group_lines_import(), 0::bigint, 'ومرة تانية: مفيش حاجة');
-- «أقل نسبة ربح» على الخصم: على تكلفة المكونات (16)
update ph.settings set min_profit_percent = 10 where id = 1;
set role authenticated;
select tst.eq((select ph.discount_ok(12671, 41, 30)::text || ' ' || ph.discount_ok(12671, 42, 30)::text), 'true false', 'خصم الكارت بيتقاس على مكوناته');
reset role;
-- مرتجع منقول: كارتين بنفس المكوّن ومعاهم نفس الكارت على سطرين (كل كارت بسطر مكوّنه)، وآخر سطر مكوّن واخد كسور التقريب
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values (12674, 'DEMO OFFER BIG', 1, 50, false, false);
insert into ph.batches (item_id, unit_cost, source) values (12674, 40, 'purchase');
insert into ph.item_cost_points (item_id, day, unit_cost) values (12674, ph.business_day() - 20, 40), (12671, ph.business_day() - 20, 18), (12672, ph.business_day() - 20, 8);
insert into ph.sale_returns (no, location_id, refund, total, at, business_day, client_uuid, source)
select 'T-GRPR' || n, 1, 'cash', 0, now() - make_interval(days => 9 + n), ph.business_day() - 9 - n, ('22222222-0000-0000-0000-00000000f6a' || n)::uuid, 'pharmafly' from generate_series(1, 2) n;
insert into ph.sale_return_lines (return_id, item_id, batch_id, qty_units, value)
select r.id, x.item, (select min(b.id) from ph.batches b where b.item_id = x.item), x.q, x.v
from ph.sale_returns r join (values ('T-GRPR1', 1, 12671, 1, 30), ('T-GRPR1', 2, 12674, 1, 50), ('T-GRPR1', 3, 12672, 2, 0), ('T-GRPR1', 4, 12672, 4, 0),
  ('T-GRPR2', 1, 12671, 1, 30), ('T-GRPR2', 2, 12671, 1, 29.98), ('T-GRPR2', 3, 12672, 2, 0), ('T-GRPR2', 4, 12672, 2, 0.02)) x(no, ord, item, q, v) on x.no = r.no order by r.id, x.ord;
delete from ph.group_return_lines g using ph.sale_return_lines l join ph.sale_returns r on r.id = l.return_id where l.id = g.line_id and r.no like 'T-GRPR%';
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12674, 12672, 4);
select ph.group_lines_import();
select tst.eq((select string_agg(net_cost::text, ' ' order by business_day desc) from ph.v_sales_daily where business_day in (ph.business_day() - 10, ph.business_day() - 11)), '-48.00 -32.00', 'مرتجع منقول بكارتين ليهم نفس المكوّن (16 + 32)، وبنفس الكارت على سطرين (16 + 16)');
select tst.eq((select string_agg((x ->> 'code') || ':' || (x ->> 'purchase_vat'), ' ' order by x ->> 'code', x ->> 'purchase_vat')
  from jsonb_array_elements(ph.report_vat(jsonb_build_object('from', ph.business_day() - 11, 'to', ph.business_day() - 9)) -> 'rows') x where (x ->> 'total')::numeric < 0),
  '12671:-2.24 12671:-2.24 12672:-2.24 12674:-4.48', 'وضريبة مشتريات المكونات مرة واحدة: على الكارت، أو على سطر المكوّن اللي خد كسور التقريب');
-- إعادة حساب لكارت شراه اتشال: السطر المعلّم مايرجعش لتكلفة تشغيلته
delete from ph.item_cost_points where item_id = 12671;
select ph.recost_sales(array[12671]::bigint[], ph.business_day() - 30);
select tst.eq((select string_agg(coalesce(c.law_cost, l.unit_cost)::numeric(9,2)::text, ' ' order by l.id) from ph.sale_lines l join ph.sales s on s.id = l.sale_id left join ph.sale_line_costs c on c.sale_line_id = l.id
  where s.no = 'T-GRP1' and s.source = 'pharmafly' and l.item_id = 12671), '0.00', 'إعادة الحساب بعد ما شرا الكارت اتشال');
-- الكارت اتقسم 10 وحدات: العلبة لسه بنفس المكونات
update ph.items set pack_parts = 10 where id = 12674;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12674), 0.4000, 'تغيير وحدات الكارت: كمية المكوّن للوحدة بتتقسم');
update ph.items set pack_parts = 1 where id = 12674;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12674), 4.0000, 'وبترجع زي ما كانت');
-- الكارت 3 وحدات وبعده المكوّن 10 وحدات (والعكس): علبة الكارت فيها نفس علب المكوّن بالظبط
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry) values (12675, 'DEMO SPLIT PART', 1, 10, false), (12676, 'DEMO SPLIT CARD', 1, 60, false);
set role authenticated;
select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f6c0', 'supplier_id', (select id from ph.suppliers where legacy_id = '9871'), 'supplier_doc_no', 'T-GRP3', 'lines', '[{"item_id":12675,"packs":20,"disc":20,"price":10}]'::jsonb));
reset role;
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12676, 12675, 2);
update ph.items set track_stock = false where id = 12676;
update ph.items set pack_parts = 3 where id = 12676;
update ph.items set pack_parts = 10 where id = 12675;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12676), 6.66666667, 'الكارت 3 وحدات والمكوّن 10: 2 علبة = 20 وحدة على 3');
set role authenticated;
select ph.item_contents_set('{"item_id": 12676, "lines": [{"item_id": 12675, "qty_units": 6.6667}]}');
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12676), 6.66666667, 'حفظ من الشاشة (4 كسور) مابيقرّبش اللي ماتغيّرش');
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f6c1","lines":[{"item_id":12676,"packs":7}],"payments":[{"method":"cash","amount":420}]}');
select tst.eq((select sum(l.qty_units) from ph.sale_lines l join ph.sales s on s.id = l.sale_id where s.client_uuid = '22222222-0000-0000-0000-00000000f6c1' and l.item_id = 12675), 140.00, 'بيع 7 علب كارت بيخصم 14 علبة من المكوّن بالظبط');
reset role;
update ph.items set pack_parts = 1 where id = 12676;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12676), 20.00000000, 'والرجوع لوحدة واحدة');
delete from ph.item_parts_exact where col = 'item_contents.qty_units' and k = '12676:12675';
update ph.items set pack_parts = 30 where id = 12676;
update ph.item_contents set qty_units = 0.03333333 where master_item_id = 12676;
delete from ph.item_parts_exact where col = 'item_contents.qty_units' and k = '12676:12675';
update ph.items set pack_parts = 1 where id = 12676;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12676), 1.00000000, 'وحدة لكل علبة كارت 30 وحدة: بترجع 1 بالظبط');
-- كارت «بالقرص»: عدد أجزاء علبة المكوّن اتغيّر، والكارت يفضل ياخد قرص واحد زي فارما فلاي (كان بياخد 10 من علبة بقت 20 بدل 2)
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values (12677, 'DEMO LOOSE BOX', 2, 40, false, true), (12678, 'DEMO LOOSE CARD', 1, 2, false, false), (12679, 'DEMO BOX CARD', 1, 60, false, false);
set role authenticated;
select ph.save_purchase(jsonb_build_object('client_uuid', '22222222-0000-0000-0000-00000000f6d0', 'supplier_id', (select id from ph.suppliers where legacy_id = '9871'), 'supplier_doc_no', 'T-GRP4', 'lines', '[{"item_id":12677,"packs":10,"disc":20,"price":40}]'::jsonb));
select ph.item_contents_set('{"item_id": 12678, "lines": [{"item_id": 12677, "qty_units": 1}]}');
select ph.item_contents_set('{"item_id": 12679, "lines": [{"item_id": 12677, "qty_units": 3}]}');
reset role;
insert into ph.item_recipes (master_item_id, item_id, qty_units) values (12676, 12677, 3);
create function tst.loose() returns text language sql as $$
  select string_agg(x.q, ' ' order by x.o) from (
    select master_item_id as o, trim_scale(qty_units)::text as q from ph.item_contents where item_id = 12677
    union all select 99999, trim_scale(qty_units)::text from ph.item_recipes where item_id = 12677) x
$$;
update ph.items set pack_parts = 20 where id = 12677;
select tst.eq(tst.loose(), '1 21 21', 'العلبة 2 بقت 20: قرص يفضل قرص، وعلبة وجزء = 21 (والوصفة زيهم)');
set role authenticated;
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f6d1","lines":[{"item_id":12678,"packs":3}],"payments":[{"method":"cash","amount":6}]}');
select tst.eq((select concat(sum(l.qty_units), ' / ', sum(l.qty_units * c.law_cost)::numeric(9,2)) from ph.sale_lines l join ph.sales s on s.id = l.sale_id join ph.sale_line_costs c on c.sale_line_id = l.id
  where s.client_uuid = '22222222-0000-0000-0000-00000000f6d1' and l.item_id = 12677), '3.00 / 4.80', '3 كروت = 3 أقراص من علبة 20 (تكلفتها 32)');
select tst.eq((select sum(b.qty_units) from ph.stock_balances b where b.item_id = 12677), 197.00, 'والرصيد نقص 3 أقراص');
-- نكمّل العلبة المفتوحة عشان التقسيم يتغيّر
select ph.post_sale('{"client_uuid":"22222222-0000-0000-0000-00000000f6d2","lines":[{"item_id":12678,"packs":17}],"payments":[{"method":"cash","amount":34}]}');
reset role;
update ph.items set pack_parts = 24 where id = 12677;
update ph.items set pack_parts = 16 where id = 12677;
select tst.eq(tst.loose(), '1 17 17', '24 وبعدها 16: لسه قرص، وعلبة وجزء = 17');
update ph.items set pack_parts = 3 where id = 12677;
update ph.items set pack_parts = 7 where id = 12677;
select tst.eq(tst.loose(), '1 8 8', 'والعدد الفردي من غير كسور');
update ph.items set pack_parts = 1 where id = 12677;
update ph.items set pack_parts = 7 where id = 12677;
select tst.eq(tst.loose(), '1 8 8', 'علبة من غير أجزاء وبعدها رجعت 7: زي ما كانت');
select tst.eq((select count(*) from ph.item_parts_exact e where e.col in ('item_contents.qty_units', 'item_recipes.qty_units') and e.k like '%:12677'), 0::bigint, 'ومفيش كسور متعلّقة');
drop function tst.loose();
-- كارت متقسّم هو نفسه: «عبوات» و«أجزاء» لعلبته كلها. كارت 3 وحدات بياخد علبة، وكارتين 30 وحدة كل واحد بياخد قرص
insert into ph.items (id, name_en, pack_parts, public_price, has_expiry, track_stock) values (12680, 'DEMO LOOSE BOX TWO', 20, 40, false, true), (12681, 'DEMO THREE CARD', 3, 45, false, false),
  (12682, 'DEMO THIRTY A', 30, 30, false, false), (12683, 'DEMO THIRTY B', 30, 30, false, false), (12684, 'DEMO THIRD CARD', 1, 15, false, false);
set role authenticated;
select ph.item_contents_set('{"item_id": 12681, "lines": [{"item_id": 12680, "qty_units": 6.66666667}]}');
select ph.item_contents_set('{"item_id": 12682, "lines": [{"item_id": 12680, "qty_units": 0.03333333}]}');
select ph.item_contents_set('{"item_id": 12683, "lines": [{"item_id": 12680, "qty_units": 0.03333333}]}');
reset role;
create function tst.loose2() returns text language sql as $$ select string_agg(trim_scale(qty_units)::text, ' ' order by master_item_id) from ph.item_contents where item_id = 12680 $$;
update ph.items set pack_parts = 30 where id = 12680;
select tst.eq(tst.loose2(), '10 0.03333333 0.03333333', 'علبة 20 بقت 30: العلبة علبة، والقرص قرص');
-- كارت اتشالت مكوناته ورجعت بعد تغيير تاني: الكمية اللي اتكتبت هي الأصل، مش المحفوظ القديم
set role authenticated;
select ph.item_contents_set('{"item_id": 12682, "lines": []}');
reset role;
update ph.items set pack_parts = 20 where id = 12680;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12681), 6.66666667, 'رقم اتكتب غلط واتصلّح: الكارت المتقسّم رجع زي ما كان');
set role authenticated;
select ph.item_contents_set('{"item_id": 12682, "lines": [{"item_id": 12680, "qty_units": 0.03333333}]}');
reset role;
update ph.items set pack_parts = 24 where id = 12680;
select tst.eq(tst.loose2(), '8 0.03333333 0.03333333', '20 ثم 24: الكارتين الـ30 لسه بياخدوا نفس القرص');
update ph.items set pack_parts = 60 where id = 12683;
update ph.items set pack_parts = 30 where id = 12683;
select tst.eq(tst.loose2(), '8 0.03333333 0.03333333', 'وتقسيم الكارت نفسه لما يتغيّر ويرجع');
-- ترتيب التغيير مابيفرقش: الكارت الأول أو العلبة الأول
update ph.items set pack_parts = 10 where id = 12681;
update ph.items set pack_parts = 30 where id = 12680;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12681), 3.00000000, 'كارت 10 وحدات بياخد علبة 30: 3 لكل وحدة');
-- تلت علبة محفوظ بـ4 كسور من النسخة القديمة: بيرجع 1 بالظبط لما الأجزاء ترجع 3
update ph.items set pack_parts = 1 where id = 12680;
insert into ph.item_contents (master_item_id, item_id, qty_units) values (12684, 12680, 0.3333);
insert into ph.item_parts_exact (col, k, written, exact) values ('item_contents.qty_units', '12684:12680', 0.3333, 1.0 / 3);
update ph.items set pack_parts = 3 where id = 12680;
select tst.eq((select qty_units from ph.item_contents where master_item_id = 12684), 1.00000000, 'الكسر المحفوظ من قبل كده بيتقرا');
drop function tst.loose2();
-- مكوّن مالوش شرا: التكلفة مش معروفة (مش صفر)
delete from ph.item_cost_points where item_id = 12672;
select tst.eq(ph.sell_unit_cost(12671, ph.business_day()), null::numeric, 'مكوّن مالوش شرا: التكلفة مش معروفة');
rollback;
