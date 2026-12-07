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
