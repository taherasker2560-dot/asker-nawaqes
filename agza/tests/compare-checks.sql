-- أجزا (2026-12-06): المقارنة بفارما فلاي بعد النقل (بعد import-checks.sql على نفس القاعدة: بيعة واحدة اتعملت بعد النقل).
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;
-- tst.* من helpers.sql اتعملت خلاص في import-checks.sql (نفس القاعدة)

-- قاعدة فارما فلاي للموردين من جداولها هي (نسخة صغيرة): V1 = 1990 شرا − 320 دفع = 1670 زي الدفتر، V2 = 2000 والدفتر 2100،
-- V9 مورد في فارما فلاي مالوش كارت في الدفتر
create schema pf_raw;
create table pf_raw."PurchaseInvoices" ("vendor_id" text, "AmountAdjustment" numeric);
create table pf_raw."CashFlow" ("DealerID" text, "Amount" numeric, "Operation" integer);
insert into pf_raw."PurchaseInvoices" values ('V1', 1490), ('V1', 500), ('V2', 2000), ('V9', 50);
insert into pf_raw."CashFlow" values ('V1', -320, 9), ('V1', -999, 4), ('V2', 0, 9);

select ph.compare_with_pharmafly('2026-06-01 20:00') is not null as ran \gset
select tst.eq((select count(*) from ph.compare_runs), 1::bigint, 'المقارنة اتسجلت');
select tst.eq((select data_at from ph.compare_runs), '2026-06-01 20:00'::timestamptz, 'بوقت الداتا');
select tst.eq((select (summary #>> '{stock,differ}')::int from ph.compare_runs), 1, 'الرصيد: الصنف اللي اتباع بعد النقل بس هو اللي مختلف');
select tst.eq((select summary #>> '{stock,top,0,id}' from ph.compare_runs), '1259', 'وهو صنف 1259');
select tst.eq((select (summary #>> '{stock,fixed_from_history}')::int > 0 from ph.compare_runs), true, 'وبتقول كام صنف التاريخ اتظبط');
select tst.eq((select (summary #>> '{stock,history_abs_units}')::numeric > 0 from ph.compare_runs), true, 'وبكام وحدة');
select tst.eq((select summary -> 'customers' ? 'history_abs_diff' from ph.compare_runs), true, 'والعملاء بيقولوا بكام');
select tst.eq((select (summary #>> '{customers,differ}')::int from ph.compare_runs), 0, 'العملاء: زي فارما فلاي');
select tst.eq((select (summary #>> '{suppliers,differ}')::int from ph.compare_runs), 1, 'الموردين: مورد واحد مختلف');
select tst.eq((select (summary #>> '{suppliers,abs_diff}')::numeric from ph.compare_runs), 100::numeric, 'بفرق 100');
select tst.eq((select summary #>> '{suppliers,top,0,name}' from ph.compare_runs), 'ابن سينا', 'وهو ابن سينا');
select tst.eq((select (summary #>> '{suppliers,not_in_books}')::int from ph.compare_runs), 1, 'ومورد فارما فلاي اللي مالوش كارت');
select tst.eq((select (summary #>> '{counts,sales}')::int > 0 from ph.compare_runs), true, 'وأعداد النقل معاها');
select tst.eq((select summary -> 'counts' ? 'cash' from ph.compare_runs), false, 'من غير ملخص الخزن جوه الأعداد');
-- الخزن: الدرج زاد 95 بالبيعة اللي بعد النقل (فارما فلاي ماشافهاش)، والخزنة اتسوّت 10 في النقل
select tst.eq((select (summary #>> '{cash,boxes}')::int || '/' || (summary #>> '{cash,differ}') || '/' || (summary #>> '{cash,abs_diff}')
               from ph.compare_runs), '2/1/95.00', 'الخزن: الدرج بس مختلف بالبيعة الجديدة');
select tst.eq((select summary #>> '{cash,top,0,name}' from ph.compare_runs), 'درج تجربة', 'وهو الدرج');
select tst.eq((select (summary #>> '{cash,fixed_from_history}') || '/' || (summary #>> '{cash,history_abs_diff}') from ph.compare_runs),
              '1/10.00', 'وخزنة واحدة التاريخ ماوصلهاش، بفرق 10');

set role authenticated;
select tst.as_user('00000000-0000-0000-0000-0000000000a1');
select tst.fails($$select ph.compare_with_pharmafly(now())$$, 'permission denied', 'المقارنة مش من البرنامج');
select tst.eq((select (last_compare #>> '{summary,suppliers,differ}')::int from ph.v_about), 1, 'و«عن البرنامج» شايفها');
reset role;
