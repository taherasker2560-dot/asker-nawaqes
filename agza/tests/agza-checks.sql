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