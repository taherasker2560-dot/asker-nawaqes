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
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.eq((ph.sales_follow('{}') ->> 'n')::int, 3, 'النهارده: فاتورتين بيع ومرتجع');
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
select tst.eq((ph.sales_follow('{"limit":1}') -> 'rows' -> 0 ->> 'kind'), (select (ph.sales_follow('{}') -> 'rows' -> 0 ->> 'kind')), 'الأحدث الأول');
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
select tst.fails($$select ph.save_purchase(jsonb_build_object('client_uuid', '33333333-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'), 'supplier_doc_no', 'T-1',
  'lines', jsonb_build_array(jsonb_build_object('item_id', 600, 'packs', 1))))$$, 'اتسجلت قبل كده', 'نفس رقم فاتورة المورد مايتدخلش مرتين');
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
select tst.eq((ph.save_purchase_return(jsonb_build_object('client_uuid', '44444444-0000-0000-0000-000000000002',
  'supplier_id', (select id from ph.suppliers where legacy_id = '9001'),
  'lines', jsonb_build_array(jsonb_build_object('item_id', 500, 'batch_id', (select id from ph.batches where item_id = 500 and expiry = current_date - 5), 'packs', 1))))
  ->> 'total')::numeric, 30::numeric, 'مرتجع علبة منتهية من غير خصم = 30');
select tst.eq((select reason from ph.purchase_returns where client_uuid = '44444444-0000-0000-0000-000000000002'), 'expiry', 'وسببه «صلاحية» لوحده');
select tst.eq((select balance from ph.party_balances where party_type = 'supplier' and party_id = (select id from ph.suppliers where legacy_id = '9001')),
  200::numeric, 'حساب المورد: 190 + 85 − 45 − 30');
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
set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000c1');
select tst.fails($$select ph.report_sales('{}')$$, 'مش مسموح', 'الكاشير مايشوفش التقارير');
select tst.fails($$select ph.report_items()$$, 'مش مسموح', 'ولا تقرير الأصناف');
select tst.as_user('00000000-0000-0000-0000-0000000000b1');
select tst.fails($$select ph.report_profit('{}')$$, 'مش مسموح', 'الصيدلي مايشوفش الأرباح');
select tst.fails($$select ph.report_money('{}')$$, 'مش مسموح', 'ولا المصروفات');
select tst.fails($$select ph.report_stock('card')$$, 'مش مسموح', 'ولا قيمة المخزون');
select tst.fails($$select ph.report_purchases('{}')$$, 'مش مسموح', 'ولا المشتريات');
select tst.fails($$select ph.report_unsold(30)$$, 'مش مسموح', 'ولا «لم تباع»');
select tst.fails($$select ph.report_ratio(null)$$, 'مش مسموح', 'ولا المقارنة');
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
               where x ->> 'op' = 'خصم تحت بند هادر'), 1::bigint, 'والهالك لوحده');
select tst.eq((ph.report_moves((select p from rp_all) || '{"kinds":["sales","purchases","counts","adjust","waste","transfers","other"],"item_id":600}') #>> '{rows,0,balance_packs}')::numeric,
              (select units600 from rp_t), 'الرصيد بعد آخر حركة = رصيد الصنف دلوقتي');
select tst.fails($$select ph.report_moves('{"kinds":[]}')$$, 'نوع حركة', 'من غير أنواع');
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
select tst.eq((ph.report_profit((select p from rp_all)) ->> 'discount')::numeric, (select coalesce(sum(discount), 0) from ph.sales), 'خصم الفواتير');
select tst.eq((select sum((x ->> 'profit')::numeric) from jsonb_array_elements(ph.report_profit((select p from rp_all)) -> 'rows') x),
              (select profit from rp_t), 'الربح = ربح «اليوم» (قانون التكلفة)');
select tst.eq((select sum((x ->> 'in')::numeric - (x ->> 'out')::numeric) from jsonb_array_elements(ph.report_money((select p from rp_all)) -> 'rows') x),
              (select money from rp_t), 'المصروفات والإيرادات = دفتر الخزن');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_stock(m) -> 'rows') x where (x ->> 'code')::bigint = 600 and (x ->> 'cost')::numeric > 0), 1::bigint, 'قيمة المخزون: ' || m)
  from unnest(array['card', 'average', 'invoices']) m;
select tst.fails($$select ph.report_stock('x')$$, 'مش معروفة', 'طريقة حساب غلط');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x where (x ->> 'code')::bigint = 600), 1::bigint, 'صنف عليه رصيد وما اتباعش');
select tst.eq((select count(*) from jsonb_array_elements(ph.report_unsold(30) -> 'rows') x where (x ->> 'code')::bigint = 500), 0::bigint, 'واللي اتباع مش فيه');
select tst.fails($$select ph.report_unsold(0)$$, 'من 1', 'صفر يوم');
select tst.eq(jsonb_array_length(ph.report_ratio(null) -> 'months'), 12, '12 شهر');
select tst.eq((select sum((x ->> 'purchases')::numeric) from jsonb_array_elements(ph.report_ratio(extract(year from ph.business_day())::int) -> 'months') x),
              (select bought from rp_t), 'مشتريات السنة');
-- «المخزون في وقت سابق»: دلوقتي = أرصدة الأصناف؛ قبل أول حركة = ولا صنف
select tst.eq((select sum((x ->> 'packs')::numeric * i.pack_parts) from jsonb_array_elements(ph.report_stock_at('{}') -> 'rows') x join ph.items i on i.id = (x ->> 'code')::bigint where i.id = 600),
              (select units600 from rp_t), 'المخزون دلوقتي = رصيد الصنف');
select tst.eq(ph.report_stock_at('{"day":"2001-01-01"}') -> 'rows', '[]'::jsonb, 'المخزون سنة 2001: ولا صنف');
-- «رسومات بيانية»: مجموع شهور السنة = مبيعات السنة (ناقص المرتجع)، والشهر الجاري على الأيام اللي عدّت بس
select tst.eq((select sum((x ->> 'total')::numeric) from jsonb_array_elements(ph.report_chart('{"mode":"12"}') -> 'points') x),
              (select sum((x ->> 'sales')::numeric) from jsonb_array_elements(ph.report_ratio(null) -> 'months') x), 'آخر 12 شهر = مبيعات السنة (داتا التجربة كلها النهارده)');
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
