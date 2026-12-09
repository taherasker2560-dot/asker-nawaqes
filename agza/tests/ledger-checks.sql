-- اختبار دفتر حركة المخزون من سلسلة فارما فلاي: بعد ledger-sample.sql
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;
\ir helpers.sql

create temp table result as select ph.import_history('عينة الدفتر', '2026-11-13 03:00+02') as s;

select tst.eq((select string_agg(doc_type || ' ' || qty_units, ', ' order by at, id) from ph.stock_moves where item_id = 1259),
              'purchase 30.00, sale -4.00, adjust -2.00, adjust 1.00',
              'حركة المخزون من سلسلة فارما فلاي: الشرا 30 (مش سطور الفاتورة 33)، والبيع والجرد والفرق');
select tst.eq((select (packs + bonus_packs)::int from ph.purchase_invoice_lines), 11, 'وسطور الفاتورة نفسها زي ما هي (10 + بونص 1)');
select tst.eq((select count(*) from ph.stock_moves where item_id = 3001), 0::bigint, 'كارت السحب ماحرّكش رصيد فارما فلاي: مالوش حركة');
select tst.eq((select count(*) from ph.sale_lines l join ph.sales x on x.id = l.sale_id where x.legacy_no = '1002'), 1::bigint,
              'وبيعته نفسها اتسجلت');
select tst.eq((select count(*) from ph.import_issues where kind = 'stock_reconciled'), 0::bigint, 'التاريخ لوحده وصل لرصيد فارما فلاي');
select tst.eq((select string_agg(ph.move_op('adjust', a.reason, a.legacy_no, m.qty_units), ' / ' order by m.qty_units)
               from ph.stock_moves m join ph.stock_adjustments a on a.id = m.doc_id where m.doc_type = 'adjust'),
              'تعديل المخزون - نقصان / متنوعات', 'عملية 5 في فارما فلاي «تعديل المخزون»، وفرق الرصيد «متنوعات»');
select tst.eq((select (s ->> 'ledger_orphans')::int from result), 0, 'كل حركة لقت مستندها');
select tst.eq((select string_agg(check_name, '، ') from ph.health_check() where not ok), null, 'الفحص الذاتي سليم');
